import { app, BrowserWindow, Menu, Notification, Tray, desktopCapturer, dialog, ipcMain, nativeImage, net as electronNet, powerMonitor, screen, session, shell } from 'electron';
import os from 'node:os';
import { createNotifier } from './notify-window.mjs';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {readDefaultServer, serverCandidates, movedTo, rememberFallback, parseInvite} from './default-server.mjs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {nativeAudioAvailable,resolveWindowProcess,startProcessAudio} from './process-audio.mjs';
import {normalizeGameRules,normalizeGameOverrides,createActivityMonitor} from './activity.mjs';
import {createSteamLibrary} from './steam-library.mjs';
import {createEpicLibrary} from './epic-library.mjs';
import {createInstalledLibrary} from './installed-library.mjs';
import {normalizeRemoteOrigin,verifyVoxoraServer} from './server-connection.mjs';
import {createUpdater, newerVersion} from './updater.mjs';
import {trayState, trayTip, trayBitmap} from './tray-icons.mjs';
import {gateDecision, nextAttempt, keepAttempt, gateText, GATE_TRIES} from './update-gate.mjs';
import {createOverlay} from './overlay.mjs';
import {pickWindowBounds, storeWindowBounds} from './window-state.mjs';

const desktopDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(desktopDir, '..');
const runtimeRoot = app.isPackaged ? path.join(process.resourcesPath, 'app-runtime') : projectRoot;
const preloadPath = path.join(desktopDir, 'preload.cjs');
const iconPath = path.join(runtimeRoot, 'public', 'icon-512.png');
// Windows draws tray and toast icons best from a real multi-size .ico (16–256 px) instead of a resized PNG.
const winIconPath = path.join(runtimeRoot, 'public', 'icon.ico');
const shellIconPath = process.platform === 'win32' && fs.existsSync(winIconPath) ? winIconPath : iconPath;
const nativeHelper=app.isPackaged?path.join(process.resourcesPath,'native','Voxora.ProcessAudio.exe'):path.join(desktopDir,'native','Voxora.ProcessAudio.exe');
const runHelper=promisify(execFile);
let approvedAudioSource=null,applicationAudio=null,activityTimer=null;
const steamLibrary=createSteamLibrary();
const epicLibrary=createEpicLibrary();
const installedLibrary=createInstalledLibrary(async()=>{const {stdout}=await runHelper(nativeHelper,['installed-games'],{windowsHide:true,timeout:8000,maxBuffer:1048576,encoding:'utf8'});return stdout;});
const activityMonitor=createActivityMonitor(async (names,force)=>{
  const [library,epic,installed]=await Promise.all([
    steamLibrary.load(force).catch(()=>({catalog:{},input:'',steamGames:0,steamStatus:'error'})),
    epicLibrary.load(force).catch(()=>({catalog:{},input:'',epicGames:0,epicStatus:'error'})),
    installedLibrary.load(force).catch(()=>({catalog:{},input:'',installedGames:0,installedStatus:'error'}))
  ]);
  const pending=runHelper(nativeHelper,['games-v4',...names],{windowsHide:true,timeout:8000,maxBuffer:1048576,encoding:'utf8'});
  pending.child.stdin.on('error',()=>{});pending.child.stdin.end(library.input.replace(/^(\d+)\|/gm,'@steam:$1|')+epic.input+installed.input);
  const {stdout}=await pending;return {output:stdout,catalog:{...library.catalog,...epic.catalog,...installed.catalog},steamGames:library.steamGames,steamStatus:library.steamStatus,epicGames:epic.epicGames,epicStatus:epic.epicStatus,eaGames:installed.eaGames||0,ubisoftGames:installed.ubisoftGames||0,installedStatus:installed.installedStatus};
});
function stopApplicationAudio(){approvedAudioSource=null;applicationAudio?.stop();applicationAudio=null;}
async function pollActivity(force=false){
  activityMonitor.configure({enabled:desktopPreferences.automaticActivity&&process.platform==='win32',joined:roomState.joined,rules:desktopPreferences.gameRules,overrides:desktopPreferences.gameOverrides});
  return activityMonitor.poll(force===true);
}
let mainWindow = null;
let serverProcess = null;
let localOrigin = '';
let activeOrigin = '';
let updater = null;
const overlay = createOverlay({ dir: path.dirname(fileURLToPath(import.meta.url)), getMainWindow: () => mainWindow });
// The installed client version (VERSION next to the runtime), used to compare with the server's /updates/latest.json.
const clientVersion = (() => { try { return fs.readFileSync(path.join(runtimeRoot, 'VERSION'), 'utf8').trim(); } catch { return '0.0.0'; } })();
let connectionFailure = '';
let quitting = false;
let tray = null, trayKey = '';
let unreadCount = 0;
let roomState = { joined:false, title:'', roomId:'', muted:false, deafened:false, participants:0 };
let desktopPreferences = { serverUrl:'', closeToTray:true, notifications:true, startAtLogin:false, automaticActivity:false };
let trayHintShown = false;
let availableScreenSources = new Map();
let screenSourceOrigin = '';
let selectedScreenSource = null;
const desktopSmoke = process.env.VOXORA_DESKTOP_SMOKE === '1';

// normalizeRemoteOrigin throws on a bad address; stored lists must never break reading the preferences.
function safeOrigin(value) { try { return normalizeRemoteOrigin(value); } catch { return ''; } }
function boundsFile() { return path.join(app.getPath('userData'), 'window-state.json'); }
function preferencesFile() { return path.join(app.getPath('userData'), 'desktop-preferences.json'); }
function readDesktopPreferences() {
  try {
    const value = JSON.parse(fs.readFileSync(preferencesFile(), 'utf8')) || {};
    return {
      serverUrl: normalizeRemoteOrigin(value.serverUrl || ''),
      // 13.0: did the person choose the server by hand (a typed address from 12.x counts), and the spare addresses
      // 13.0: how many times the installer was started for a version (the update gate steps aside after two)
      updateAttempt: value.updateAttempt && typeof value.updateAttempt === 'object' && /^\d+\.\d+\.\d+$/.test(String(value.updateAttempt.version || '')) ? { version: String(value.updateAttempt.version), count: Number(value.updateAttempt.count) || 0, at: Number(value.updateAttempt.at) || 0 } : null,
      serverChosen: value.serverChosen === true || (value.serverChosen === undefined && Boolean(value.serverUrl)),
      serverFallbacks: (Array.isArray(value.serverFallbacks) ? value.serverFallbacks : []).map(item => { try { return normalizeRemoteOrigin(item); } catch { return ''; } }).filter(Boolean).slice(0, 4),
      closeToTray: value.closeToTray !== false,
      notifications: value.notifications !== false,
      startAtLogin: value.startAtLogin === true,
      automaticActivity: value.automaticActivity !== false,
      startMinimized: value.startMinimized === true,   // start in the tray without opening the window
      gameRules:normalizeGameRules(value.gameRules),
      gameOverrides:normalizeGameOverrides(value.gameOverrides),
      // 12.0: the servers this person switches between, and when each was last looked at
      servers: (Array.isArray(value.servers) ? value.servers : []).map(item => ({ url: safeOrigin(item?.url || ''), name: String(item?.name || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 40) })).filter(item => item.url).slice(0, 12),
      serverSeen: value.serverSeen && typeof value.serverSeen === 'object' ? Object.fromEntries(Object.entries(value.serverSeen).filter(([url, at]) => safeOrigin(url) === url && Number.isFinite(Number(at))).slice(0, 12).map(([url, at]) => [url, Number(at)])) : {}
    };
  } catch { return { serverUrl:'', closeToTray:true, notifications:true, startAtLogin:false, automaticActivity:true }; }
}
function syncLoginItemSettings() {
  if (!app.isReady() || !app.isPackaged || !['win32','darwin'].includes(process.platform)) return;
  try {
    app.setLoginItemSettings({
      openAtLogin:Boolean(desktopPreferences.startAtLogin),
      path:String(process.env.PORTABLE_EXECUTABLE_FILE || process.execPath)
    });
  } catch (error) { console.error(`[voxora-desktop] login item unavailable: ${error?.message || error}`); }
}
function saveDesktopPreferences(patch = {}, {strict = false} = {}) {
  const next = { ...desktopPreferences, ...patch };
  try { const target=preferencesFile(),temp=target+'.tmp';fs.writeFileSync(temp,JSON.stringify(next,null,2));fs.renameSync(temp,target); }
  catch { if(strict)throw Error('Не удалось сохранить настройки на этом компьютере. Проверь свободное место и доступ к папке профиля.'); }
  desktopPreferences = next;
  syncLoginItemSettings();
  refreshTrayMenu();
  return { ...desktopPreferences };
}
function readServerPreference() {
  return desktopPreferences.serverUrl || '';
}
function saveServerPreference(serverUrl = '') {
  saveDesktopPreferences({ serverUrl, serverChosen: true, serverFallbacks: serverUrl ? rememberFallback(desktopPreferences.serverFallbacks, serverUrl) : (desktopPreferences.serverFallbacks || []) });
}
// ---- several servers: a remembered list, and «есть новое» for the ones not open right now ----
const serverUnread = new Map(); let serversPolledAt = 0;
function savedServers() { return Array.isArray(desktopPreferences.servers) ? desktopPreferences.servers : []; }
function rememberServer(origin) {
  if (!origin || origin === localOrigin) return;
  const list = savedServers();
  if (!list.some(item => item.url === origin)) { let name = origin; try { name = new URL(origin).hostname; } catch {} saveDesktopPreferences({ servers: [...list, { url: origin, name }].slice(-12) }); }
}
function markServerSeen(origin) { if (!origin || origin === localOrigin) return; serverUnread.set(origin, false); saveDesktopPreferences({ serverSeen: { ...(desktopPreferences.serverSeen || {}), [origin]: Date.now() } }); }
async function pollOtherServers() {
  serversPolledAt = Date.now();
  for (const item of savedServers()) {
    if (item.url === activeOrigin) { serverUnread.set(item.url, false); continue; }
    try {
      const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 6000);
      const response = await fetch(item.url + '/api/channels', { signal: controller.signal, cache: 'no-store' }); clearTimeout(timer);
      if (!response.ok) continue;
      const data = await response.json(), newest = Math.max(0, ...(data.channels || []).map(channel => Number(channel.last?.at) || 0));
      serverUnread.set(item.url, newest > (Number(desktopPreferences.serverSeen?.[item.url]) || 0));
    } catch {}
  }
}
function sameOrigin(value, origin = activeOrigin) {
  try { return Boolean(origin) && new URL(String(value || '')).origin === origin; }
  catch { return false; }
}
// 13.0: the «сервер недоступен» page is a file of the app itself; it may ask to retry, to connect elsewhere or to work locally.
const offlinePage = pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), 'offline.html')).href;
let crashed = null;   // 14.0: {reason, …} while the crash page is shown
const crashedFile = path.join(path.dirname(fileURLToPath(import.meta.url)), 'crashed.html'), crashedPage = pathToFileURL(crashedFile).href;
let offline = null;   // {server, why} while no server answers
// 13.0: the obligatory update. While it runs the window shows a page of the app itself.
const gatePage = pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), 'updating.html')).href;
let updateGate = null, gateView = null, gateNote = '', gateTries = 1;
function trustedIpc(event) {
  const url = event?.senderFrame?.url || event?.sender?.getURL?.() || '', page = String(url).split('?')[0];
  return sameOrigin(url) || (Boolean(offline) && page === offlinePage) || (Boolean(crashed) && page === crashedPage) || (Boolean(updateGate) && page === gatePage);
}
function cleanDesktopText(value, limit = 120) {
  return String(value || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, limit);
}
// The window returns to the monitor it was on, with the size it had there (window-state.mjs).
let windowState = null;
function readWindowBounds() {
  try { windowState = JSON.parse(fs.readFileSync(boundsFile(), 'utf8')); } catch { windowState = null; }
  try { return pickWindowBounds(windowState, screen.getAllDisplays().map(d => ({ id: d.id, workArea: d.workArea })), screen.getPrimaryDisplay().id); }
  catch { return { width: 1280, height: 800, maximized: false }; }
}
let boundsTimer = 0;
function saveWindowBounds() {
  if (!mainWindow || mainWindow.isDestroyed() || mainWindow.isFullScreen() || mainWindow.isMinimized()) return;
  clearTimeout(boundsTimer);
  boundsTimer = setTimeout(() => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    try { const maximized = mainWindow.isMaximized(), bounds = maximized ? mainWindow.getNormalBounds() : mainWindow.getBounds(); windowState = storeWindowBounds(windowState, bounds, screen.getDisplayMatching(mainWindow.getBounds()).id, maximized); fs.writeFileSync(boundsFile(), JSON.stringify(windowState)); } catch {}
  }, 250);
}
function showMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
  mainWindow.flashFrame(false);
}
function sendRendererAction(action) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  showMainWindow();
  mainWindow.webContents.send('voxora:tray-action', String(action || ''));
}
// An action for the page that must not pull the main window to the front (tray buttons).
function sendQuietAction(action) { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('voxora:tray-action', String(action || '')); }
function refreshTrayMenu() {
  if (!tray) return;
  const connectionLabel = activeOrigin === localOrigin ? 'Локальное ядро' : cleanDesktopText(activeOrigin, 54);
  const roomLabel = roomState.joined ? `Комната: ${cleanDesktopText(roomState.title || roomState.roomId, 42)}` : `Сервер: ${connectionLabel}`;
  const template = [
    { label:'Открыть VEYNELO', click:showMainWindow },
    { label:roomLabel, enabled:false },
    { type:'separator' }
  ];
  if (roomState.joined) template.push(
    { label:roomState.muted ? 'Включить микрофон' : 'Выключить микрофон', click:() => sendRendererAction('toggle-mute') },
    { label:roomState.deafened ? 'Вернуть звук' : 'Не слышать участников', click:() => sendRendererAction('toggle-deafen') },
    { label:unreadCount ? `Открыть чат (${unreadCount})` : 'Открыть чат', click:() => sendRendererAction('show-chat') },
    { label:'Статус', submenu:[['online','В разговоре'],['busy','Занят'],['dnd','Не беспокоить'],['away','Нет на месте']].map(([id, label]) => ({ label, type:'radio', checked:roomState.status === id, click:() => sendQuietAction('status:' + id) })) },
    { label:'Выйти из комнаты', click:() => sendQuietAction('leave') },
    { type:'separator' }
  );
  else if (roomState.recent?.length) template.push(
    { label:'Недавние комнаты', submenu:roomState.recent.map(room => ({ label:cleanDesktopText(room.title || room.id, 42), click:() => sendRendererAction('join:' + room.id) })) },
    { type:'separator' }
  );
  template.push(
    { label:'Сервер приложения…', click:() => sendRendererAction('open-server') },
    { type:'separator' },
    { label:'Выйти из VEYNELO', click:() => { quitting = true; app.quit(); } }
  );
  tray.setContextMenu(Menu.buildFromTemplate(template));
  const state = trayState({ joined:roomState.joined, muted:roomState.muted, deafened:roomState.deafened, offline:Boolean(offline) });
  tray.setToolTip(trayTip({ state, title:roomState.title || roomState.roomId, unread:messageUnread }));
  // 14.0: the icon itself tells the state (room / microphone off / sound off / no connection / unread)
  const key = state + (messageUnread ? '+' : '');
  if (process.platform === 'win32' && key !== trayKey) {
    trayKey = key;
    try {
      const draw = size => trayBitmap(state, size, { unread:Boolean(messageUnread) });
      const image = nativeImage.createFromBitmap(draw(16), { width:16, height:16, scaleFactor:1 });
      for (const [scale, size] of [[1.25, 20], [1.5, 24], [2, 32], [3, 48]]) image.addRepresentation({ scaleFactor:scale, width:size, height:size, buffer:draw(size) });
      if (!image.isEmpty()) tray.setImage(image);
    } catch (error) { console.error(`[voxora-desktop] tray picture: ${error?.message || error}`); }
  }
}
function createTray() {
  try {
    const image = nativeImage.createFromPath(shellIconPath);
    tray = new Tray(process.platform === 'win32' || image.isEmpty() ? shellIconPath : image.resize({ width:20, height:20 }));
    tray.on('click', showMainWindow);
    tray.on('double-click', showMainWindow);
    refreshTrayMenu();
  } catch (error) { console.error(`[voxora-desktop] tray unavailable: ${error?.message || error}`); tray = null; }
}
// Notifications outside the app are VEYNELO's own cards in the look of the current theme (notify-window.mjs).
// The look comes with each request from the page and is remembered for notices the shell shows by itself.
const FRAME_HEIGHT = 34;
let messageUnread = 0; // direct messages + mentions (unreadCount above is the open room's chat)
let notifier = null, notifyLook = { theme:'glass', scheme:'dark', accent:'#ff8a5c' };
function showNativeNotification(payload = {}) {
  if (!desktopPreferences.notifications || (mainWindow?.isFocused() && !payload.test)) return false;
  const title = cleanDesktopText(payload.title || 'VEYNELO', 64) || 'VEYNELO';
  const body = cleanDesktopText(payload.body || '', 180);
  const action = ['show-chat', 'open-conversation'].includes(payload.action) ? payload.action : 'show-window';
  if (typeof payload.theme === 'string') notifyLook = { theme:payload.theme.slice(0, 16), scheme:payload.scheme === 'light' ? 'light' : 'dark', accent:String(payload.accent || '').slice(0, 9) };
  try {
    notifier ||= createNotifier({ BrowserWindow, screen }, { onOpen:card => sendRendererAction(card.action) });
    notifier.show({ title, body, action, lifetime:Number(payload.lifetime) || 0, corner:String(payload.corner || ''), ...notifyLook });
    return true;
  } catch {
    // The themed card could not be created: fall back to the system notification.
    if (!Notification.isSupported()) return false;
    const notification = new Notification({ title, body, icon:shellIconPath, silent:Boolean(payload.silent) });
    notification.on('click', () => sendRendererAction(action));
    notification.show();
    return true;
  }
}
function findFreePort() {
  return new Promise((resolve, reject) => {
    const socket = net.createServer();
    socket.unref();
    socket.once('error', reject);
    socket.listen(0, '127.0.0.1', () => {
      const address = socket.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      socket.close(() => resolve(port));
    });
  });
}
async function waitForServer(origin, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${origin}/api/ready`, { cache:'no-store' });
      if (response.ok && (await response.json()).ready) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 120));
  }
  throw new Error('Локальное ядро VEYNELO не запустилось вовремя');
}
// 13.0: the built-in server is started only when it is needed (no address built in, «работать без сервера», tests).
// With a server on the internet it used to run beside the app for nothing: a whole extra process.
let localReady = null;
function ensureLocalServer() { return localReady || (localReady = startLocalServer().catch(error => { localReady = null; throw error; })); }
async function startLocalServer() {
  const port = await findFreePort();
  const serverEntry = path.join(runtimeRoot, 'server.mjs');
  const dataDir = path.join(app.getPath('userData'), 'data');
  fs.mkdirSync(dataDir, { recursive:true });
  localOrigin = `http://127.0.0.1:${port}`;
  serverProcess = spawn(process.execPath, [serverEntry], {
    cwd: runtimeRoot,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1', HOST: '127.0.0.1', PORT: String(port),
      DATA_DIR: dataDir, BUILTIN_STUN: '1'
    }
  });
  serverProcess.stdout?.on('data', data => console.log(`[voxora-core] ${String(data).trim()}`));
  serverProcess.stderr?.on('data', data => console.error(`[voxora-core] ${String(data).trim()}`));
  serverProcess.once('exit', code => {
    serverProcess = null;
    if (!quitting && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.executeJavaScript(`document.body.innerHTML='<main style="font:16px system-ui;padding:40px;color:#fff;background:#111;min-height:100vh"><h1>VEYNELO остановлена</h1><p>Встроенный сервер остановился с кодом ${Number(code ?? -1)}. Перезапусти приложение.</p></main>'`).catch(() => {});
    }
  });
  await waitForServer(localOrigin);
}
// (tests give the built-in address through VOXORA_DEFAULT_SERVER instead of the file)
// 14.0.1: a test never reads the file — after a release build it holds the owner's real server, and a test must not go there.
const defaultServer = process.env.VOXORA_DESKTOP_SMOKE ? serverCandidates({ preferred: process.env.VOXORA_DEFAULT_SERVER || '' }).list.slice(0, 1).map(url => ({ url, fallback: [] }))[0] || { url: '', fallback: [] } : readDefaultServer(path.dirname(fileURLToPath(import.meta.url)));
async function chooseInitialOrigin() {
  const environmentOrigin = normalizeRemoteOrigin(process.env.VOXORA_SERVER_URL || '');
  const plan = serverCandidates({ env: environmentOrigin, preferred: readServerPreference(), chosen: desktopPreferences.serverChosen === true, fallbacks: desktopPreferences.serverFallbacks || [], def: defaultServer });
  if (plan.local) { offline = null; await ensureLocalServer(); return localOrigin; }
  let why = '';
  for (const candidate of plan.list) {
    try {
      const info = await verifyVoxoraServer(candidate, plan.list.length > 1 ? 6000 : 10_000);
      let origin = candidate;
      // the server got a name or moved: go there, keep the old address as a spare
      const next = movedTo(origin, info.preferredOrigin);
      if (next) { try { await verifyVoxoraServer(next, 6000); origin = next; } catch (error) { console.error(`[voxora-desktop] announced address ${next} does not answer: ${error?.message || error}`); } }
      if (!environmentOrigin && (origin !== readServerPreference() || origin !== candidate)) saveDesktopPreferences({ serverUrl: origin, serverFallbacks: rememberFallback(rememberFallback(desktopPreferences.serverFallbacks, candidate), origin).filter(item => item !== origin) });
      offline = null; connectionFailure = ''; return origin;
    } catch (error) { why = why || String(error?.message || 'Сервер недоступен'); }
  }
  connectionFailure = why || 'Сервер недоступен';
  // A person who typed the address by hand (or a test) gets the built-in server with a notice, as before;
  // an app that came with its address built in shows «сервер недоступен» and keeps trying.
  if (environmentOrigin || desktopPreferences.serverChosen === true) { console.error(`[voxora-desktop] ${connectionFailure}; using local core`); await ensureLocalServer(); return localOrigin; }
  offline = { server: plan.list[0] || '', why: connectionFailure }; console.error(`[voxora-desktop] ${connectionFailure}; no server answers`);
  return '';
}
// Where to open the window: the lobby, a room of an invitation, or the «сервер недоступен» page.
function loadActive(room = '') {
  if (updateGate) return mainWindow.loadFile(path.join(path.dirname(fileURLToPath(import.meta.url)), 'updating.html'), { query: { version: updateGate.version, from: clientVersion } });
  if (offline) return mainWindow.loadFile(path.join(path.dirname(fileURLToPath(import.meta.url)), 'offline.html'), { query: { server: offline.server, why: offline.why } });
  return mainWindow.loadURL(room ? `${activeOrigin}/room/${encodeURIComponent(room)}?desktop=1` : `${activeOrigin}/?desktop=1`);
}
// An invitation from outside the page: a voxora:// link the system handed over, or one pasted on the offline page.
let pendingInvite = '';
async function openInvite(text) {
  const invite = parseInvite(text); if (!invite || !mainWindow || mainWindow.isDestroyed()) return false;
  if (invite.server && invite.server !== activeOrigin) {
    try { await verifyVoxoraServer(invite.server); } catch (error) { console.error(`[voxora-desktop] invitation: ${error?.message || error}`); return false; }
    markServerSeen(activeOrigin); rememberServer(invite.server); markServerSeen(invite.server);
    activeOrigin = invite.server; offline = null; connectionFailure = ''; saveServerPreference(invite.server);
  }
  if (!activeOrigin) return false;
  showMainWindow(); await loadActive(invite.room).catch(error => console.error(error)); return true;
}
const inviteFromArgs = list => (Array.isArray(list) ? list : []).find(item => /^(?:veynelo|voxora):/i.test(String(item || ''))) || '';
function configurePermissions() {
  const appSession = session.fromPartition('persist:voxora');
  const trusted = details => sameOrigin(details?.requestingUrl || details?.requestingOrigin || '');
  appSession.setPermissionCheckHandler((_webContents, permission, requestingOrigin, details) => {
    if(permission==='fullscreen')return _webContents===mainWindow?.webContents&&details?.isMainFrame===true&&sameOrigin(requestingOrigin);
    return permission === 'media' && (sameOrigin(requestingOrigin) || trusted(details));
  });
  appSession.setPermissionRequestHandler((_webContents, permission, callback, details) => {
    const fullscreen=permission==='fullscreen'&&_webContents===mainWindow?.webContents&&details?.isMainFrame===true&&trusted(details);
    callback(fullscreen||(permission === 'media' && trusted(details)));
  });
  appSession.setDisplayMediaRequestHandler(async (request, callback) => {
    const selected = selectedScreenSource;
    selectedScreenSource = null;
    if (!request.userGesture || !request.videoRequested || !sameOrigin(request.securityOrigin) || request.frame !== mainWindow?.webContents.mainFrame || !selected || selected.origin !== activeOrigin || Date.now()-selected.at > 30_000) { callback({}); return; }
    try {
      // Native confirmation cannot be hidden or impersonated by a remote renderer.
      stopApplicationAudio();
      const withAudio=selected.audio===true&&nativeAudioAvailable(nativeHelper);
      const target=withAudio?await resolveWindowProcess(nativeHelper,selected.source.id):null;
      const result = await dialog.showMessageBox(mainWindow, {type:'question',title:'VEYNELO — демонстрация экрана',message:`Показать «${selected.source.name}»?`,detail:withAudio?'Передаётся только звук приложения выбранного окна и его дочерних процессов. Другие приложения и системные уведомления не захватываются. Если это браузер, звук его других вкладок тоже относится к этому приложению.':'Участники комнаты увидят выбранный экран или окно без звука приложения.',buttons:['Отмена','Начать трансляцию'],defaultId:0,cancelId:0,noLink:true});
      if (result.response !== 1 || selected.origin !== activeOrigin || request.frame !== mainWindow?.webContents.mainFrame) { callback({}); return; }
      if(target)approvedAudioSource={...target,origin:activeOrigin,at:Date.now()};
      callback({video:selected.source});
    } catch { callback({}); }
  });
}
async function createWindow() {
  const { maximized: startMaximized, ...bounds } = readWindowBounds();
  mainWindow = new BrowserWindow({
    ...bounds,
    minWidth: 900,
    minHeight: 640,
    show: false,
    backgroundColor: '#141110',
    icon: iconPath,
    autoHideMenuBar: true,
    title: 'VEYNELO',
    // Own window frame: the page reaches the top edge, the minimise / maximise / close buttons float over it in the
    // theme's colours (the page sends them, see voxora:frame), and the top strip of the page drags the window.
    ...(process.platform === 'win32' ? { titleBarStyle:'hidden', titleBarOverlay:{ color:'#00000000', symbolColor:'#e9e6f2', height:FRAME_HEIGHT } } : {}),
    webPreferences: {
      preload: preloadPath,
      additionalArguments: desktopSmoke ? ['--voxora-smoke'] : [],
      partition: 'persist:voxora',
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      spellcheck: true
    }
  });
  mainWindow.webContents.on('did-create-window', (child, details) => { if (details.frameName === 'voxora-screen') { child.setAlwaysOnTop(true, 'screen-saver'); child.setMenuBarVisibility(false); child.webContents.setWindowOpenHandler(() => ({ action:'deny' })); child.webContents.on('will-navigate', event => event.preventDefault()); } });
  mainWindow.webContents.setWindowOpenHandler(({ url, frameName }) => {
    // The screen-share player in its own window (second monitor, on top of other windows). Blank page only, no node access.
    if (url === 'about:blank' && frameName === 'voxora-screen') return { action:'allow', overrideBrowserWindowOptions:{ width:960, height:560, minWidth:320, minHeight:200, alwaysOnTop:true, autoHideMenuBar:true, backgroundColor:'#000000', title:'VEYNELO — трансляция', icon:iconPath, webPreferences:{ sandbox:true, contextIsolation:true, nodeIntegration:false } } };
    if (/^https:\/\//i.test(url) && !sameOrigin(url)) shell.openExternal(url).catch(() => {});
    return { action:'deny' };
  });
  mainWindow.webContents.on('will-navigate', event => {
    const target = event.url;
    if (!sameOrigin(target)) { event.preventDefault(); if (/^https:\/\//i.test(target)) shell.openExternal(target).catch(() => {}); }
  });
  mainWindow.webContents.on('did-start-navigation',(_event,_url,inPlace,isMainFrame)=>{if(isMainFrame&&!inPlace){if(mainWindow.isFullScreen())mainWindow.setFullScreen(false);stopApplicationAudio();roomState.joined=false;activityMonitor.configure({joined:false});}});
  mainWindow.webContents.on('render-process-gone',(_event,details={})=>{const wasRoom=roomState.joined?(roomState.title||roomState.roomId):'';if(mainWindow.isFullScreen())mainWindow.setFullScreen(false);stopApplicationAudio();roomState.joined=false;activityMonitor.configure({joined:false});
    // 14.0: tell the person what happened instead of a white window (a clean exit and quitting are not crashes; a crash of the crash page itself is left alone)
    if(details.reason==='clean-exit'||quitting||crashed||!mainWindow||mainWindow.isDestroyed())return;
    crashed={reason:String(details.reason||'crashed'),at:Date.now()};console.error(`[voxora-desktop] window crashed: ${crashed.reason} (${details.exitCode})`);
    mainWindow.loadFile(crashedFile,{query:{reason:crashed.reason,code:String(details.exitCode??''),version:app.getVersion(),room:wasRoom,server:String(activeOrigin||''),when:new Date().toISOString()}}).catch(()=>{});refreshTrayMenu();});
  mainWindow.on('resize', saveWindowBounds);
  mainWindow.on('move', saveWindowBounds);
  mainWindow.on('focus', () => { mainWindow?.flashFrame(false); });
  for (const event of ['focus', 'blur', 'minimize', 'restore', 'hide', 'show']) mainWindow.on(event, () => setTimeout(() => { overlay.refresh(); }, 60));
  for (const event of ['maximize', 'unmaximize']) mainWindow.on(event, saveWindowBounds);
  mainWindow.on('leave-full-screen',()=>mainWindow?.webContents.send('voxora:screen-fullscreen-state',false));
  mainWindow.webContents.on('before-input-event',(_event,input)=>{if(input.type==='keyDown'&&input.key==='Escape'&&mainWindow?.isFullScreen()){mainWindow.setFullScreen(false);mainWindow.webContents.send('voxora:screen-fullscreen-state',false);}});
  mainWindow.on('close', event => {
    if (quitting || !tray || !desktopPreferences.closeToTray) return;
    event.preventDefault();
    mainWindow.hide();
    if (!trayHintShown) {
      trayHintShown = true;
      showNativeNotification({ title:'VEYNELO продолжает работать', body:'Окно скрыто в системный трей. Там же можно полностью выйти.', silent:true });
    }
  });
  // «Запускать свёрнутым»: the window stays in the tray until the person opens it (only when there is a tray to open it from).
  mainWindow.once('ready-to-show', () => { if (desktopSmoke) return; if (startMaximized) mainWindow?.maximize(); if (!(desktopPreferences.startMinimized && tray)) mainWindow?.show(); });
  mainWindow.on('closed', () => { mainWindow = null; });
  try { const invite = parseInvite(pendingInvite); pendingInvite = ''; await loadActive(invite && (!invite.server || invite.server === activeOrigin) ? invite.room : ''); }
  catch (error) {
    if (offline || activeOrigin === localOrigin) throw error;
    console.error(`[voxora-desktop] ${error?.message || error}; fallback to local core`);
    await ensureLocalServer();
    activeOrigin = localOrigin;
    await mainWindow.loadURL(`${localOrigin}/?desktop=1&serverFallback=1`);
  }
  if (desktopSmoke && process.env.VOXORA_DESKTOP_TEST_DRIVER !== '1') {
    let desktopUi = null;
    for (let attempt = 0; attempt < 20; attempt += 1) {
      desktopUi = await mainWindow.webContents.executeJavaScript(`(async () => { const button=document.getElementById('lobbyServer'); if(button && !document.querySelector('.desktop-server-modal')) button.click(); let connection=null,settings=null; try { [connection,settings]=await Promise.all([window.voxoraDesktop?.getConnection?.(),window.voxoraDesktop?.getSettings?.()]); } catch(error) { connection={error:String(error)}; } return {button:Boolean(button),modal:Boolean(document.querySelector('.desktop-server-modal')),preferences:Boolean(document.querySelector('#desktopCloseToTray')&&document.querySelector('#desktopNotifications')&&document.querySelector('#desktopStartAtLogin')),infoModal:Boolean(document.querySelector('.andu-info-bg')),desktop:window.voxoraDesktop?.desktop,bridge:Boolean(window.voxoraDesktop?.connectToServer),connection,settings,origin:location.origin,runtime:document.documentElement.dataset.runtime||'',toasts:document.getElementById('voxoraToasts')?.textContent||''}; })()`);
      if (desktopUi.button && desktopUi.modal && desktopUi.bridge) break;
      await new Promise(resolve => setTimeout(resolve, 150));
    }
    if (!desktopUi?.button || !desktopUi?.modal || !desktopUi?.preferences || !desktopUi?.bridge || !desktopUi?.settings) throw new Error(`Desktop server switcher did not initialize: ${JSON.stringify(desktopUi)}`);
    const captureGuard=await mainWindow.webContents.executeJavaScript(`(async()=>{const capability=await window.voxoraDesktop.getMediaCapabilities();let denied=false;try{await window.voxoraDesktop.startApplicationAudio();}catch{denied=true;}return {capability,denied};})()`);
    if(!captureGuard.denied||!captureGuard.capability?.automaticActivity)throw new Error('Desktop native capture guard failed: '+JSON.stringify(captureGuard));
    console.log('VOXORA_DESKTOP_CAPTURE_GUARD='+JSON.stringify(captureGuard));
    await new Promise(resolve => setTimeout(resolve, 300));
    const trayBridgeResult = await mainWindow.webContents.executeJavaScript(`Promise.all([window.voxoraDesktop.setRoomState({joined:true,title:'Smoke Room',roomId:'smoke',muted:true,deafened:false,participants:2}),window.voxoraDesktop.setUnreadCount(2)])`);
    if (!tray || unreadCount !== 2 || !roomState.joined || roomState.title !== 'Smoke Room') throw new Error(`Desktop tray state did not synchronize: ${JSON.stringify({tray:Boolean(tray),unreadCount,roomState,trayBridgeResult})}`);
    await mainWindow.webContents.executeJavaScript(`Promise.all([window.voxoraDesktop.setRoomState({joined:false}),window.voxoraDesktop.setUnreadCount(0)])`);
    const capturePath = String(process.env.VOXORA_DESKTOP_CAPTURE_PATH || '').trim();
    if (capturePath) {
      mainWindow.showInactive();
      await new Promise(resolve => setTimeout(resolve, 250));
      const modalPaint = await mainWindow.webContents.executeJavaScript(`(() => { const item=document.querySelector('.desktop-server-modal'); if(!item) return {exists:false}; const rect=item.getBoundingClientRect(); const parent=item.parentElement; const top=document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2); return {exists:true,display:getComputedStyle(item).display,opacity:getComputedStyle(item).opacity,parentDisplay:getComputedStyle(parent).display,parentZ:getComputedStyle(parent).zIndex,topClass:top?.className||top?.tagName,x:rect.x,y:rect.y,width:rect.width,height:rect.height}; })()`);
      console.log(`VOXORA_DESKTOP_MODAL_PAINT=${JSON.stringify(modalPaint)}`);
      const screenshot = await mainWindow.webContents.capturePage();
      fs.writeFileSync(capturePath, screenshot.toPNG());
      console.log(`VOXORA_DESKTOP_CAPTURE=${capturePath}`);
    }
    console.log('VOXORA_DESKTOP_SERVER_MODAL_READY');
    console.log('VOXORA_DESKTOP_TRAY_READY');
    console.log('VOXORA_DESKTOP_READY');
    setTimeout(() => app.quit(), 800);
  }
}
function startUpdater() {
  updater = createUpdater({
    app, fetchImpl: (url, options) => electronNet.fetch(url, options), getOrigin: () => (process.env.VOXORA_DESKTOP_SMOKE && process.env.VOXORA_UPDATE_ORIGIN) || activeOrigin, isLocal: origin => origin === localOrigin,
    currentVersion: clientVersion, dir: path.join(app.getPath('userData'), 'updates'),
    allowHttp: process.env.VOXORA_UPDATE_ALLOW_HTTP === '1', platform: process.env.VOXORA_UPDATE_PLATFORM || process.platform,
    onState: state => { if (updateGate && state.status === 'downloading') pushGate(state); if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('voxora:update-state', state); }
  });
  // Test runs stay quiet unless a test asks for the updater explicitly.
  if (!process.env.VOXORA_DESKTOP_SMOKE || process.env.VOXORA_UPDATE_TEST === '1') updater.start({ firstDelay: Number(process.env.VOXORA_UPDATE_DELAY) || 20000, every: 30 * 60 * 1000 });   // 13.0: looked for every half an hour (was four hours)
}
// ---- the obligatory update at start ----
const gateOn = () => !process.env.VOXORA_DESKTOP_SMOKE || process.env.VOXORA_UPDATE_GATE === '1';
async function decideUpdateGate() {
  const kept = keepAttempt(desktopPreferences.updateAttempt, { isNewer: version => newerVersion(version, clientVersion) });
  if (kept !== desktopPreferences.updateAttempt) saveDesktopPreferences({ updateAttempt: kept });
  if (!gateOn() || !updater) return;
  const origin = (process.env.VOXORA_DESKTOP_SMOKE && process.env.VOXORA_UPDATE_ORIGIN) || activeOrigin;
  const manifest = await updater.peek(6000);
  const decision = gateDecision({ platform: process.env.VOXORA_UPDATE_PLATFORM || process.platform, origin, local: origin === localOrigin, offline: Boolean(offline), manifest, attempt: kept });
  gateNote = decision.why;
  if (decision.gate) { updateGate = { version: manifest.version }; gateView = gateText({ status: 'checking', version: manifest.version }); }
}
function pushGate(state) {
  gateView = gateText({ ...state, version: state.version || updateGate?.version }, { tries: gateTries });
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('voxora:update-gate', gateView);
}
async function runUpdateGate() {
  let last = '';
  for (gateTries = 1; gateTries <= GATE_TRIES; gateTries += 1) {
    const state = await updater.check();
    if (updater.ready()) {
      saveDesktopPreferences({ updateAttempt: { ...nextAttempt(desktopPreferences.updateAttempt, updateGate.version), at: Date.now() } });
      pushGate({ status: 'installing' });
      if (process.env.VOXORA_UPDATE_DRY === '1') { console.log(`[voxora-desktop] update gate: would install ${updateGate.version}`); return; }
      await new Promise(resolve => setTimeout(resolve, 900));
      if (updater.install(true)) { quitting = true; setTimeout(() => app.quit(), 400); return; }
      last = 'Не удалось запустить установщик'; break;
    }
    last = state?.error || 'Ошибка загрузки';
    pushGate({ status: 'error', error: last });
    if (gateTries < GATE_TRIES) await new Promise(resolve => setTimeout(resolve, Number(process.env.VOXORA_UPDATE_RETRY_MS) || 2500));
  }
  // It did not work: say why, then let the person in — a broken update must not leave anyone without the app.
  pushGate({ status: 'gate-failed', error: last }); gateNote = `Обновление не установилось: ${last}. VEYNELO открыта как есть; попробую снова при следующем запуске.`;
  await new Promise(resolve => setTimeout(resolve, Number(process.env.VOXORA_UPDATE_RETRY_MS) || 3500));
  updateGate = null; await loadActive().catch(error => console.error(error));
}
function configureDesktopBridge() {
  // 13.0: what the whole app costs right now (all its processes) — shown in «Настройки → Вид».
  // 14.0: text size — the whole window is scaled, so nothing overlaps (the layout already works at smaller windows)
  ipcMain.handle('voxora:set-zoom', (event, value) => { if (!trustedIpc(event) || !mainWindow || mainWindow.isDestroyed()) return false; const zoom = [1, 1.15, 1.3].includes(Number(value)) ? Number(value) : 1; mainWindow.webContents.setZoomFactor(zoom); return zoom; });
  ipcMain.handle('voxora:usage', event => { if (!trustedIpc(event)) return null; const list = app.getAppMetrics(); return {cpu: list.reduce((sum, p) => sum + p.cpu.percentCPUUsage, 0) / Math.max(1, os.cpus().length), memMb: Math.round(list.reduce((sum, p) => sum + p.memory.workingSetSize, 0) / 1024), processes: list.length}; });
  ipcMain.handle('voxora:overlay', (event, value) => trustedIpc(event) ? overlay.set(value) : false);
  // Colours of the window buttons for the current theme (hex only).
  ipcMain.handle('voxora:frame', (event, value = {}) => {
    if (!trustedIpc(event) || process.platform !== 'win32' || !mainWindow || mainWindow.isDestroyed()) return false;
    const hex = (v, fallback) => (/^#[\da-f]{6}([\da-f]{2})?$/i.test(String(v || '')) ? String(v) : fallback);
    try { mainWindow.setTitleBarOverlay({ color:hex(value.color, '#00000000'), symbolColor:hex(value.symbolColor, '#e9e6f2'), height:FRAME_HEIGHT }); return true; } catch { return false; }
  });
  ipcMain.handle('voxora:update-state', event => trustedIpc(event) ? (updater?.state() || null) : null);
  ipcMain.handle('voxora:update-check', async event => trustedIpc(event) && updater ? updater.check() : null);
  ipcMain.handle('voxora:update-install', event => {
    if (!trustedIpc(event) || !updater?.ready()) return false;
    if (process.env.VOXORA_DESKTOP_SMOKE) { console.log('[voxora-desktop] update: would install now'); return true; }   // tests never run an installer
    saveDesktopPreferences({ updateAttempt: { ...nextAttempt(desktopPreferences.updateAttempt, updater.state().version), at: Date.now() } });
    if (!updater.install(true)) return false; quitting = true; setTimeout(() => app.quit(), 300); return true;
  });
  ipcMain.handle('voxora:update-gate', event => trustedIpc(event) ? gateView : null);
  ipcMain.handle('voxora:update-note', event => { if (!trustedIpc(event)) return ''; const note = gateNote; gateNote = ''; return note; });
  const mainFrame=event=>trustedIpc(event)&&event.senderFrame===mainWindow?.webContents.mainFrame;
  ipcMain.handle('voxora:screen-fullscreen',(event,enabled)=>{
    if(!mainFrame(event)||typeof enabled!=='boolean')return false;
    mainWindow.setFullScreen(enabled);return true;
  });
  ipcMain.handle('voxora:media-capabilities',event=>mainFrame(event)?{applicationAudio:nativeAudioAvailable(nativeHelper),automaticActivity:process.platform==='win32'&&fs.existsSync(nativeHelper)}:null);
  ipcMain.handle('voxora:start-application-audio',async event=>{
    const target=approvedAudioSource;approvedAudioSource=null;
    if(!mainFrame(event)||!target||target.origin!==activeOrigin||Date.now()-target.at>15000||!nativeAudioAvailable(nativeHelper))throw new Error('Сначала выбери окно и подтверди передачу его звука.');
    applicationAudio?.stop();
    const capture=startProcessAudio(nativeHelper,target,{
      onData:(id,pcm)=>{if(mainWindow&&!mainWindow.isDestroyed()&&!mainWindow.webContents.isDestroyed()&&sameOrigin(mainWindow.webContents.getURL()))mainWindow.webContents.send('voxora:application-audio',{id,pcm});else stopApplicationAudio();},
      onEnd:id=>{if(mainWindow&&!mainWindow.isDestroyed())mainWindow.webContents.send('voxora:application-audio',{id,ended:true});}
    });
    applicationAudio=capture;
    try{return await capture.ready;}catch(error){capture.stop();if(applicationAudio===capture)applicationAudio=null;throw error;}
  });
  ipcMain.on('voxora:ack-application-audio',(event,id)=>{if(mainFrame(event)&&applicationAudio?.id===id)applicationAudio.ack();});
  ipcMain.handle('voxora:stop-application-audio',(event,id)=>{if(mainFrame(event)&&applicationAudio?.id===id)stopApplicationAudio();});
  ipcMain.handle('voxora:automatic-activity',async(event,enabled)=>{
    if(!mainFrame(event)||process.platform!=='win32')throw new Error('Автоопределение доступно в Windows-клиенте.');
    if(typeof enabled==='boolean'){
      if(enabled&&!desktopPreferences.automaticActivity){
        const result=await dialog.showMessageBox(mainWindow,{type:'question',title:'VEYNELO — игровая активность',message:'Автоматически показывать запущенную игру?',detail:'Пока ты в комнате, VEYNELO локально сверяет процессы с каталогом игр и папками Steam/Epic. Участники получают название, значок EXE и время запуска распознанной игры. В каталоге публичной комнаты видны твоё имя и название игры. Список остальных программ, пути и заголовки окон не отправляются. Выключить можно в «Игровой активности».',buttons:['Отмена','Включить'],defaultId:0,cancelId:0,noLink:true});
        if(result.response!==1||!mainFrame(event))return {enabled:false,name:''};
      }
      saveDesktopPreferences({automaticActivity:enabled},{strict:true});
    }
    return pollActivity(typeof enabled==='boolean');
  });
  ipcMain.handle('voxora:check-activity',event=>{if(!mainFrame(event))return null;return pollActivity(true);});
  ipcMain.handle('voxora:add-game-rule',async(event,title)=>{
    if(!mainFrame(event)||process.platform!=='win32')throw new Error('Открой Windows Desktop.');
    const origin=activeOrigin;
    const selected=await dialog.showOpenDialog(mainWindow,{title:'Выбери EXE самой игры, не лаунчера',properties:['openFile'],filters:[{name:'Приложение игры',extensions:['exe']}]});
    if(selected.canceled)return {canceled:true};
    if(!mainFrame(event)||origin!==activeOrigin)throw new Error('Сеанс изменился.');
    const exe=path.basename(selected.filePaths[0]).replace(/\.exe$/i,'').toLowerCase();
    const name=cleanDesktopText(title,64)||exe;
    const rule=normalizeGameRules({[exe]:name});if(!rule[exe])throw new Error('Общий процесс Java/Node нельзя однозначно связать с игрой. Выбери отдельный EXE игры.');
    const rules=normalizeGameRules(desktopPreferences.gameRules);
    if(!rules[exe]&&Object.keys(rules).length>=32)throw new Error('Можно добавить до 32 игр. Удали лишнее правило.');
    saveDesktopPreferences({gameRules:{...rules,...rule}},{strict:true});return {...await pollActivity(true),added:{exe,name}};
  });
  ipcMain.handle('voxora:remove-game-rule',async(event,exe)=>{
    if(!mainFrame(event))return null;
    const rules=normalizeGameRules(desktopPreferences.gameRules);delete rules[String(exe)];saveDesktopPreferences({gameRules:rules},{strict:true});return pollActivity(true);
  });
  ipcMain.handle('voxora:update-game-override',async(event,key,value)=>{
    if(!mainFrame(event)||process.platform!=='win32')throw Error('Открой Windows Desktop.');
    const item=normalizeGameOverrides({[String(key)]:value});const normalized=String(key).toLowerCase();
    if(!item[normalized])throw Error('Некорректная программа.');
    const overrides=normalizeGameOverrides(desktopPreferences.gameOverrides);
    if(!overrides[normalized]&&Object.keys(overrides).length>=100)throw Error('Можно сохранить до 100 исправлений.');
    if(value?.reset===true)delete overrides[normalized];else overrides[normalized]=item[normalized];
    saveDesktopPreferences({gameOverrides:overrides},{strict:true});return pollActivity(true);
  });
  activityTimer=setInterval(pollActivity,3500);activityTimer.unref();
  ipcMain.handle('voxora:screen-sources', async event => {
    if (!trustedIpc(event) || event.senderFrame !== mainWindow?.webContents.mainFrame) return [];
    const origin = activeOrigin;
    const sources = await desktopCapturer.getSources({types:['screen','window'],thumbnailSize:{width:320,height:180},fetchWindowIcons:false});
    if (origin !== activeOrigin || !trustedIpc(event)) return [];
    screenSourceOrigin = origin;
    availableScreenSources = new Map(sources.slice(0,64).map(source => [source.id, source]));
    return [...availableScreenSources.values()].map(source => ({id:source.id,name:cleanDesktopText(source.name,120),thumbnail:source.thumbnail.toDataURL()}));
  });
  ipcMain.handle('voxora:select-screen-source', (event, id, audio) => {
    if (!trustedIpc(event) || event.senderFrame !== mainWindow?.webContents.mainFrame || screenSourceOrigin !== activeOrigin) throw new Error('Недоступный источник экрана');
    const source = availableScreenSources.get(String(id || ''));
    if (!source) throw new Error('Окно уже недоступно. Открой выбор экрана заново.');
    if(audio===true&&(!nativeAudioAvailable(nativeHelper)||!source.id.startsWith('window:')))throw new Error('Для изолированного звука выбери окно приложения. Требуется Windows 11 или Server build 20348+.');
    selectedScreenSource = {source,origin:activeOrigin,at:Date.now(),audio:audio===true};
    availableScreenSources.clear();
    return true;
  });
  ipcMain.handle('voxora:get-connection', event => trustedIpc(event) ? ({ mode:activeOrigin === localOrigin ? 'local' : 'remote', url:activeOrigin, localUrl:localOrigin, preferredUrl:readServerPreference(), error:connectionFailure }) : null);
  ipcMain.handle('voxora:get-desktop-settings', event => trustedIpc(event) ? ({ ...desktopPreferences }) : null);
  ipcMain.handle('voxora:set-desktop-settings', (event, patch = {}) => {
    if (!trustedIpc(event)) return null;
    return saveDesktopPreferences({
      closeToTray: patch.closeToTray !== false,
      notifications: patch.notifications !== false,
      startAtLogin: patch.startAtLogin === true,
      ...('startMinimized' in patch ? { startMinimized: patch.startMinimized === true } : {})
    });
  });
  ipcMain.handle('voxora:set-room-state', (event, value = {}) => {
    if (!trustedIpc(event)) return false;
    roomState = {
      joined:Boolean(value.joined), title:cleanDesktopText(value.title, 48), roomId:cleanDesktopText(value.roomId, 48),
      muted:Boolean(value.muted), deafened:Boolean(value.deafened), participants:Math.max(0,Math.min(99,Number(value.participants)||0)),
      status:['online','busy','dnd','away'].includes(value.status) ? value.status : 'online',
      recent:(Array.isArray(value.recent) ? value.recent : []).slice(0, 6).map(room => ({ id:cleanDesktopText(room?.id, 64), title:cleanDesktopText(room?.title, 48) })).filter(room => /^[\p{L}\p{N}_-]{1,64}$/u.test(room.id))
    };
    if(!roomState.joined)stopApplicationAudio();pollActivity();
    refreshTrayMenu();
    return true;
  });
  ipcMain.handle('voxora:set-unread', (event, value) => {
    if (!trustedIpc(event)) return false;
    unreadCount = Math.max(0, Math.min(999, Number(value) || 0));
    app.setBadgeCount(unreadCount);
    if (unreadCount && mainWindow && !mainWindow.isFocused()) mainWindow.flashFrame(true);
    refreshTrayMenu();
    return true;
  });
  ipcMain.handle('voxora:notify', (event, payload) => trustedIpc(event) && showNativeNotification(payload));
  // Unread direct messages and mentions: a number on the taskbar button and in the tray tooltip.
  ipcMain.handle('voxora:unread', (event, value = {}) => {
    if (!trustedIpc(event) || !mainWindow || mainWindow.isDestroyed()) return false;
    messageUnread = Math.max(0, Math.min(999, Math.floor(Number(value.count) || 0)));
    const badge = messageUnread && typeof value.badge === 'string' && value.badge.startsWith('data:image/png;base64,') && value.badge.length < 40000 ? nativeImage.createFromDataURL(value.badge) : null;
    try { mainWindow.setOverlayIcon(badge && !badge.isEmpty() ? badge : null, messageUnread ? `Новых сообщений: ${messageUnread}` : ''); } catch {}
    refreshTrayMenu();
    return true;
  });
  ipcMain.handle('voxora:connect-server', async (event, value) => {
    if (!trustedIpc(event)) return { ok:false, error:'Недоверенный источник' };
    try {
      // an invitation (link, address with a room, voxora://) is accepted wherever an address is
      const invite = parseInvite(value), room = invite?.server ? invite.room : '';
      const origin = normalizeRemoteOrigin(invite?.server || value);
      if (!origin) throw new Error('Укажи адрес сервера');
      const info = origin === localOrigin ? { version:'16.0.0' } : await verifyVoxoraServer(origin);
      markServerSeen(activeOrigin); rememberServer(origin); markServerSeen(origin);
      activeOrigin = origin; offline = null;
      connectionFailure = '';
      saveServerPreference(origin === localOrigin ? '' : origin);
      setTimeout(() => loadActive(room).catch(error => console.error(error)), 80);
      return { ok:true, url:origin, version:info.version };
    } catch (error) { return { ok:false, error:String(error?.message || error) }; }
  });
  ipcMain.handle('voxora:servers', async event => { if (!trustedIpc(event)) return null; if (Date.now() - serversPolledAt > 10000) await pollOtherServers().catch(() => {}); return ({ local: { url: localOrigin, active: activeOrigin === localOrigin }, servers: savedServers().map(item => ({ url: item.url, name: item.name || item.url, active: item.url === activeOrigin, unread: item.url !== activeOrigin && serverUnread.get(item.url) === true })) }); });
  ipcMain.handle('voxora:server-rename', (event, value = {}) => { if (!trustedIpc(event)) return null; const url = safeOrigin(value.url || ''), name = String(value.name || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 40); if (!url || !name) return false; saveDesktopPreferences({ servers: savedServers().map(item => item.url === url ? { ...item, name } : item) }); return true; });
  ipcMain.handle('voxora:server-remove', (event, value = {}) => { if (!trustedIpc(event)) return null; const url = safeOrigin(value.url || ''); saveDesktopPreferences({ servers: savedServers().filter(item => item.url !== url) }); serverUnread.delete(url); return true; });
  ipcMain.handle('voxora:idle-seconds', event => { if (!trustedIpc(event)) return 0; try { return powerMonitor.getSystemIdleTime(); } catch { return 0; } });
  rememberServer(activeOrigin === localOrigin ? '' : activeOrigin);
  setTimeout(() => pollOtherServers().catch(() => {}), 8000); setInterval(() => pollOtherServers().catch(() => {}), 90000).unref?.();
  // The offline page: try the known addresses again (the button, and quietly every half a minute).
  ipcMain.handle('voxora:crash-reopen', event => { if (!trustedIpc(event) || !crashed) return false; crashed = null; loadActive(); return true; });
  ipcMain.handle('voxora:retry-server', async event => {
    if (!trustedIpc(event)) return { ok:false, error:'Недоверенный источник' };
    const origin = await chooseInitialOrigin().catch(() => '');
    if (!origin) return { ok:false, error:connectionFailure || 'Сервер всё ещё не отвечает' };
    activeOrigin = origin; rememberServer(origin === localOrigin ? '' : origin);
    setTimeout(() => loadActive().catch(error => console.error(error)), 80);
    return { ok:true, url:origin };
  });
  ipcMain.handle('voxora:use-local-server', async event => {
    if (!trustedIpc(event)) return { ok:false, error:'Недоверенный источник' };
    try { await ensureLocalServer(); } catch (error) { return { ok:false, error:String(error?.message || error) }; }
    offline = null;
    markServerSeen(activeOrigin);
    activeOrigin = localOrigin;
    connectionFailure = '';
    saveServerPreference('');
    setTimeout(() => mainWindow?.loadURL(`${localOrigin}/?desktop=1`).catch(error => console.error(error)), 80);
    return { ok:true, url:localOrigin, version:'16.0.0' };
  });
}
function stopServer() {
  if (!serverProcess) return;
  try { serverProcess.kill(); } catch {}
  serverProcess = null;
}

// Screen share codecs: HEVC (H.265) over WebRTC with the GPU encoder/decoder where the hardware has one.
// Must be set before the app is ready. AV1, H.264 and VP9 need no switch.
app.commandLine.appendSwitch('enable-features', 'WebRtcAllowH265Send,WebRtcAllowH265Receive,PlatformHEVCEncoderSupport,PlatformHEVCDecoderSupport');
// The product is called VEYNELO since 13.0. Everything the app keeps on the computer (preferences, the login, the
// data of the built-in server) stays in the folder it always used — named after the old name — so nobody loses
// anything by updating. Tests choose their own folder before this file is loaded.
if (!process.env.VOXORA_DESKTOP_SMOKE) { try { app.setPath('userData', path.join(app.getPath('appData'), 'Vox' + 'ora')); } catch {} }
const singleInstance = app.requestSingleInstanceLock();
if (!singleInstance) app.quit();
else {
  app.on('second-instance', (_event, argv) => {
    showMainWindow();
    const link = inviteFromArgs(argv); if (link) openInvite(link).catch(error => console.error(error));
  });
  // voxora://join?server=…&room=… — invitations open the app (registered for the installed app only).
  pendingInvite = inviteFromArgs(process.argv);
  if (app.isPackaged) { for (const scheme of ['veynelo', 'voxora']) { try { app.setAsDefaultProtocolClient(scheme); } catch {} } }   // old invitations keep working
  app.on('open-url', (event, url) => { event.preventDefault(); if (mainWindow) openInvite(url).catch(() => {}); else pendingInvite = url; });
  app.whenReady().then(async () => {
    // Test runs (plain electron.exe) get their own identity so Windows never ties the real app's toasts to the Electron atom.
    app.setAppUserModelId(process.env.VOXORA_DESKTOP_SMOKE ? 'io.voxora.desktop.qa' : 'io.voxora.desktop');
    Menu.setApplicationMenu(null);
    desktopPreferences = readDesktopPreferences();
    syncLoginItemSettings();
    // an invitation that started the app decides the server before anything else is tried
    { const invite = parseInvite(pendingInvite); if (invite?.server && invite.server !== readServerPreference()) { try { await verifyVoxoraServer(invite.server, 8000); saveServerPreference(invite.server); } catch {} } }
    activeOrigin = await chooseInitialOrigin();
    configurePermissions();
    configureDesktopBridge();
    createTray();
    startUpdater();
    await decideUpdateGate();
    await createWindow();
    if (updateGate) runUpdateGate().catch(error => console.error(error));
    // After sleep/hibernate the renderer's timers were frozen: tell it to reconnect audio and signalling.
    for (const event of ['resume', 'unlock-screen']) powerMonitor.on(event, () => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('voxora:tray-action', 'system-resume'); });
  }).catch(error => {
    console.error(error);
    stopServer();
    app.quit();
  });
  app.on('activate', () => { if (!mainWindow && (activeOrigin || offline)) createWindow().catch(() => {}); });
  app.on('before-quit', () => { overlay.destroy(); notifier?.closeAll(); if (updater?.ready()) updater.install(false); updater?.stop(); quitting = true; stopApplicationAudio();clearInterval(activityTimer);saveWindowBounds(); tray?.destroy(); tray = null; app.setBadgeCount(0); stopServer(); });
  app.on('window-all-closed', () => { if (!desktopPreferences.closeToTray || !tray) app.quit(); });
}

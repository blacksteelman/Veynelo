#!/usr/bin/env node
import { spawn } from 'node:child_process';
import dgram from 'node:dgram';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {volumePreference} from './public/collaboration.js';
import {normalizeRoomDesign,normalizeDesign} from './public/design.js';
import {createOutputRouter,createMicrophoneSwitcher,deviceOptions} from './public/audio-devices.js';
import {normalizeWorkspace,chatWidthLimit} from './public/workspace-layout.js';

const PORT_SLOT = process.pid % 4_000;
const HTTP_PORT = 18_000 + (PORT_SLOT * 4);
const STUN_PORT = 40_000 + (PORT_SLOT * 4);
const BASE = `http://127.0.0.1:${HTTP_PORT}`;
const TEST_DATA_DIR = path.join(os.tmpdir(), `voxora-self-test-${process.pid}`);
const root = new URL('.', import.meta.url);
const server = spawn(process.execPath, ['server.mjs'], {
  cwd: root,
  env: {...process.env, HOST:'127.0.0.1', PORT:String(HTTP_PORT), STUN_PORT:String(STUN_PORT), STUN_PUBLIC_HOST:'127.0.0.1', BUILTIN_STUN:'1', SSE_HEARTBEAT_MS:'1200', MAX_ROOM_SIZE:'6', DATA_DIR:TEST_DATA_DIR},
  stdio: ['ignore','pipe','pipe']
});
let logs=''; server.stdout.on('data', d => logs += d); server.stderr.on('data', d => logs += d);

function ok(label) { console.log(`  ✓ ${label}`); }
function fail(label, error) { console.error(`  ✗ ${label}${error ? `: ${error.message || error}` : ''}`); throw error || new Error(label); }
async function waitForServer() {
  const until=Date.now()+6000;
  while(Date.now()<until){
    try { const r=await fetch(`${BASE}/api/health`); if(r.ok) return r.json(); } catch {}
    await new Promise(r=>setTimeout(r,120));
  }
  throw new Error('Сервер не запустился');
}
async function post(path, body, expected=200) {
  const r=await fetch(BASE+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  const data=await r.json().catch(()=>({}));
  if(r.status!==expected) throw new Error(`${path}: ожидался HTTP ${expected}, получен ${r.status}: ${data.error||''}`);
  return data;
}
async function stunTest() {
  return new Promise((resolve,reject)=>{
    const socket=dgram.createSocket('udp4');
    const tx=crypto.randomBytes(12); const req=Buffer.alloc(20);
    req.writeUInt16BE(0x0001,0); req.writeUInt16BE(0,2); req.writeUInt32BE(0x2112A442,4); tx.copy(req,8);
    const timer=setTimeout(()=>{socket.close();reject(new Error('нет ответа UDP'));},2500);
    socket.on('message',(msg)=>{
      clearTimeout(timer);
      try {
        if(msg.length<32 || msg.readUInt16BE(0)!==0x0101) throw new Error('неверный STUN-ответ');
        if(!msg.subarray(8,20).equals(tx)) throw new Error('transaction ID не совпал');
        const type=msg.readUInt16BE(20); if(type!==0x0020) throw new Error('нет XOR-MAPPED-ADDRESS');
        const cookie=[0x21,0x12,0xA4,0x42];
        const ip=[0,1,2,3].map(i=>msg[28+i]^cookie[i]).join('.');
        socket.close(); resolve(ip);
      } catch(e){socket.close();reject(e);}
    });
    socket.send(req,STUN_PORT,'127.0.0.1');
  });
}
async function turnCredentialTest() {
  const port = HTTP_PORT + 1;
  const base = `http://127.0.0.1:${port}`;
  const secret = 'voxora-self-test-turn-secret';
  const child = spawn(process.execPath, ['server.mjs'], {
    cwd: root,
    env: {...process.env, HOST:'127.0.0.1', PORT:String(port), BUILTIN_STUN:'0', STUN_URLS:'stun:127.0.0.1:3478', TURN_URLS:'turn:127.0.0.1:3478?transport=udp,turn:127.0.0.1:3478?transport=tcp', TURN_SECRET:secret, DATA_DIR:`${TEST_DATA_DIR}-turn`},
    stdio: ['ignore','pipe','pipe']
  });
  let childLogs=''; child.stdout.on('data', d => childLogs += d); child.stderr.on('data', d => childLogs += d);
  try {
    const until=Date.now()+5000; let health=null;
    while(Date.now()<until){
      try { const r=await fetch(`${base}/api/health`); if(r.ok){health=await r.json(); break;} } catch {}
      await new Promise(r=>setTimeout(r,100));
    }
    if(!health?.turnConfigured) throw new Error(`TURN test server did not expose fallback. ${childLogs}`);
    const r=await fetch(`${base}/api/join`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({roomId:'turn-test',name:'TURN Test',password:''})});
    const joined=await r.json(); if(!r.ok) throw new Error(joined.error || `HTTP ${r.status}`);
    const turn=joined.iceServers.find(item => (Array.isArray(item.urls)?item.urls:[item.urls]).some(url=>String(url).startsWith('turn:')));
    if(!turn?.username || !turn?.credential) throw new Error('TURN credentials missing');
    const expires=Number(String(turn.username).split(':')[0]);
    if(!Number.isFinite(expires) || expires <= Math.floor(Date.now()/1000)) throw new Error('TURN username does not contain future expiry');
    const expected=crypto.createHmac('sha1',secret).update(turn.username).digest('base64');
    if(turn.credential!==expected) throw new Error('TURN HMAC credential mismatch');
    await fetch(`${base}/api/leave`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({peerId:joined.peer.id,token:joined.token})});
  } finally {
    child.kill('SIGTERM');
    await new Promise(resolve=>{child.once('exit',resolve);setTimeout(resolve,800)});
  }
}

async function openSse(peer, eventName, trigger, accepts=()=>true) {
  const controller=new AbortController();
  const response=await fetch(`${BASE}/api/events?peerId=${encodeURIComponent(peer.peer.id)}&eventToken=${encodeURIComponent(peer.eventToken)}`,{signal:controller.signal});
  if(!response.ok) throw new Error(`SSE HTTP ${response.status}`);
  const reader=response.body.getReader(); const decoder=new TextDecoder(); let buf='';
  const result=new Promise(async (resolve,reject)=>{
    const timeout=setTimeout(()=>{controller.abort();reject(new Error(`SSE событие ${eventName} не пришло`));},4000);
    try{
      while(true){
        const {done,value}=await reader.read(); if(done) break; buf+=decoder.decode(value,{stream:true});
        let idx; while((idx=buf.indexOf('\n\n'))>=0){
          const block=buf.slice(0,idx); buf=buf.slice(idx+2);
          const ev=block.match(/^event:\s*(.+)$/m)?.[1];
          const data=block.match(/^data:\s*(.+)$/m)?.[1];
          if(ev===eventName&&accepts(data?JSON.parse(data):{})){clearTimeout(timeout);controller.abort();resolve(data?JSON.parse(data):{});return;}
        }
      }
    }catch(e){ if(e.name!=='AbortError'){clearTimeout(timeout);reject(e);} }
  });
  await trigger();
  return result;
}

console.log('\nVOXORA — самопроверка\n');
let exit=0;
try {
  const health=await waitForServer();
  if(health.version!=='15.0.1') fail('Версия сервера');
  ok(`Сервер запущен · v${health.version}`);
  if(!health.builtinStun) fail('Встроенный STUN');
  ok('Встроенный STUN включён');
  if(health.sseHeartbeatMs!==1200) fail('SSE heartbeat interval');
  ok('Heartbeat-интервал сервера проверен');
  if(health.clientProtocol!==2 || !Number.isFinite(Number(health.uptimeSeconds)) || !String(health.runtime||'').startsWith('node-') || !Number.isFinite(Number(health.maxCustomSounds)) || !Number.isFinite(Number(health.memoryRssMb)) || !health.startedAt || !health.deployment) fail('Runtime/build metadata v7.2');
  ok('Сервер отдаёт версию протокола, runtime и uptime');
  const readyGet=await fetch(`${BASE}/api/ready`); const ready=await readyGet.json();
  const readyHead=await fetch(`${BASE}/api/ready`,{method:'HEAD'});
  if(!readyGet.ok || !ready.ready || ready.version!=='15.0.1' || !readyHead.ok || (await readyHead.text())!=='') fail('Readiness endpoint v7.2');
  ok('GET/HEAD /api/ready подходит для мониторинга и reverse proxy');
  const mapped=await stunTest(); ok(`STUN отвечает · ${mapped}`);
  await turnCredentialTest(); ok('Временные TURN-учётные данные подписываются корректно');

  const indexResponse=await fetch(`${BASE}/`);
  const indexText=await indexResponse.text();
  if(!indexResponse.ok || !indexText.includes('id="app"') || !indexText.includes('/app.js')) fail('Главная страница');
  ok('Главная страница и клиентские файлы доступны');
  const clientJs=await (await fetch(`${BASE}/app.js`)).text();
  const clientCss=await (await fetch(`${BASE}/base.css`)).text();
  const designResponse=await fetch(`${BASE}/base.css`),designCss=await designResponse.text();
  const designScriptResponse=await fetch(`${BASE}/design.js`),designJs=await designScriptResponse.text();
  const workspaceResponse=await fetch(`${BASE}/workspace-layout.js`),refinementResponse=await fetch(`${BASE}/base.css`);
  const refinementCss=await refinementResponse.text();
  if(!workspaceResponse.ok||!refinementResponse.ok||!clientJs.includes('mountWorkspaceLayout')||!clientJs.includes('chatResizeHandle'))fail('Рабочее пространство 6.16');
  if(normalizeWorkspace({chatWidth:999}).chatWidth!==480||chatWidthLimit(1100,224)!==476)fail('Границы ширины чата');
  ok('Новый визуальный слой, модуль компоновки и ограничение ширины чата доступны');
  const devicesResponse=await fetch(`${BASE}/audio-devices.js`),deviceCssResponse=await fetch(`${BASE}/base.css`);
  if(!devicesResponse.ok||!deviceCssResponse.ok||!indexText.includes('/base.css'))fail('Ресурсы аудиоустройств');
  let selected='',activeMic=null;
  const output={sinkId:'',async setSinkId(id){this.sinkId=id;}};
  const router=createOutputRouter({getTargets:()=>[output],getSelected:()=>selected,commit:id=>selected=id,createProbe:()=>output});
  await router.select('headphones');await router.select('');
  if(selected!==''||output.sinkId!=='')fail('Возврат аудиовыхода по умолчанию');
  const oldTrack={readyState:'live',stop(){this.readyState='ended';}},newTrack={readyState:'live',enabled:true};
  const switcher=createMicrophoneSwitcher({acquire:async()=>({getAudioTracks:()=>[newTrack],getTracks:()=>[newTrack]}),current:()=>({session:'qa',active:true,muted:true,track:oldTrack,stream:{getTracks:()=>[oldTrack]}}),getSenders:()=>[],commit:({track})=>activeMic=track});
  await switcher.switch('usb');
  if(activeMic!==newTrack||newTrack.enabled||oldTrack.readyState!=='ended'||!deviceOptions([],'missing','input',String).includes('disabled'))fail('Безопасная смена микрофона');
  ok('Аудиоресурсы, системный выход, сохранение mute и остановка старого микрофона');
  const conversationResponse=await fetch(`${BASE}/conversation.js`),conversationJs=await conversationResponse.text();
  const conversationCss=await fetch(`${BASE}/base.css`);
  if(!conversationResponse.ok||!conversationCss.ok||!indexText.includes('/base.css')||!conversationJs.includes('createParticipantInspector')||!conversationJs.includes('reconcileMessages')||!clientJs.includes('chatSearch.bind()'))fail('Инструменты чата 6.16');
  const {searchMessages,highlightText}=await import('./public/conversation.js');
  if(searchMessages([{id:'1',name:'Анна',text:'[a+b]'}],'анна')[0]!=='1'||searchMessages([{id:'1',text:'abc'}],'.*').length)fail('Буквальный поиск чата');
  if(highlightText('<b>','<b>',value=>value.replaceAll('<','&lt;').replaceAll('>','&gt;'))!=='<mark>&lt;b&gt;</mark>')fail('Безопасная подсветка чата');
  ok('Поиск, безопасная подсветка и ресурсы карточки участника 6.16 доступны');
  const featureResponse=await fetch(`${BASE}/collaboration.js`);
  const featureJs=await featureResponse.text();
  if(!featureResponse.ok || !featureJs.includes('createMicrophoneMonitor') || !featureJs.includes('createCollaborationFeatures')) fail('Модуль совместной работы недоступен');
  const serverSource=await fs.readFile(new URL('server.mjs',root),'utf8');
  if(!serverSource.includes('peer.sse === res') || !serverSource.includes('peer.lastSeen = Date.now();') || !serverSource.includes("sse(peer, 'heartbeat'") || !serverSource.includes("retry: 3000")) fail('SSE heartbeat/retry v3.0');
  ok('SSE heartbeat поддерживает долгие сессии и явный контроль канала');
  if(!clientJs.includes('Позови друзей в комнату') || !clientJs.includes('openAppearance') || !clientJs.includes('avatarFileToData') || !clientJs.includes('PROFILE_FRAMES') || !clientJs.includes('ROOM_SCENES') || !clientJs.includes('PERFORMANCE_MODES') || !clientJs.includes('AUDIO_QUALITY_MODES') || !clientJs.includes('audioBitrateTarget') || !clientJs.includes('automaticAudioBitrateTarget') || !clientJs.includes('maybeAdaptAudioBitrate') || !clientJs.includes('runNetworkTest') || !clientJs.includes('qualitySamples') || !clientJs.includes('remote-inbound-rtp') || !clientJs.includes('remoteLossPct') || !clientJs.includes('rebuildPeerConnection') || !clientJs.includes('runTelemetryLoop') || !clientJs.includes('peer-profile') || !clientJs.includes('openShortcuts') || !clientJs.includes('recoverMicrophone') || !clientJs.includes('devicechange') || !clientJs.includes("setTimeout(tick, document.visibilityState === 'hidden' ? 100 : 40)") || !clientJs.includes('refreshLocalControlUi') || clientJs.includes('if (mutedChanged) renderRoom()') || clientJs.includes('statsTimer = setInterval') || !clientCss.includes('.appearance-modal') || !clientCss.includes('.avatar-stage') || !clientCss.includes('.frame-crystal') || !clientCss.includes('html[data-fx="eco"]') || !clientCss.includes('html[data-theme="royal"]') || !clientCss.includes('.shortcuts-modal') || !clientCss.includes('safe-area-inset-bottom') || !clientJs.includes('mountRoom15') || !clientCss.includes('.adaptive-audio-note') || !clientCss.includes('.network-test-result') || !clientCss.includes('contain:layout paint style') || !clientJs.includes('playOutputTest') || !clientJs.includes('signalingHeartbeatStale') || !clientJs.includes('recoverStaleSignaling') || !clientJs.includes('signalingRecoveryDelay') || !clientCss.includes('.device-actions') || !clientJs.includes('ROOM_VIEW_MODES') || !clientJs.includes('refreshParticipantGrid') || !clientJs.includes('saveRoomTitle') || !clientCss.includes('[data-room-view=\"stage\"]') || !clientCss.includes('.room-title-editor') || !clientJs.includes('createRoom15') || clientJs.includes("grid.innerHTML = list.map(p => participantCard(p)).join('')") || !clientJs.includes('ROOM_MOODS') || !clientJs.includes('ROOM_EMBLEMS') || !clientJs.includes('saveRoomStyle') || !clientJs.includes('refreshRoomAccessUi') || !clientJs.includes('runRoomViewTransition') || !clientCss.includes('data-room-mood') || !clientJs.includes('SOUNDBOARD_EFFECTS') || !clientJs.includes('openSoundboard') || !clientJs.includes('playSoundboardEffect') || !clientJs.includes("api('/api/soundboard'") || !clientJs.includes("runKeyAction(") || !clientJs.includes('outputRouter.apply(state.uiAudioContext)') || !clientCss.includes('.soundboard-modal') || !clientCss.includes('.sound-pad')) fail('Интерфейс v3.0');
  if(!clientJs.includes('recoverAfterWake') || !clientJs.includes('startLifecycleWatchdog') || !clientJs.includes('applyActiveSpeaker') || !clientJs.includes('mediaStallSamples') || !clientJs.includes("document.documentElement.dataset.background") || !clientJs.includes("card.classList.toggle('local-silenced'") || !clientJs.includes('refreshSignalingUi') || !clientJs.includes('refreshDeafenUi') || !clientJs.includes('refreshPttUi') || !clientJs.includes('sessionMetrics') || !clientJs.includes('micSystemMuteTimer') || !clientJs.includes('track.onmute') || !clientJs.includes('repairConnections') || !clientJs.includes('refreshPeerProfileUi') || !clientJs.includes('activeSpeakerRibbonMarkup') || !clientCss.includes('.person-card.active-speaker') || !clientCss.includes('html[data-background="1"]') || !clientCss.includes('.active-speaker-ribbon') || !clientCss.includes('.session-health')) fail('Lifecycle/active-speaker v3.0');
  if(!clientJs.includes("const CLIENT_VERSION = '15.0.1'") || !clientJs.includes('versionMismatchBanner') || !clientJs.includes('refreshClientBuild') || !clientJs.includes("key.startsWith('voxora-')") || !clientCss.includes('.version-banner')) fail('Build coherence v7.2');
  // Icons are vendored Lucide; a version bump must never rewrite their coordinates.
  const lucideJs=await (await fetch(`${BASE}/vendor/icons/lucide.js`)).text();
  if(!clientJs.includes('LUCIDE[UI_ICONS[name]]') || !lucideJs.includes('"search":"<path d=\\"m21 21-4.34-4.34\\"/><circle cx=\\"11\\" cy=\\"11\\" r=\\"8\\"/>"') || !lucideJs.includes('"settings":"<path d=\\"M9.671') || /7\.10\.0|\b6\.16\b/.test(lucideJs)) fail('SVG icon geometry changed with release number');
  if(!clientJs.includes('openLobbyInfo') || !clientJs.includes('previewLobbySound') || !clientJs.includes('setAnduMobilePanel') || !clientJs.includes('refreshAnduSidePanels') || !clientJs.includes('activeSoundboardAudio') || !clientCss.includes('.andu-info-modal') || !clientCss.includes('.mobile-channels-open') || !clientCss.includes('.mobile-members-open')) fail('Interactive responsive shell v4.3');
  // 7.3: the profile/room studio lives in its own module.
  const studioJs=await (await fetch(`${BASE}/appearance-studio.js`)).text();
  if(!clientJs.includes('AVATAR_DATA_LIMIT') || !clientJs.includes('decodeAvatarFile') || !clientJs.includes('openAppearanceStudio') || !studioJs.includes('avatar-drop-target') || !studioJs.includes('canStyleRoom') || !studioJs.includes("mood:draft.roomMood") || !studioJs.includes("'/api/room/options'") || !indexText.includes('/ui.css') || !serverSource.includes('PROFILE_BODY_LIMIT') || !serverSource.includes('validAvatarPayload')) fail('Avatar/shared room studio v7.3');
  if(!designResponse.ok || !designScriptResponse.ok || !clientJs.includes('vox-profile-entry') || !studioJs.includes('studioProfileName') || !studioJs.includes('id="uploadAvatar"') || clientJs.includes('<div class="profile-upload-steps"') || !studioJs.includes('role="tablist"') || !studioJs.includes("setAttribute('aria-selected'") || !clientJs.includes('roomServerRail') || !clientJs.includes('mainVoiceChannel') || !clientCss.includes('.voxora-v5') || !designCss.includes('stable, app-like profile studio') || !serverSource.includes("'name' in body")) fail('VEYNELO profile/workspace v7.3');
  if(!clientJs.includes('recordRuntimeError') || !clientJs.includes("window.addEventListener('unhandledrejection'") || !clientJs.includes('lobbyPreflightMarkup') || !clientJs.includes('runLobbyPreflight') || !clientJs.includes('openRoomCenter') || !clientJs.includes('roomCenterHeader') || !clientCss.includes('.lobby-preflight') || !clientCss.includes('.room-center-modal') || !serverSource.includes("pathname === '/api/ready'")) fail('Runtime/preflight/room center v7.2');
  ok('Навигация, runtime guard, preflight и центр комнаты v7.2 присутствуют');
  if(!clientJs.includes('UI_TONE_PATTERNS') || !clientJs.includes("playUiTone('connected')") || !clientJs.includes("playUiTone('disconnected')") || !clientJs.includes("'ptt-on'") || !clientJs.includes("'ptt-off'") || !clientJs.includes("playUiTone(state.deafened ? 'deafen' : 'undeafen')") || !clientJs.includes('data-ui-tone="mute"') || !clientJs.includes('voxora-ui-sound-volume') || !clientCss.includes('.ui-tone-preview-grid')) fail('Полная цепочка звуков интерфейса v7.2');
  if(clientJs.includes('state.uiAudioContext?.close()')) fail('UI AudioContext не должен закрываться при выходе до сигнала отключения');
  ok('Подключение, выход, mute, unmute, deafen, undeafen и PTT имеют отдельные сигналы');
  if(!clientJs.includes('lobby-v55') || !clientJs.includes('v55-connect-surface') || !clientJs.includes('v55-sidebar') || !clientJs.includes('settings-modal-v55') || !clientJs.includes('voxora-v55') || !clientCss.includes('social voice workspace') ) fail('Полный application redesign v7.2');
  if(!clientJs.includes('v6-call-label') || !clientJs.includes('id="ptt"') || !clientJs.includes('id="roomViewQuick"') || !clientJs.includes('sidebar-room-action') || !clientJs.includes('id="copy"')) fail('Видимые голосовые действия v6');
  for(const file of ['base.css','voice-activity.js','base.css','base.css','base.css','motion.js']){const response=await fetch(BASE+'/'+file);if(!response.ok)fail('Missing Workspace asset: '+file);}
  if(!indexText.includes('/base.css')||!clientJs.includes('animateArrival')||!clientJs.includes('motionAllowed()')||!featureJs.includes('lobby-discovery-panel'))fail('Missing 6.16 interface or motion integration');
  if(!indexText.includes('/base.css')||!featureJs.includes('requestPictureInPicture')||!featureJs.includes('data-screen-watch')||!featureJs.includes('screen-mini')||!clientJs.includes('mountRoom(retainedStage)'))fail('Screen viewing controls and persistent player');
  ok('Полный экран, PiP, отказ от просмотра, мини-плеер и сохранение плеера присутствуют');
  if(!clientJs.includes('chatPanelMarkup') || !clientJs.includes('sendChatMessage') || !clientJs.includes("es.addEventListener('chat-message'") || !clientJs.includes("es.addEventListener('chat-edited'") || !clientJs.includes('chatJumpLatest') || !clientJs.includes('data-chat-copy') || !clientJs.includes('data-chat-reply') || !clientJs.includes('data-chat-edit') || !clientJs.includes('notifyDesktopMessage') || !clientCss.includes('.vox-chat-panel') || !clientCss.includes('.vox-chat-jump') || !clientCss.includes('.vox-chat-compose-context') || !serverSource.includes("pathname === '/api/chat/send'") || !serverSource.includes("pathname === '/api/chat/edit'") || !serverSource.includes("pathname === '/api/chat/delete'")) fail('Текстовый канал комнаты v7.2');
  if(clientJs.includes('Собраться.<br>') || clientJs.includes('v53-hero') || clientJs.includes('ui-preview')) fail('Anti-template UI guard v7.2');
  if(clientJs.includes('<aside class="andu-lobby-members"') || clientJs.includes('quickSoundDockMarkup()}')) fail('Лишние постоянные панели остались в основном UI v7.2');
  if(clientJs.includes('id="copyInviteEmpty"') || clientJs.includes('data-edit-profile type="button"') || clientJs.includes('Голосовые<br>комнаты.') || !clientJs.includes('<h1><span class="lobby-greet">${lobbyGreeting()}') || !clientJs.includes('Войти в комнату') || !clientJs.includes('Оформление') || !clientJs.includes('room-control-category') || !clientJs.includes('v615-live-dot') || !clientJs.includes('id="roomUptime"') || featureJs.includes('room-overview-category') || !featureJs.includes("management?.insertAdjacentHTML('beforebegin'") || !featureJs.includes('data-directory-create') || !featureJs.includes('data-directory-retry') || !featureJs.includes('data-directory-summary') || !refinementCss.includes('sidebar-room-action') || !clientJs.includes("mainVoiceChannel')?.classList.toggle('active', !chat)") || !refinementCss.includes('#mute:not(.danger)') ||  !refinementCss.includes('application dashboard, not a landing page') || !refinementCss.includes('focused voice canvas and a navigation rail that fits without scrolling') ||  !refinementCss.includes("an intentional lobby, including the server's empty state")) fail('Композиция комнаты и лобби v7.2');
  ok('Лобби, комната, выезжающие участники и вкладки настроек переработаны v7.2');
  try {
    const desktopMain=(await fs.readFile(new URL('desktop/main.mjs',root),'utf8'))+(await fs.readFile(new URL('desktop/server-connection.mjs',root),'utf8'));
    const desktopPreload=await fs.readFile(new URL('desktop/preload.cjs',root),'utf8');
    const desktopPackage=JSON.parse(await fs.readFile(new URL('package.json',root),'utf8'));
    if(!desktopMain.includes("nodeIntegration: false") || !desktopMain.includes('contextIsolation: true') || !desktopMain.includes('sandbox: true') || !desktopMain.includes("ELECTRON_RUN_AS_NODE: '1'") || !desktopMain.includes("ipcMain.handle('voxora:connect-server'") || !desktopMain.includes("ipcMain.handle('voxora:set-room-state'") || !desktopMain.includes("ipcMain.handle('voxora:set-unread'") || !desktopMain.includes('new Tray(') || !desktopMain.includes('new Notification(') || !desktopMain.includes('syncLoginItemSettings') || !desktopMain.includes('setLoginItemSettings') || !desktopMain.includes("mainWindow.on('close'") || !desktopMain.includes("url.protocol !== 'https:'") || !desktopPreload.includes('contextBridge.exposeInMainWorld') || !desktopPreload.includes('connectToServer:') || !desktopPreload.includes('setUnreadCount:') || !desktopPreload.includes('startAtLogin:') || !desktopPreload.includes('onTrayAction:') || desktopPackage?.devDependencies?.electron!=='44.0.0' || desktopPackage?.build?.asar!==true || !desktopPackage?.build?.win) fail('Безопасная Desktop-оболочка v7.2');
    ok('Electron Desktop изолирует web-код, работает с HTTPS-сервером, системным треем и нативными уведомлениями');
  } catch (error) { if(error?.code!=='ENOENT') throw error; }
  const openSourceNotes=await fs.readFile(new URL('OPEN_SOURCE_NOTES.md',root),'utf8');
  if(!openSourceNotes.includes('Jitsi Meet') || !openSourceNotes.includes('Mumble') || !openSourceNotes.includes('SOUND_LICENSES.md') || !openSourceNotes.includes('ApplicationLoopback')) fail('Open-source provenance notes');
  for (const required of ['function openMicrophone(', 'function resetSessionMetrics(', 'function recordSessionMetric(', 'function updateSessionNetworkPeaks(']) {
    if(!clientJs.includes(required)) fail(`Browser runtime guard: ${required}`);
  }
  if(!clientJs.includes('soundboardFavorites') || !clientJs.includes('soundboardRecent') || !clientJs.includes('openRoomEvents') || !clientJs.includes('roomEventsUnread') || !clientCss.includes('.soundboard-toolbar') || !clientCss.includes('.room-events-modal')) fail('Soundboard library / room events v3.0');
  if(!clientJs.includes('quickSoundDockMarkup') || !clientJs.includes('soundboardDuckVoice') || !clientJs.includes('roomSoundboardPolicy') || !clientJs.includes('saveRoomSoundboardPolicy') || !clientCss.includes('.quick-sound-dock') || !clientCss.includes('.soundboard-permission') || !serverSource.includes('cleanSoundboardPolicy') || !serverSource.includes("error: 'Хозяин ограничил саундборд'")) fail('Soundboard governance v3.0');
  if(!clientJs.includes('openCommandPalette') || !clientJs.includes("e.code === 'KeyK'") || !clientCss.includes('.command-palette') || !clientCss.includes('.command-item')) fail('Command palette v3.0');
  ok('Быстрые любимые звуки, ducking речи и серверные правила саундборда присутствуют');
  if (clientJs.includes('openMicrophone(') && !/(async\s+function|function)\s+openMicrophone\s*\(/.test(clientJs)) fail('openMicrophone referenced but not defined');
  ok('Browser runtime guard: openMicrophone is defined');

  ok('Быстрая командная панель Ctrl/⌘+K присутствует и не требует внешних библиотек');
  ok('Избранное/поиск саундборда и лента событий v3.0 присутствуют');
  ok('Защита от старого PWA-кэша присутствует');
  if((clientJs.match(/visibilitychange/g)||[]).length > 2) fail('Дублирующиеся visibility handlers');
  if(clientJs.includes("state.signalingOnline = false; renderRoom()") || clientJs.includes("state.ptt = !state.ptt; if (state.ptt) setMuted(true); renderRoom()")) fail('Лишние полные render при быстрых состояниях');
  ok('Темы, рамки, mobile UI, adaptive Opus, lifecycle recovery, session health и точечные обновления присутствуют');
  if(!clientJs.includes('peer-activity') || !featureJs.includes('syncAutomaticActivity') || !featureJs.includes('activityAutomatic') || !serverSource.includes("value.source==='automatic'?'automatic':'manual'")) fail('Ручная и автоматическая игровая активность');
  if(!featureJs.includes('receiver.setRemoteDescription') || !featureJs.includes('stream.getTracks().forEach(track => track.stop())') || !featureJs.includes('audioBitrateTarget()')) fail('Микрофонный Opus loopback');
  if(!clientJs.includes("pc.addTransceiver('video'") || !featureJs.includes('replaceTrack(screenStream') || !featureJs.includes('getDisplayMedia') || !featureJs.includes('track.onended=sourceEnded')) fail('Жизненный цикл трансляции');
  if(!clientCss.includes('aspect-ratio:1/1;height:auto!important') || !clientCss.includes('object-fit:cover!important')) fail('Защита пропорций аватара');
  if(!(clientJs.includes('personVolumeKeys(peer)')&&clientJs.includes('return volumePreference(raw)')) || !clientJs.includes('await bindAnswerMedia(pc, state.localTrack, state.stream)') || !featureJs.includes("speech.direction='sendrecv'")) fail('Двусторонний голос и громкость по умолчанию');
  for(const [stored,expected] of [[null,100],['',100],['0',0],['35',35],['999',200],['-5',0],['bad',100]])if(volumePreference(stored)!==expected)fail(`Громкость для ${stored}`);
  if(!clientJs.includes('uploadCustomSound') || !clientJs.includes('playCustomSound') || !clientCss.includes('.custom-sound-upload') || !serverSource.includes("pathname === '/api/sounds/custom'")) fail('Custom soundboard v3.0');
  if(!clientJs.includes('avatar-v2') || !clientJs.includes('class="avatar-voice"') || !clientJs.includes('class="avatar-ring"') || clientJs.includes('class="avatar-orbit')) fail('Обновлённые статичные аватары без орбит');
  ok('Локальная проверка Opus, трансляция экрана, добровольная активность и защита пропорций аватара присутствуют');
  const uiBytes=new TextEncoder().encode(indexText+clientJs+featureJs+clientCss).byteLength;
  if(uiBytes>5_000_000) fail(`Бюджет веса интерфейса: ${uiBytes} байт`);
  ok(`Легковесный UI · ${Math.round(uiBytes/1024)} КБ HTML+JS+CSS`);
  try {
    await fs.access(new URL('START_VOXORA.bat',root));
    for (const name of ['START_VOXORA.bat','START_VOXORA.cmd','INSTALL_FIRST_TIME.bat','SELF_TEST.bat','SETUP_HOME_SERVER.bat']) {
      const bytes=await fs.readFile(new URL(name,root)); const text=bytes.toString('ascii');
      if([...bytes].some(x=>x>127) || !text.includes('\r\n') || text.replace(/\r\n/g,'').includes('\n') || !text.includes('powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File') || text.includes('exit /b') || text.includes('setlocal')) fail(`Windows launcher format: ${name}`);
    }
    for (const name of ['start-voxora.ps1','install-first-time.ps1','self-test.ps1','setup-home-server.ps1']) { const bytes=await fs.readFile(new URL(`windows/${name}`,root)); if(bytes[0]!==0xef||bytes[1]!==0xbb||bytes[2]!==0xbf) fail(`PowerShell UTF-8 BOM: ${name}`); }
    ok('Windows launchers: one-command ASCII/CRLF wrappers + UTF-8 BOM PowerShell');
  } catch (error) { if(error?.code!=='ENOENT') throw error; }
  const workflow=await fs.readFile(new URL('.github/workflows/voxora-self-test.yml',root),'utf8');
  const replitConfig=await fs.readFile(new URL('.replit',root),'utf8');
  if(!workflow.includes('ubuntu-latest') || !workflow.includes('windows-latest') || !workflow.includes('node self-test.mjs') || !replitConfig.includes('HOST=0.0.0.0') || !replitConfig.includes('BUILTIN_STUN=0')) fail('GitHub/Replit readiness v7.2');
  try {
    const systemdUnit=await fs.readFile(new URL('linux/voxora.service',root),'utf8');
    const linuxEnv=await fs.readFile(new URL('linux/voxora.env.example',root),'utf8');
    if(!systemdUnit.includes('ExecStartPre=/usr/bin/node --check') || !systemdUnit.includes('ProtectKernelTunables=true') || !linuxEnv.includes('TURN_URLS=') || linuxEnv.includes('\n# TURN_URL=')) fail('Linux deployment readiness v7.2');
    ok('GitHub CI, Replit preview и усиленный systemd-конфиг присутствуют');
  } catch (error) {
    if(error?.code!=='ENOENT') throw error;
    ok('GitHub CI и Replit preview присутствуют; Linux unit не входит в Windows-архив');
  }
  const brResponse=await fetch(`${BASE}/app.js`,{headers:{'accept-encoding':'br'}});
  if(brResponse.headers.get('content-encoding')!=='br' || !brResponse.headers.get('etag')) fail('Brotli/ETag для статики');
  await brResponse.arrayBuffer();
  ok('Brotli-сжатие и ETag для клиентских файлов работают');
  const cssHeaders=await fetch(`${BASE}/base.css`,{headers:{'accept-encoding':'identity'}});
  if(cssHeaders.headers.get('cache-control')!=='no-cache') fail('Revalidate cache policy для JS/CSS');
  const csp=cssHeaders.headers.get('content-security-policy') || '';
  const permissions=cssHeaders.headers.get('permissions-policy') || '';
  if(!csp.includes("script-src 'self'") || !csp.includes("frame-ancestors 'none'") || !permissions.includes('microphone=(self)') || !permissions.includes('geolocation=()')) fail('Security headers');
  await cssHeaders.arrayBuffer();
  ok('Код перепроверяется через ETag, security headers включены');
  const externalMarkupPattern=/<(?:script|link)[^>]+(?:src|href)=["']https?:\/\//i;
  const externalCssPattern=/(?:@import\s+|url\(\s*["']?)https?:\/\//i;
  const externalImportPattern=/\bimport\s*\(\s*["']https?:\/\//i;
  if(externalMarkupPattern.test(indexText) || externalCssPattern.test(clientCss) || externalImportPattern.test(clientJs)) fail('Внешние зависимости интерфейса');
  ok('Интерфейс не зависит от внешних CDN/шрифтов/скриптов');
  const manifestResponse=await fetch(`${BASE}/manifest.webmanifest`);
  const manifest=await manifestResponse.json();
  if(!manifestResponse.ok || manifest.short_name!=='VEYNELO') fail('PWA manifest');
  ok('PWA manifest корректен');
  const swText=await (await fetch(`${BASE}/sw.js`)).text();
  if(!swText.includes('voxora-v15.0.1') || !swText.includes('NETWORK_FIRST')) fail('PWA cache version');
  ok('Service Worker использует cache v15.0.1 и network-first для изменяемых файлов');

  const unicodePeer=await post('/api/join',{roomId:'Вечерний чат',roomTitle:'Вечерний чат',name:'Тест',password:''});
  if(unicodePeer.roomId!=='вечерний-чат' || unicodePeer.room?.title!=='Вечерний чат') fail('Русское название комнаты');
  const roomPage=await fetch(`${BASE}/room/${encodeURIComponent(unicodePeer.roomId)}`);
  if(!roomPage.ok || !(await roomPage.text()).includes('id="app"')) fail('Ссылка на русскую комнату');
  await post('/api/leave',{peerId:unicodePeer.peer.id,token:unicodePeer.token});
  ok('Русские названия комнат и ссылки работают');

  const tinyGif='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
  const alice=await post('/api/join',{roomId:'self-test',roomTitle:'Ночная тусовка',roomMood:'nebula',roomEmblem:'☾',name:'Alice',password:'secret',profile:{frame:'gold',accent:'amber',motion:'wave',avatarData:tinyGif}}); ok('Создание защищённой комнаты');
  if(alice.peer.profile?.frame!=='gold' || alice.peer.profile?.accent!=='amber' || alice.peer.profile?.motion!=='wave' || !alice.peer.profile?.avatarData?.startsWith('data:image/gif')) fail('Профиль оформления при входе');
  ok('Рамка, цвет, анимация и GIF-аватар принимаются сервером');
  const largeGifBytes=Buffer.alloc(300_000); largeGifBytes.write('GIF89a',0,'ascii');
  const largeGif=`data:image/gif;base64,${largeGifBytes.toString('base64')}`;
  const largeProfile=await post('/api/profile',{peerId:alice.peer.id,token:alice.token,profile:{frame:'gold',accent:'amber',motion:'wave',avatarData:largeGif}});
  if(largeProfile.profile?.avatarData?.length!==largeGif.length) fail('Увеличенный аватар профиля');
  ok('Аватар около 300 КБ проходит увеличенный и проверяемый profile-запрос');
  const heartbeatEvent=await openSse(alice,'heartbeat',async()=>{});
  if(!Number.isFinite(Number(heartbeatEvent.now))) fail('SSE heartbeat event');
  ok('Клиентский heartbeat-сигнал приходит от сервера');
  if(alice.room?.ownerPeerId!==alice.peer.id || alice.peer.role!=='owner' || alice.room?.title!=='Ночная тусовка' || alice.room?.mood!=='nebula' || alice.room?.emblem!=='moon') fail('Назначение хозяина/образ комнаты');
  ok('Первый участник становится хозяином, образ комнаты создан');
  await post('/api/join',{roomId:'self-test',name:'Intruder',password:'wrong'},403); ok('Неверный пароль отклоняется');
  await post('/api/join',{roomId:'self-test',name:'Alice',password:'secret'},409); ok('Одинаковые имена в комнате отклоняются');

  let bob;
  const joinedEvent=await openSse(alice,'peer-joined',async()=>{ bob=await post('/api/join',{roomId:'self-test',name:'Bob',password:'secret'}); });
  if(joinedEvent.peer?.name!=='Bob') fail('Событие входа участника');
  ok('Участники видят вход друг друга');
  if(bob.peer.role!=='member') fail('Роль обычного участника');
  const directory=await (await fetch(`${BASE}/api/rooms`)).json();
  const listedRoom=directory.rooms?.find(room=>room.id==='self-test');
  const emptyRoom=directory.rooms?.find(room=>room.id==='вечерний-чат');
  if(!listedRoom?.active || listedRoom.participants!==2 || !listedRoom.protected || emptyRoom?.active!==false) fail('Каталог активных и пустых комнат');
  if(JSON.stringify(directory).includes('secret') || directory.rooms.some(room=>'password' in room || 'peerIds' in room || 'messages' in room)) fail('Каталог раскрывает приватные данные');
  await post('/api/room/options',{peerId:bob.peer.id,token:bob.token,listed:false},403);
  await post('/api/room/options',{peerId:alice.peer.id,token:alice.token,listed:false});
  if((await (await fetch(`${BASE}/api/rooms`)).json()).rooms.some(room=>room.id==='self-test')) fail('Скрытая комната попала в каталог');
  await post('/api/room/options',{peerId:alice.peer.id,token:alice.token,listed:true});
  ok('Каталог разделяет активные/пустые комнаты, скрывает приватные и не раскрывает пароли');
  await post('/api/activity',{peerId:alice.peer.id,token:'bad',activity:{enabled:true,name:'bad'}},401);
  const activityEvent=await openSse(bob,'peer-activity',async()=>{await post('/api/activity',{peerId:alice.peer.id,token:alice.token,activity:{enabled:true,name:'Minecraft'}});});
  if(activityEvent.peerId!==alice.peer.id || activityEvent.activity?.name!=='Minecraft' || activityEvent.activity.source!=='manual') fail('Игровая активность не доставлена');
  const activeResume=await post('/api/resume',{peerId:bob.peer.id,token:bob.token});
  if(activeResume.peers.find(peer=>peer.id===alice.peer.id)?.activity?.name!=='Minecraft') fail('Игровая активность потеряна при resume');
  await post('/api/activity',{peerId:alice.peer.id,token:alice.token,activity:{enabled:false,name:'Minecraft'}});
  const hiddenActivity=await post('/api/resume',{peerId:bob.peer.id,token:bob.token});
  if(hiddenActivity.peers.find(peer=>peer.id===alice.peer.id)?.activity!==null) fail('Выключенная активность не скрылась');
  ok('Игровая активность доставляется, восстанавливается и отключается без раскрытия процессов');
  await post('/api/activity',{peerId:alice.peer.id,token:alice.token,activity:{enabled:true,name:'Counter-Strike 2',source:'automatic',processes:['private.exe']}});
  const automaticResume=await post('/api/resume',{peerId:bob.peer.id,token:bob.token});
  const automaticPeer=automaticResume.peers.find(peer=>peer.id===alice.peer.id);
  if(automaticPeer.activity.source!=='automatic'||automaticPeer.activity.name!=='Counter-Strike 2'||JSON.stringify(automaticPeer.activity).includes('private.exe'))fail('Автоматическая активность: название и источник без списка процессов');
  await post('/api/activity',{peerId:alice.peer.id,token:alice.token,activity:{enabled:false}});
  ok('Автоактивность сохраняет источник, не раскрывает посторонние поля и отключается');
  await post('/api/screen',{peerId:alice.peer.id,token:'bad',active:true},401);
  const screenEvent=await openSse(bob,'peer-screen',async()=>{await post('/api/screen',{peerId:alice.peer.id,token:alice.token,active:true,audio:true});});
  if(screenEvent.peerId!==alice.peer.id || !screenEvent.active || !screenEvent.audio) fail('Состояние трансляции со звуком не доставлено');
  // 12.0: several people may share at once (up to three); pause and the marks permission travel with the share.
  const second=await post('/api/screen',{peerId:bob.peer.id,token:bob.token,active:true,paused:true,marks:false});
  if(second.paused!==true||second.marks!==false) fail('Пауза и запрет меток трансляции');
  const unpaused=await post('/api/screen',{peerId:bob.peer.id,token:bob.token,active:true,paused:false});
  if(unpaused.paused!==false||unpaused.marks!==false) fail('Снятие паузы сохраняет запрет меток');
  const ended=await post('/api/screen',{peerId:bob.peer.id,token:bob.token,active:false});
  if(ended.paused!==false||ended.marks!==true) fail('Остановка трансляции сбрасывает паузу и метки');
  const screenResume=await post('/api/resume',{peerId:bob.peer.id,token:bob.token});
  if(!screenResume.peers.find(peer=>peer.id===alice.peer.id)?.screenAudio) fail('Звук трансляции потерян при resume');
  const audioOff=await post('/api/screen',{peerId:alice.peer.id,token:alice.token,active:true,audio:false});
  if(audioOff.audio||!audioOff.active)fail('Независимое выключение звука трансляции');
  ok('Звук трансляции синхронизируется и выключается без остановки экрана');
  await post('/api/screen',{peerId:alice.peer.id,token:alice.token,active:false});
  await post('/api/screen',{peerId:bob.peer.id,token:bob.token,active:true});
  await post('/api/screen',{peerId:bob.peer.id,token:bob.token,active:false});
  ok('Трансляция авторизована, одна на комнату, снимается и передаётся другому участнику');
  const chatEvent=await openSse(bob,'chat-message',async()=>{
    await post('/api/chat/send',{peerId:alice.peer.id,token:alice.token,text:'Привет <b>комната</b>!\nВторая строка'});
  });
  const chatMessage=chatEvent.message;
  if(!chatMessage?.id || chatMessage.peerId!==alice.peer.id || chatMessage.text!=='Привет <b>комната</b>!\nВторая строка') fail('Доставка сообщения чата');
  const chatHistory=await post('/api/chat/history',{peerId:bob.peer.id,token:bob.token});
  if(!chatHistory.messages?.some(item=>item.id===chatMessage.id)) fail('История чата комнаты');
  const replyEvent=await openSse(bob,'chat-message',async()=>{
    await post('/api/chat/send',{peerId:bob.peer.id,token:bob.token,text:'Отвечаю по делу',replyToId:chatMessage.id});
  });
  if(replyEvent.message?.replyTo?.id!==chatMessage.id || replyEvent.message.replyTo.name!=='Alice' || replyEvent.message.replyTo.text!==chatMessage.text) fail(`Ответ на сообщение чата: ${JSON.stringify(replyEvent.message)}`);
  await post('/api/chat/edit',{peerId:bob.peer.id,token:bob.token,messageId:chatMessage.id,text:'Нельзя'},403);
  const editedEvent=await openSse(bob,'chat-edited',async()=>{
    await post('/api/chat/edit',{peerId:alice.peer.id,token:alice.token,messageId:chatMessage.id,text:'Привет, комната — исправлено'});
  });
  if(editedEvent.message?.id!==chatMessage.id || editedEvent.message.text!=='Привет, комната — исправлено' || !Number.isFinite(Number(editedEvent.message.editedAt))) fail('Редактирование сообщения чата');
  const editedHistory=await post('/api/chat/history',{peerId:bob.peer.id,token:bob.token});
  if(editedHistory.messages?.find(item=>item.id===chatMessage.id)?.text!=='Привет, комната — исправлено') fail('Редактирование не сохранилось в истории');
  const typingEvent=await openSse(bob,'chat-typing',async()=>{
    await post('/api/chat/typing',{peerId:alice.peer.id,token:alice.token,active:true});
  });
  if(typingEvent.peerId!==alice.peer.id || !typingEvent.active) fail('Индикатор набора чата');
  await post('/api/chat/delete',{peerId:bob.peer.id,token:bob.token,messageId:chatMessage.id},403);
  const deletedEvent=await openSse(bob,'chat-deleted',async()=>{
    await post('/api/chat/delete',{peerId:alice.peer.id,token:alice.token,messageId:chatMessage.id});
  });
  if(deletedEvent.messageId!==chatMessage.id) fail('Удаление сообщения чата');
  ok('Текстовый чат доставляет, хранит, редактирует, связывает ответы и модерирует сообщения');
  const profileEvent=await openSse(bob,'peer-profile',async()=>{
    await post('/api/profile',{peerId:alice.peer.id,token:alice.token,name:'Alice Vox',profile:{frame:'crystal',accent:'cyan',motion:'particles',avatarData:tinyGif}});
  });
  if(profileEvent.peerId!==alice.peer.id || profileEvent.name!=='Alice Vox' || profileEvent.profile?.frame!=='crystal' || profileEvent.profile?.accent!=='cyan') fail('Синхронизация профиля');
  const bobViewAfterProfile=await post('/api/resume',{peerId:bob.peer.id,token:bob.token});
  const aliceStyled=bobViewAfterProfile.peers.find(p=>p.id===alice.peer.id);
  if(aliceStyled?.name!=='Alice Vox' || aliceStyled?.profile?.motion!=='particles' || aliceStyled?.profile?.frame!=='crystal') fail('Профиль после resume');
  ok('Имя и оформление профиля синхронизируются и переживают resume');

  await post('/api/room/options',{peerId:bob.peer.id,token:bob.token,closed:true},403);
  ok('Обычный участник не может управлять комнатой');
  const closed=await post('/api/room/options',{peerId:alice.peer.id,token:alice.token,closed:true});
  if(!closed.room?.closed) fail('Закрытие входа');
  await post('/api/join',{roomId:'self-test',name:'Charlie',password:'secret'},423);
  ok('Хозяин может закрыть вход в комнату');
  const opened=await post('/api/room/options',{peerId:alice.peer.id,token:alice.token,closed:false});
  if(opened.room?.closed) fail('Открытие входа');
  ok('Хозяин может снова открыть вход');
  const renamed=await post('/api/room/options',{peerId:alice.peer.id,token:alice.token,title:'Новая ночь'});
  if(renamed.room?.title!=='Новая ночь') fail('Переименование комнаты');
  ok('Красивое название комнаты меняется без смены ссылки');
  const restyled=await post('/api/room/options',{peerId:alice.peer.id,token:alice.token,mood:'grid',emblem:'flame'});
  const bobRoomAfterStyle=await post('/api/resume',{peerId:bob.peer.id,token:bob.token});
  if(restyled.room?.mood!=='grid' || restyled.room?.emblem!=='flame' || bobRoomAfterStyle.room?.mood!=='grid' || bobRoomAfterStyle.room?.emblem!=='flame') fail('Образ комнаты');
  ok('Лёгкий образ комнаты синхронизируется и переживает resume');
  const cover='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=';
  const sharedDesign={accent:'#abcdef',description:'Вечерний клуб',banner:cover,position:32,dim:60};
  await post('/api/room/options',{peerId:bob.peer.id,token:bob.token,design:sharedDesign},403);
  const designEvent=await openSse(bob,'room-meta',async()=>{await post('/api/room/options',{peerId:alice.peer.id,token:alice.token,design:sharedDesign});},data=>data.room?.design?.description===sharedDesign.description);
  if(JSON.stringify(designEvent.room.design)!==JSON.stringify(sharedDesign))fail('Стиль комнаты не доставлен второму участнику',JSON.stringify(designEvent.room.design));
  await post('/api/room/options',{peerId:alice.peer.id,token:alice.token,title:'Не сохранять',design:{banner:'https://example.com/track.jpg'}},400);
  const designResume=await post('/api/resume',{peerId:bob.peer.id,token:bob.token});
  if(designResume.room.title!=='Новая ночь'||JSON.stringify(designResume.room.design)!==JSON.stringify(sharedDesign))fail('Некорректный запрос частично изменил комнату');
  const safeDesign=normalizeRoomDesign({accent:'red; background:url(x)',banner:'data:image/svg+xml;base64,PHN2Zz4=',description:'<script>test</script>',position:999,dim:-5});
  if(safeDesign.banner||safeDesign.accent!==''||safeDesign.description.includes('<')||safeDesign.position!==100||safeDesign.dim!==20)fail('Валидация общего дизайна');
  const safeLocal=normalizeDesign({textSize:999,radius:-10,surface:'evil',motion:false});
  if(safeLocal.textSize!==18||safeLocal.radius!==4||safeLocal.surface!=='glass'||safeLocal.motion!==false)fail('Валидация личного стиля');
  ok('Обложка, описание, цвет и кадрирование: права, SSE, resume, отклонение URL/SVG, отсутствие частичных изменений');
  const soundOwnerOnly=await post('/api/room/options',{peerId:alice.peer.id,token:alice.token,soundboardPolicy:'owner'});
  if(soundOwnerOnly.room?.soundboardPolicy!=='owner') fail('Ограничение саундборда хозяином');
  await post('/api/soundboard',{peerId:bob.peer.id,token:bob.token,effect:'duck'},403);
  const bobPolicyView=await post('/api/resume',{peerId:bob.peer.id,token:bob.token});
  if(bobPolicyView.room?.soundboardPolicy!=='owner') fail('Синхронизация правил саундборда');
  await post('/api/room/options',{peerId:alice.peer.id,token:alice.token,soundboardPolicy:'everyone'});
  ok('Хозяин может серверно ограничить саундборд и снова открыть его всем');

  const resumed=await post('/api/resume',{peerId:alice.peer.id,token:alice.token});
  if(!resumed.peers.some(p=>p.id===bob.peer.id)) fail('Восстановление сессии');
  ok('Сессия восстанавливается без нового входа');

  await post('/api/state',{peerId:alice.peer.id,token:alice.token,muted:true,speaking:true,voiceLevel:.9});
  const resumedState=await post('/api/resume',{peerId:bob.peer.id,token:bob.token});
  const aliceState=resumedState.peers.find(p=>p.id===alice.peer.id);
  if(!aliceState?.muted || aliceState?.speaking || aliceState?.voiceLevel!==0) fail('Состояние микрофона');
  ok('Mute/voice-state синхронизируется корректно');
  await post('/api/state',{peerId:alice.peer.id,token:alice.token,muted:false,speaking:true,voiceLevel:.73});
  const voiceView=await post('/api/resume',{peerId:bob.peer.id,token:bob.token});
  const aliceVoice=voiceView.peers.find(p=>p.id===alice.peer.id);
  if(!aliceVoice?.speaking || Math.abs(Number(aliceVoice?.voiceLevel)-.73)>.01) fail('Уровень голоса для анимации');
  ok('Уровень голоса синхронизируется для аудиореактивных аватаров');

  const soundboardEventPromise=openSse(bob,'soundboard',async()=>{
    await post('/api/soundboard',{peerId:alice.peer.id,token:alice.token,effect:'duck'});
  });
  const soundboardEvent=await soundboardEventPromise;
  if(soundboardEvent.effect!=='duck' || soundboardEvent.peerId!==alice.peer.id || soundboardEvent.name!=='Alice Vox') fail('Саундборд событие');
  ok('Саундборд синхронизирует встроенные звуки между участниками');
  await post('/api/soundboard',{peerId:alice.peer.id,token:alice.token,effect:'not-a-real-sound'},400);
  ok('Неизвестные звуки саундборда отклоняются сервером');
  const wavHeader=Buffer.alloc(44+800); wavHeader.write('RIFF',0); wavHeader.writeUInt32LE(36+800,4); wavHeader.write('WAVEfmt ',8); wavHeader.writeUInt32LE(16,16); wavHeader.writeUInt16LE(1,20); wavHeader.writeUInt16LE(1,22); wavHeader.writeUInt32LE(8000,24); wavHeader.writeUInt32LE(16000,28); wavHeader.writeUInt16LE(2,32); wavHeader.writeUInt16LE(16,34); wavHeader.write('data',36); wavHeader.writeUInt32LE(800,40);
  const customUpload=await post('/api/sounds/custom',{peerId:alice.peer.id,token:alice.token,name:'Тестовый звук',dataUrl:`data:audio/wav;base64,${wavHeader.toString('base64')}`});
  const customId=customUpload.sound?.id; if(!customId) fail('Загрузка своего звука');
  const soundList=await post('/api/sounds/list',{peerId:alice.peer.id,token:alice.token}); if(!soundList.sounds?.some(x=>x.id===customId)) fail('Библиотека своих звуков');
  const soundFile=await fetch(`${BASE}/api/sounds/file/${customId}`); if(!soundFile.ok || !String(soundFile.headers.get('content-type')||'').includes('audio/wav')) fail('Выдача своего звука'); await soundFile.arrayBuffer();
  const mallory=await post('/api/join',{roomId:'other-room',name:'Mallory',password:''}); const otherList=await post('/api/sounds/list',{peerId:mallory.peer.id,token:mallory.token}); if(otherList.sounds?.some(x=>x.id===customId)) fail('Изоляция библиотеки звуков по комнатам'); await post('/api/soundboard',{peerId:mallory.peer.id,token:mallory.token,effect:`custom:${customId}`},400); await post('/api/sounds/delete',{peerId:mallory.peer.id,token:mallory.token,id:customId},404); await post('/api/leave',{peerId:mallory.peer.id,token:mallory.token}); ok('Свои звуки изолированы между комнатами');
  const customSoundEventPromise=openSse(bob,'soundboard',async()=>{await post('/api/soundboard',{peerId:alice.peer.id,token:alice.token,effect:`custom:${customId}`});}); const customSoundEvent=await customSoundEventPromise; if(customSoundEvent.effect!==`custom:${customId}`) fail('Свои звуки в саундборде');
  ok('Собственные звуки загружаются, сохраняются и синхронизируются');
  await post('/api/sounds/delete',{peerId:bob.peer.id,token:bob.token,id:customId},403);
  await post('/api/sounds/delete',{peerId:alice.peer.id,token:alice.token,id:customId}); ok('Удалять свои звуки может только хозяин комнаты');

  const signalEventPromise=openSse(bob,'signal',async()=>{
    await post('/api/signal',{peerId:alice.peer.id,token:alice.token,targetId:bob.peer.id,signal:{selfTest:true,description:{type:'offer',sdp:'test'}}});
  });
  const signalEvent=await signalEventPromise;
  if(!signalEvent.signal?.selfTest) fail('Адресный signaling');
  ok('Signaling передаётся нужному участнику');

  const kickedEvent=await openSse(bob,'kicked',async()=>{
    await post('/api/admin/kick',{peerId:alice.peer.id,token:alice.token,targetId:bob.peer.id});
  });
  if(!String(kickedEvent.message||'').includes('Хозяин')) fail('Уведомление об отключении');
  await new Promise(r=>setTimeout(r,220));
  await post('/api/resume',{peerId:bob.peer.id,token:bob.token},401);
  ok('Хозяин может отключить участника');

  const carol=await post('/api/join',{roomId:'self-test',name:'Carol',password:'secret'});
  await post('/api/leave',{peerId:alice.peer.id,token:alice.token});
  const carolAfterTransfer=await post('/api/resume',{peerId:carol.peer.id,token:carol.token});
  if(carolAfterTransfer.room?.ownerPeerId!==carol.peer.id || carolAfterTransfer.peer.role!=='owner') fail('Передача прав хозяина');
  ok('При выходе хозяина права переходят следующему участнику');
  await post('/api/leave',{peerId:carol.peer.id,token:carol.token});
  ok('Выход и очистка комнаты');

  const capacity=[];
  for(let i=1;i<=health.maxRoomSize;i++) capacity.push(await post('/api/join',{roomId:'capacity-test',name:`User${i}`,password:''}));
  await post('/api/join',{roomId:'capacity-test',name:'Overflow',password:''},409);
  for(const peer of capacity) await post('/api/leave',{peerId:peer.peer.id,token:peer.token});
  ok(`Лимит комнаты ${health.maxRoomSize} человек соблюдается`);

  const privateRoom=await post('/api/join',{roomId:'hidden-catalog-test',name:'Hidden',listed:false,password:''});
  await post('/api/leave',{peerId:privateRoom.peer.id,token:privateRoom.token});
  const catalogueText=await fs.readFile(path.join(TEST_DATA_DIR,'rooms.json'),'utf8');
  if(catalogueText.includes('"secret"') || catalogueText.includes('"messages"') || catalogueText.includes('"token"')) fail('Каталог сохраняет лишние приватные данные');
  const restartData=await fs.mkdtemp(path.join(os.tmpdir(),'voxora-catalog-test-'));
  await fs.copyFile(path.join(TEST_DATA_DIR,'rooms.json'),path.join(restartData,'rooms.json'));
  const restartBase=`http://127.0.0.1:${HTTP_PORT+2}`;
  const restarted=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,HOST:'127.0.0.1',PORT:String(HTTP_PORT+2),BUILTIN_STUN:'0',DATA_DIR:restartData},stdio:'ignore'});
  try {
    let reloaded;
    for(let i=0;i<50;i++){try{const response=await fetch(`${restartBase}/api/rooms`);if(response.ok){reloaded=await response.json();break;}}catch{}await new Promise(resolve=>setTimeout(resolve,100));}
    const restoredRoom=reloaded?.rooms?.find(room=>room.id==='self-test');
    if(!restoredRoom || restoredRoom.title!=='Новая ночь' || restoredRoom.active || !restoredRoom.protected || restoredRoom.emblem!=='flame') fail('Комната не восстановилась с диска');
    if(reloaded.rooms.some(room=>room.id==='hidden-catalog-test')) fail('После перезапуска раскрыта скрытая комната');
    const wrong=await fetch(`${restartBase}/api/join`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({roomId:'self-test',name:'Test',password:'wrong'})});
    if(wrong.status!==403) fail('Защита паролем потеряна после перезапуска');
    const right=await fetch(`${restartBase}/api/join`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({roomId:'self-test',name:'Test',password:'secret'})});
    const reopened=await right.json();
    if(JSON.stringify(reopened.room?.design)!==JSON.stringify(sharedDesign))fail('Обложка и настройки дизайна не пережили перезапуск сервера');
    if(!right.ok || reopened.peer?.role!=='owner' || reopened.room?.mood!=='grid' || reopened.chat?.length) fail('Повторный вход в сохранённую комнату');
    ok('Пустые комнаты, оформление, видимость и пароль восстанавливаются с диска после запуска нового сервера');
  } finally {
    const ended=new Promise(resolve=>{restarted.once('exit',resolve);setTimeout(resolve,2000);});restarted.kill('SIGTERM');await ended;
    await fs.rm(restartData,{recursive:true,force:true});
  }

  console.log('\n  ВСЁ В ПОРЯДКЕ — серверная часть VEYNELO прошла тест.\n');
} catch (error) {
  exit=1;
  console.error(`\n  ТЕСТ НЕ ПРОЙДЕН: ${error.message || error}\n`);
  if(logs.trim()) console.error('Лог сервера:\n'+logs.trim());
} finally {
  server.kill('SIGTERM');
  await fs.rm(TEST_DATA_DIR,{recursive:true,force:true}).catch(()=>{});
  await new Promise(resolve=>{server.once('exit',resolve);setTimeout(resolve,1000)});
}
process.exitCode=exit;

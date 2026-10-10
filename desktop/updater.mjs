// Self-hosted updates: the VEYNELO server this app is connected to publishes /updates/latest.json
// ({version, file, size, sha512}) and the installer next to it. We check on start and every few hours,
// download in the background, verify size + SHA-512, then offer a restart; if ignored, the installer
// runs silently when the app quits. Only HTTPS from the connected server (never the local core).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';

const FILE_RE = /^Voxora-Setup-(\d+)\.(\d+)\.(\d+)-x64\.exe$/;
const SHA_RE = /^[A-Za-z0-9+/]{86}==$/;
const MAX_SIZE = 600 * 1024 * 1024;

export function newerVersion(candidate, current) {
  const a = String(candidate).split('.').map(Number), b = String(current).split('.').map(Number);
  if (a.length !== 3 || a.some(n => !Number.isInteger(n) || n < 0)) return false;
  for (let i = 0; i < 3; i++) { if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0); }
  return false;
}

// Accepts only a well-formed manifest whose file name matches its version.
export function parseManifest(raw) {
  const m = typeof raw === 'string' ? JSON.parse(raw) : raw;
  const version = String(m?.version || ''), file = String(m?.file || ''), sha512 = String(m?.sha512 || ''), size = Number(m?.size);
  const match = file.match(FILE_RE);
  if (!match || match.slice(1).join('.') !== version) throw new Error('Некорректный файл обновления');
  if (!SHA_RE.test(sha512) || !Number.isInteger(size) || size < 1024 * 1024 || size > MAX_SIZE) throw new Error('Некорректное описание обновления');
  return {version, file, sha512, size, notes: String(m?.notes || '').slice(0, 600)};
}

export function createUpdater({app, fetchImpl, getOrigin, isLocal, onState, currentVersion, dir, allowHttp = false, platform = process.platform}) {
  let state = {status: 'idle', version: '', progress: 0, error: '', notes: ''};
  let busy = false, timer = 0, readyFile = '', installing = false;
  const set = patch => { state = {...state, ...patch}; onState?.(state); };
  const originOk = origin => { try { const u = new URL(origin); return u.protocol === 'https:' || (allowHttp && u.protocol === 'http:'); } catch { return false; } };

  async function check() {
    if (busy || platform !== 'win32' || state.status === 'ready') return state;
    const origin = getOrigin();
    if (!origin || isLocal(origin) || !originOk(origin)) return state;
    busy = true;
    try {
      const res = await fetchImpl(new URL('/updates/latest.json', origin).href, {cache: 'no-store'});
      if (res.status === 404) return state;
      if (!res.ok) throw new Error(`Сервер ответил ${res.status}`);
      const manifest = parseManifest(await res.text());
      if (!newerVersion(manifest.version, currentVersion)) { set({status: 'idle', version: '', error: ''}); return state; }
      await download(origin, manifest);
    } catch (error) {
      set({status: 'error', error: String(error?.message || error).slice(0, 200)});
    } finally { busy = false; }
    return state;
  }

  // The version the server offers when it is newer than this app; null when there is none or the server cannot be
  // asked in time (then nothing holds the person at the door).
  async function peek(timeoutMs = 6000) {
    if (platform !== 'win32') return null;
    const origin = getOrigin(); if (!origin || isLocal(origin) || !originOk(origin)) return null;
    const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl(new URL('/updates/latest.json', origin).href, {cache: 'no-store', signal: controller.signal});
      if (!res.ok) return null;
      const manifest = parseManifest(await res.text());
      return newerVersion(manifest.version, currentVersion) ? manifest : null;
    } catch { return null; } finally { clearTimeout(timeout); }
  }

  async function download(origin, manifest) {
    fs.mkdirSync(dir, {recursive: true});
    const target = path.join(dir, manifest.file), part = target + '.part';
    // A finished, verified file from an earlier run is reused.
    if (fs.existsSync(target) && await hashFile(target) === manifest.sha512) { readyFile = target; set({status: 'ready', version: manifest.version, progress: 1, error: '', notes: manifest.notes}); return; }
    set({status: 'downloading', version: manifest.version, progress: 0, error: '', notes: manifest.notes});
    const res = await fetchImpl(new URL(`/updates/${manifest.file}`, origin).href, {cache: 'no-store'});
    if (!res.ok || !res.body) throw new Error(`Не удалось скачать обновление (${res.status})`);
    const hash = crypto.createHash('sha512'), out = fs.createWriteStream(part);
    let got = 0, lastReport = 0;
    try {
      for await (const chunk of res.body) {
        got += chunk.length; if (got > manifest.size) throw new Error('Файл обновления больше заявленного');
        hash.update(chunk);
        if (!out.write(chunk)) await new Promise(r => out.once('drain', r));
        const now = Date.now(); if (now - lastReport > 400) { lastReport = now; set({progress: got / manifest.size}); }
      }
      await new Promise((resolve, reject) => out.end(err => err ? reject(err) : resolve()));
    } catch (error) { out.destroy(); fs.rmSync(part, {force: true}); throw error; }
    if (got !== manifest.size || hash.digest('base64') !== manifest.sha512) { fs.rmSync(part, {force: true}); throw new Error('Обновление повреждено: контрольная сумма не совпала'); }
    fs.renameSync(part, target);
    // Keep only the newest installer.
    for (const f of fs.readdirSync(dir)) if (f !== manifest.file && /^Voxora-Setup-.*\.exe(\.part)?$/.test(f)) fs.rmSync(path.join(dir, f), {force: true});
    readyFile = target; set({status: 'ready', progress: 1});
  }

  function hashFile(file) {
    return new Promise((resolve, reject) => { const h = crypto.createHash('sha512'); fs.createReadStream(file).on('data', d => h.update(d)).on('error', reject).on('end', () => resolve(h.digest('base64'))); });
  }

  // restart=true: install now and start VEYNELO again; false: silent install after the app has quit.
  function install(restart) {
    if (installing || !readyFile || !fs.existsSync(readyFile)) return false;
    installing = true;
    const args = ['/S', ...(restart ? ['--force-run'] : [])];
    // 13.0: an installer that cannot be started (blocked, damaged on disk) is a "no", not a crash
    try { const child = spawn(readyFile, args, {detached: true, stdio: 'ignore', windowsHide: true}); child.on('error', () => { installing = false; }); child.unref(); }
    catch { installing = false; return false; }
    return true;
  }

  function start({firstDelay = 20000, every = 4 * 60 * 60 * 1000} = {}) {
    clearTimeout(timer);
    const loop = async () => { await check(); timer = setTimeout(loop, every); };
    timer = setTimeout(loop, firstDelay);
  }
  function stop() { clearTimeout(timer); }

  return {check, peek, install, start, stop, state: () => state, ready: () => state.status === 'ready' && Boolean(readyFile)};
}

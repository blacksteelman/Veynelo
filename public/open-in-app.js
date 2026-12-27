import {migrateEndpoint,serverAddress} from './next/address.js';
// 13.0 part В1: a person who opens an invitation in a browser on a computer is offered the app.
//  • «Открыть в приложении» hands the same server and room to the installed app (voxora://join?server=…&room=…);
//  • «Скачать приложение» gives the installer this server holds for auto-update — it already knows this server;
//  • staying in the browser needs nothing: the page under the bar is the room.
// Not shown inside the app itself, on phones, or after it was closed once.
const KEY = 'voxora-open-in-app';
const invalid = 'Вставь ссылку VEYNELO или адрес комнаты без пробелов.';
const expired = 'Приглашение недействительно или уже использовано. Попроси новую ссылку.';
const tokenPattern = /^[a-f0-9]{24}$/;
const roomPattern = /^[\p{L}\p{N}_-]{1,48}$/u;

// Parse, never navigate. Short links are resolved only on the current server.
export function readRoomAddress(value, origin) {
  const input=value.trim();
  // Only the verified official destination accepts historical invitations.
  const trusted=(migrateEndpoint(origin)||origin)==='https://veynelo.ru';
  const raw=trusted?serverAddress(input):input;
  if(trusted)origin='https://veynelo.ru';
  if (!raw || raw.length > 2048 || /[\s\\#\x00-\x1f]/.test(raw)) throw Error(invalid);
  const direct = roomPattern.test(raw);
  if (!direct && !/^(?:https?:\/\/|(?:voxora|veynelo):\/\/join\?|\/(?:room|i)\/)/i.test(raw)) throw Error(invalid);
  if (/\/(?:\.|%2e){1,2}\//i.test(raw)) throw Error(invalid);
  let url;
  try { url = new URL(direct ? '/room/' + raw : raw, origin); } catch { throw Error(invalid); }
  const native = ['veynelo:', 'voxora:'].includes(url.protocol);
  const params = url.searchParams;
  if (url.username || url.password || (native && (url.host !== 'join' || url.pathname))) throw Error(invalid);
  const allowed = native ? ['room','server','invite'] : ['invite'];
  for (const key of params.keys()) {
    if (!allowed.includes(key) || params.getAll(key).length !== 1) throw Error(invalid);
  }
  if ((native ? params.get('server') : url.origin) !== origin) {
    throw Error('Это приглашение с другого сервера. Сначала открой его через меню «Сервер».');
  }
  const short = url.pathname.match(/^\/i\/([a-f0-9]{24})$/);
  if (short && !url.search) return {room:'', invite:short[1]};
  let room;
  try { room = native ? params.get('room') : decodeURIComponent(url.pathname.match(/^\/room\/([^/]+)\/?$/)?.[1] || ''); }
  catch { throw Error(invalid); }
  if (!room || !roomPattern.test(room) || !/[\p{L}\p{N}]/u.test(room)) throw Error(invalid);
  const invite = params.get('invite');
  if (invite !== null && !tokenPattern.test(invite)) throw Error(expired);
  return {room, invite:invite || ''};
}

export async function resolveRoomInvitation(target, origin, signal, fetchImpl = fetch) {
  if (!target.invite) return target;
  let result;
  try {
    const response = await fetchImpl('/i/' + target.invite, {
      method:'HEAD', cache:'no-store', mode:'same-origin', referrerPolicy:'no-referrer',
      signal:AbortSignal.any([signal, AbortSignal.timeout(6000)])
    });
    if (!response.ok) throw Error();
    result = response.url;
  } catch {
    throw Error('Сервер не ответил. Проверь соединение и повтори проверку.');
  }
  if (new URL(result).searchParams.get('invite') === 'expired') throw Error(expired);
  const resolved = readRoomAddress(result, origin);
  if (!resolved.room || resolved.invite !== target.invite || (target.room && resolved.room !== target.room)) throw Error(expired);
  return resolved;
}

// The field reports a destination, and never requests capture or submits a join.
export function bindRoomAddress({field, status, button, retry, rooms, onChange, onReady}) {
  let pending;
  async function check() {
    pending?.abort();
    const request = pending = new AbortController();
    button.disabled = true;
    retry.hidden = true;
    field.removeAttribute('aria-invalid');
    onChange(field.value);
    status.textContent = '';
    if (!field.value.trim()) return;
    try {
      let dest = readRoomAddress(field.value, location.origin);
      if (dest.invite) {
        status.textContent = 'Проверяем приглашение…';
        dest = await resolveRoomInvitation(dest, location.origin, request.signal);
      }
      if (!field.isConnected || request.signal.aborted) return;
      const found = rooms().find(item => item.id === dest.room);
      if (found?.closed) throw Error('Вход в эту комнату закрыт.');
      if (found && found.participants >= found.maxParticipants) throw Error('В комнате нет свободных мест.');
      onReady(dest);
      status.textContent = 'Комната «' + (found?.title || dest.room) + '»' +
        (dest.invite ? ' · Приглашение действует' : found?.protected ? ' · Нужен пароль' : '');
      button.disabled = false;
    } catch (error) {
      if (!field.isConnected || request.signal.aborted) return;
      field.setAttribute('aria-invalid','true');
      status.textContent = error.message;
      retry.hidden = !error.message.startsWith('Сервер');
    }
  }
  field.addEventListener('input',check);
  retry.addEventListener('click',check);
  check();
}
// Pure, unit-tested.
export function appLinks({origin = '', room = '', invite = '', latest = null} = {}) {
  origin=migrateEndpoint(origin)||origin;
  if (!/^https:\/\/[^\s/]+$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return null;
  const invitation = room && /^[a-f0-9]{24}$/.test(invite) ? '&invite=' + invite : '';
  const open = `veynelo://join?server=${encodeURIComponent(origin)}${room ? '&room=' + encodeURIComponent(room) : ''}${invitation}`;
  const version = typeof latest?.version === 'string' ? latest.version : '';
  const file = /^\d+\.\d+\.\d+$/.test(version) && (latest.file === `Veynelo-Setup-${version}-x64.exe` || latest.file === `Voxora-Setup-${version}-x64.exe`) ? latest.file : '';
  return {open, download: file ? `${origin}/updates/${file}` : '', version: file ? version : ''};
}
export function shouldOffer({desktopApp = false, platform = '', coarse = false, dismissed = false} = {}) {
  return !desktopApp && !coarse && !dismissed && /win/i.test(platform);
}
export async function verifiedInstaller(origin, fetchImpl = fetch) {
  if(migrateEndpoint(origin))return null;
  const options = {cache:'no-store', redirect:'error', signal:AbortSignal.timeout(5000)};
  const response = await fetchImpl('/updates/latest.json', options);
  if (!response.ok) return null;
  const manifest = await response.json();
  const links = appLinks({origin, latest:manifest});
  if (!links?.download || !Number.isSafeInteger(manifest.size) || manifest.size < 1
      || typeof manifest.sha512 !== 'string' || !/^[A-Za-z0-9+/]{86}==$/.test(manifest.sha512)) return null;
  const file = await fetchImpl(links.download, {...options, method:'HEAD'});
  if (!file.ok || Number(file.headers.get('Content-Length')) !== manifest.size) return null;
  return {links, manifest};
}

export async function installOpenInApp({doc = document, win = window, storage = localStorage, fetchImpl = (...a) => fetch(...a), mount = bar => doc.body.append(bar)} = {}) {
  let dismissed = false; try { dismissed = storage.getItem(KEY) === '0'; } catch {}
  if (!shouldOffer({desktopApp: Boolean(win.voxoraDesktop?.desktop), platform: win.navigator.userAgentData?.platform || win.navigator.platform || '', coarse: Boolean(win.matchMedia?.('(pointer: coarse)').matches), dismissed})) return null;
  let room = ''; try { room = decodeURIComponent(win.location.pathname.match(/^\/room\/([^/?#]+)/)?.[1] || ''); } catch {}
  const invite = new URLSearchParams(win.location.search).get('invite') || '';
  const links = appLinks({origin: win.location.origin, room, invite}); if (!links) return null;
  const bar = doc.createElement('aside'); bar.className = 'open-in-app'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'Приложение VEYNELO');
  bar.innerHTML = `<p><b>VEYNELO для Windows</b><span>${room ? 'Эту комнату можно открыть в нём — или остаться в браузере.' : 'Трей, уведомления и игровой оверлей'}</span></p>
    <a class="open-in-app-open" href="${links.open.replace(/"/g, '&quot;')}">Открыть в приложении</a>
    <a class="open-in-app-help" href="/download">Загрузки</a>
    <button type="button" aria-label="Скрыть и больше не показывать"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button>`;
  bar.querySelector('button').onclick = () => { try { storage.setItem(KEY, '0'); } catch {} bar.hidden = true; bar.remove(); };
  mount(bar);
  void verifiedInstaller(win.location.origin, fetchImpl).then(info => {
    if (!info || bar.hidden) return;
    const installer = doc.createElement('a');
    installer.className = 'open-in-app-get';
    installer.href = info.links.download;
    installer.download = '';
    installer.textContent = `Установить ${info.links.version}`;
    bar.querySelector('.open-in-app-open').after(installer);
  }).catch(() => {});
  return bar;
}

import {browserTrack, musicService} from './music.js';

const params = new URLSearchParams(location.hash.slice(1));
const peerId = params.get('peerId') || '';
const key = params.get('key') || '';
history.replaceState(null,'',location.pathname);
const status = document.querySelector('#status');
const stop = document.querySelector('#stop');
let stopped = false;
let pending = false;
let timer;

async function send(track, keepalive = false) {
  const result = await fetch('/api/music/sample', {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({peerId,key,track}), keepalive
  });
  return result.status;
}

async function update() {
  if (stopped || pending) return;
  pending = true;
  try {
    const track = await browserTrack();
    if (stopped) return;
    const result = await send(track);
    if (result === 401) end('Связь завершена. Открой страницу заново из VEYNELO.',false);
    else if (result !== 200) status.textContent = 'Связь с сервером прервалась. Повторим проверку.';
    else status.textContent = track ? `${musicService[track.service] || ''} · ${track.title}` : 'Ждём трек и установленное расширение.';
  } catch { status.textContent = 'Связь с сервером прервалась. Повторим проверку.'; }
  finally { pending = false; }
}

function end(message, notify = true) {
  if (stopped) return;
  stopped = true;
  clearInterval(timer);
  stop.disabled = true;
  status.textContent = message;
  if (notify) send(null,true).catch(() => {});
}
stop.onclick = () => end('Показ остановлен.');
window.addEventListener('pagehide', () => end('Показ остановлен.'));
if (/^[0-9a-f-]{36}$/.test(peerId) && /^[0-9a-f]{64}$/.test(key)) {
  timer = setInterval(update,5000);
  update();
} else {
  end('Открой музыкальный статус из настроек VEYNELO во время звонка.',false);
}

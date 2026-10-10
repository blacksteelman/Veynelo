// «Смотреть вместе»: one shared player per room. The server keeps {url, playing, position, updatedAt};
// every client derives the current time from it, so late joiners land on the same moment.
// YouTube plays in the privacy-enhanced embed (controlled with postMessage, no extra scripts);
// a direct .mp4/.webm/.m3u8-free link plays in a <video>.
export function youtubeId(url) {
  try {
    const u = new URL(url);
    if (/(^|\.)youtu\.be$/.test(u.hostname)) return u.pathname.slice(1, 12);
    if (/(^|\.)youtube(-nocookie)?\.com$/.test(u.hostname)) return u.searchParams.get('v') || (u.pathname.match(/\/(embed|shorts|live)\/([\w-]{11})/) || [])[2] || '';
  } catch {}
  return '';
}
export const nowPosition = w => !w ? 0 : w.position + (w.playing ? (Date.now() - w.updatedAt) / 1000 : 0);

export function createWatchTogether({api, auth, notify = () => {}, esc}) {
  let box = null, watch = null, video = null, frame = null, ytReady = false, ignoreUntil = 0, ytTime = 0, ytPlaying = false;
  const send = patch => api('/api/room/watch', {...auth(), ...patch}).catch(e => notify(e.message || 'Не получилось', 'warn'));
  const yt = (func, args = []) => frame?.contentWindow?.postMessage(JSON.stringify({event: 'command', func, args}), '*');
  function onYtMessage(e) {
    if (!frame || e.source !== frame.contentWindow) return;
    let data; try { data = JSON.parse(e.data); } catch { return; }
    if (data.event === 'onReady' || data.event === 'initialDelivery') { ytReady = true; apply(); }
    if (data.event === 'onError') showFallback(data.info);
    const info = data.info || {};
    if (typeof info.currentTime === 'number') ytTime = info.currentTime;
    if (typeof info.playerState === 'number') {
      const playing = info.playerState === 1, paused = info.playerState === 2;
      // A local play/pause (not one we caused) becomes the room's state.
      if (Date.now() > ignoreUntil && watch && (playing || paused) && playing !== watch.playing) send({playing, position: ytTime});
      ytPlaying = playing;
    }
  }
  function mount() {
    box = document.createElement('section'); box.className = 'watch-together'; box.setAttribute('aria-label', 'Смотреть вместе');
    box.innerHTML = `<header><span>📺 Смотрим вместе</span><small data-watch-by></small><button type="button" data-watch-min aria-label="Свернуть">–</button><button type="button" data-watch-stop aria-label="Закончить просмотр для всех"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button></header><div class="watch-stage"></div>`;
    const host = document.querySelector('.room-content');
    const anchor = host?.querySelector('.room-design-banner') || host?.querySelector('.v6-stage-heading') || null;
    // the new room shows the player in its stage (the old room under it is hidden)
    const shell15 = document.querySelector('.r15-shell');
    if (shell15) { box.slot = 'watch'; shell15.append(box); } else if (anchor) anchor.after(box); else (host || document.body).prepend(box);
    box.querySelector('[data-watch-stop]').onclick = () => send({stop: true});
    box.querySelector('[data-watch-min]').onclick = () => box.classList.toggle('is-min');
    addEventListener('message', onYtMessage);
  }
  function build() {
    const stage = box.querySelector('.watch-stage'); stage.replaceChildren(); video = frame = null; ytReady = false;
    const id = youtubeId(watch.url);
    if (id) {
      frame = document.createElement('iframe');
      frame.src = `https://www.youtube-nocookie.com/embed/${id}?enablejsapi=1&playsinline=1&rel=0&origin=${encodeURIComponent(location.origin)}`;
      frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; frame.title = 'Видео';
      // The app page sends no referrer; YouTube refuses embeds without one (error 153), so this frame sends the origin.
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      frame.addEventListener('load', () => frame.contentWindow?.postMessage(JSON.stringify({event: 'listening', id: 'voxora'}), '*'));
      stage.append(frame);
    } else {
      video = document.createElement('video'); video.src = watch.url; video.controls = true; video.playsInline = true; video.preload = 'auto';
      const local = type => () => { if (Date.now() < ignoreUntil || !watch) return; send(type === 'seek' ? {position: video.currentTime} : {playing: !video.paused, position: video.currentTime}); };
      video.addEventListener('play', local('play')); video.addEventListener('pause', local('pause')); video.addEventListener('seeked', local('seek'));
      video.addEventListener('error', () => notify('Видео не открылось: нужна прямая ссылка на .mp4 или .webm, либо YouTube', 'warn'));
      stage.append(video);
    }
  }
  // YouTube refused to play here (embedding off, age limit, region, 150/153…): a clear card with a way out.
  function showFallback(code) {
    const stage = box?.querySelector('.watch-stage'); if (!stage || !watch) return;
    const id = youtubeId(watch.url);
    stage.innerHTML = `<div class="watch-fallback"><b>YouTube не даёт показать это видео внутри приложения</b><small>Так бывает, если автор запретил встраивание или у видео ограничения. Код: ${Number(code) || '—'}</small>
      <div><a href="https://www.youtube.com/watch?v=${id}" target="_blank" rel="noopener">Открыть на YouTube</a><button type="button" data-watch-other>Другое видео</button></div></div>`;
    stage.querySelector('[data-watch-other]').onclick = () => start();
    frame = null;
  }
  function apply() {
    if (!watch) return;
    const target = nowPosition(watch); ignoreUntil = Date.now() + 900;
    if (video) {
      if (Math.abs(video.currentTime - target) > 1.5) video.currentTime = target;
      if (watch.playing && video.paused) video.play().catch(() => {}); else if (!watch.playing && !video.paused) video.pause();
    } else if (frame && ytReady) {
      if (Math.abs(ytTime - target) > 2) yt('seekTo', [target, true]);
      yt(watch.playing ? 'playVideo' : 'pauseVideo');
    }
  }
  function sync(next) {
    const prevUrl = watch?.url; watch = next;
    if (!watch) { close(); return; }
    if (!box) mount();
    box.querySelector('[data-watch-by]').textContent = watch.by ? `включил(а): ${watch.by}` : '';
    if (watch.url !== prevUrl) build();
    apply();
  }
  function close() { removeEventListener('message', onYtMessage); box?.remove(); box = video = frame = null; watch = null; }
  function start() {
    document.querySelector('.watch-start')?.remove();
    const form = document.createElement('form'); form.className = 'watch-start modal-bg';
    form.innerHTML = `<section class="modal watch-start-card"><h3>Смотреть вместе</h3><p>Вставь ссылку на YouTube или прямую ссылку на видеофайл (.mp4, .webm). Видео запустится у всех в комнате одновременно; пауза и перемотка — общие.</p>
      <input name="url" type="url" required placeholder="https://youtu.be/…" autocomplete="off"><div><button type="button" data-cancel>Отмена</button><button type="submit">Смотреть</button></div></section>`;
    document.body.append(form);
    const close = () => form.remove();
    form.querySelector('[data-cancel]').onclick = close;
    form.addEventListener('mousedown', e => { if (e.target === form) close(); });
    form.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
    form.addEventListener('submit', e => { e.preventDefault(); const url = new FormData(form).get('url'); close(); send({url, playing: true, position: 0}); });
    form.querySelector('input').focus();
  }
  // Keep drifting players close to the room's clock.
  setInterval(() => { if (watch?.playing && box) { if (frame) yt('getCurrentTime'); apply(); } }, 5000);
  void esc;
  // Start a link straight away (e.g. «Смотреть вместе» on a YouTube link in chat).
  const play = url => send({url, playing: true, position: 0});
  return {sync, start, play, close, active: () => Boolean(watch)};
}

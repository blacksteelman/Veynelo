// 14.0 Л1: one bar for the state of the connection — one place, the same words, and what to do.
// It replaces the separate notices «Интернет пропал» and «Переподключаемся к серверу…».
export function linkState({online = true, signaling = true, phase = 'lobby', healthOk = true, paused = false} = {}) {
  if (!online) return {kind: 'offline', text: 'Нет интернета', advice: phase === 'room' ? 'Разговор вернётся сам, когда интернет появится.' : 'Проверь сеть — приложение подключится само.'};
  if (phase === 'joining') return {kind: 'ok', text: '', advice: ''};
  if (phase === 'room' && !signaling && paused) return {kind:'paused', text:'Сервер не отвечает', advice:'Связь с участниками может сохраниться.'};
  if (phase === 'room' && !signaling) return {kind: 'reconnecting', text: 'Переподключаюсь к серверу', advice: 'Голос может работать, пока чат недоступен.'};
  if (phase !== 'room' && !healthOk) return {kind: 'server', text: 'Сервер недоступен', advice: 'Пробую снова сам. Если это надолго — напиши хозяину сервера.'};
  return {kind: 'ok', text: '', advice: ''};
}
// The bar appears only when trouble lasts (no flicker on a blink of the network) and says «Связь восстановлена» for a moment afterwards.
export function installLinkBar({read, retry, doc = document, showAfterMs = 1500, okForMs = 2500, tickMs = 1000} = {}) {
  let bar = null, badSince = 0, shown = '', okUntil = 0;
  const paint = (kind, text, advice) => {
    if (!kind) { bar?.remove(); bar = null; shown = ''; return; }
    if (!bar) { bar = doc.createElement('div'); bar.className = 'link-bar'; bar.setAttribute('role', 'status'); bar.setAttribute('aria-live', 'polite'); bar.innerHTML = '<i aria-hidden="true"></i><b></b><span></span>'; }
    // Keep the status inside the reserved grid row, including after a room redraw.
    const anchor = doc.getElementById?.('connectionBannerSlot');
    const host = anchor || doc.body;
    if (bar.parentNode !== host) {
      bar.classList.toggle('in-call', Boolean(anchor));
      host.append(bar);
    }
    if (shown === kind + text) return; shown = kind + text; bar.dataset.kind = kind; bar.querySelector('b').textContent = text; bar.querySelector('span').textContent = advice;
    bar.querySelector('button')?.remove();
    if (kind === 'paused' && retry) {
      const button = doc.createElement('button');
      button.type = 'button';
      button.className = 'secondary-button';
      button.textContent = 'Повторить';
      button.addEventListener('click', () => { retry(); tick(); });
      bar.append(button);
    }
  };
  const tick = () => {
    const now = Date.now(), s = linkState(read());
    if (s.kind !== 'ok') { okUntil = 0; if (!badSince) badSince = now; if (now - badSince >= showAfterMs) paint(s.kind, s.text, s.advice); return; }
    if (badSince && bar) okUntil = now + okForMs;
    badSince = 0;
    if (okUntil > now) paint('ok', 'Связь восстановлена', ''); else paint('');
  };
  const timer = setInterval(tick, tickMs); tick();
  return {tick, stop: () => { clearInterval(timer); paint(''); }};
}

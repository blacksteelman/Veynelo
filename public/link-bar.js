// 14.0 Л1: one bar for the state of the connection — one place, the same words, and what to do.
// It replaces the separate notices «Интернет пропал» and «Переподключаемся к серверу…».
export function linkState({online = true, signaling = true, phase = 'lobby', healthOk = true} = {}) {
  if (!online) return {kind: 'offline', text: 'Нет интернета', advice: phase === 'room' ? 'Разговор вернётся сам, когда интернет появится.' : 'Проверь сеть — приложение подключится само.'};
  if (phase === 'joining') return {kind: 'ok', text: '', advice: ''};
  if (phase === 'room' && !signaling) return {kind: 'reconnecting', text: 'Переподключаюсь к серверу', advice: 'Голос между вами продолжает идти. Чат и новые участники появятся, когда связь вернётся.'};
  if (phase !== 'room' && !healthOk) return {kind: 'server', text: 'Сервер недоступен', advice: 'Пробую снова сам. Если это надолго — напиши хозяину сервера.'};
  return {kind: 'ok', text: '', advice: ''};
}
// The bar appears only when trouble lasts (no flicker on a blink of the network) and says «Связь восстановлена» for a moment afterwards.
export function installLinkBar({read, doc = document, showAfterMs = 1500, okForMs = 2500, tickMs = 1000} = {}) {
  let bar = null, badSince = 0, shown = '', okUntil = 0;
  const paint = (kind, text, advice) => {
    if (!kind) { bar?.remove(); bar = null; shown = ''; return; }
    if (!bar) { bar = doc.createElement('div'); bar.className = 'link-bar'; bar.setAttribute('role', 'status'); bar.setAttribute('aria-live', 'polite'); bar.innerHTML = '<i aria-hidden="true"></i><b></b><span></span>'; doc.body.append(bar); }
    if (shown === kind + text) return; shown = kind + text; bar.dataset.kind = kind; bar.querySelector('b').textContent = text; bar.querySelector('span').textContent = advice;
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

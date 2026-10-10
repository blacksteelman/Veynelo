// Casino roulette in chat: «Во что играем?» without arguing. The sender draws the result once and
// sends an ordinary chat message in a fixed shape, so every client shows the SAME winner:
//   🎰 Рулетка: <title>
//   • option … (2–12 lines)
//   Выпало: <n>
// Fresh messages spin a slot-machine reel that lands on the winner; history shows the result.
// Chat commands (sent as regular messages): /рулетка a, b, c · /кубик · /монетка
const HEAD = '🎰 Рулетка: ', RESULT = 'Выпало: ';
const randomInt = n => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };

export function rouletteText(title, options) {
  const opts = options.map(o => String(o || '').replace(/\s+/g, ' ').trim().slice(0, 60)).filter(Boolean).slice(0, 12);
  if (opts.length < 2) return '';
  const t = String(title || '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'что выпадет?';
  return [HEAD + t, ...opts.map(o => '• ' + o), RESULT + (randomInt(opts.length) + 1)].join('\n');
}
export function parseRoulette(text) {
  const lines = String(text || '').split('\n');
  if (!lines[0]?.startsWith(HEAD)) return null;
  const last = lines.at(-1) || '';
  if (!last.startsWith(RESULT)) return null;
  const options = lines.slice(1, -1).map(l => l.startsWith('• ') ? l.slice(2).trim() : null);
  const winner = Number(last.slice(RESULT.length)) - 1;
  if (options.length < 2 || options.length > 12 || options.some(o => !o) || !(winner >= 0 && winner < options.length)) return null;
  return {title: lines[0].slice(HEAD.length).trim(), options, winner};
}

// Chat commands → message text (or null when the text is not a command).
export function chatCommand(text) {
  const m = /^\/(\S+)\s*([\s\S]*)$/.exec(String(text || '').trim()); if (!m) return null;
  const cmd = m[1].toLocaleLowerCase('ru'), rest = m[2].trim();
  if (['кубик', 'dice', 'roll'].includes(cmd)) { const sides = Math.max(2, Math.min(100, Number(rest) || 6)); return `🎲 Кубик d${sides}: выпало ${randomInt(sides) + 1}`; }
  if (['монетка', 'coin', 'flip'].includes(cmd)) return `🪙 Монетка: ${randomInt(2) ? 'Орёл' : 'Решка'}`;
  if (['рулетка', 'выбери', 'roulette', 'pick'].includes(cmd)) {
    const opts = rest.split(/[,;\n|]/).map(s => s.trim()).filter(Boolean);
    return opts.length >= 2 ? rouletteText('что выпадет?', opts) : '';
  }
  return null;
}

export function rouletteMarkup(message, r, esc, fresh) {
  const chips = r.options.map((o, i) => `<li class="${i === r.winner ? 'is-win' : ''}">${esc(o)}</li>`).join('');
  return `<div class="chat-roulette ${fresh ? 'is-spinning' : 'is-done'}" data-roulette="${esc(message.id)}">
    <div class="roulette-marquee"><i class="roulette-bulbs" aria-hidden="true"></i><span>🎰</span><b>${esc(r.title)}</b><span>🎰</span></div>
    <div class="roulette-window" aria-hidden="true"><ul class="roulette-reel"></ul><i class="roulette-glass"></i><span class="roulette-pay is-l"></span><span class="roulette-pay is-r"></span></div>
    <div class="roulette-result" role="status"><small>ДЖЕКПОТ · ВЫПАЛО</small><b>${esc(r.options[r.winner])}</b></div>
    <ol class="roulette-list">${chips}</ol>
    <div class="roulette-coins" aria-hidden="true"></div></div>`;
}

// Spin: a long strip of options scrolls and decelerates onto the winner (same winner everywhere).
export function spinRoulette(el, r, {onDone = () => {}, tick = () => {}} = {}) {
  const reel = el.querySelector('.roulette-reel'); if (!reel) return;
  const rounds = 6, items = [];
  for (let k = 0; k < rounds; k++) for (const o of r.options) items.push(o);
  items.push(...r.options.slice(0, r.winner + 1), ...r.options.slice(r.winner + 1), ...r.options);
  const target = rounds * r.options.length + r.winner;
  reel.innerHTML = items.map((o, i) => `<li class="${i === target ? 'is-win' : ''}">${o.replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]))}</li>`).join('');
  const rowH = reel.firstElementChild?.offsetHeight || 40, win = el.querySelector('.roulette-window');
  const offset = target * rowH - (win.clientHeight / 2 - rowH / 2);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off';
  const duration = calm ? 0 : 3600 + Math.random() * 600;
  if (!duration) { reel.style.transform = `translateY(${-offset}px)`; finish(); return; }
  const anim = reel.animate([{transform: 'translateY(0)'}, {transform: `translateY(${-offset}px)`}], {duration, easing: 'cubic-bezier(.12,.72,.14,1)', fill: 'forwards'});
  // Clicks slow down with the reel.
  let last = -1; const start = performance.now();
  const clicker = () => { const t = (performance.now() - start) / duration; if (t >= 1) return; const row = Math.floor((1 - Math.pow(1 - t, 3)) * target); if (row !== last) { last = row; tick(); } requestAnimationFrame(clicker); };
  requestAnimationFrame(clicker);
  anim.finished.then(finish).catch(finish);
  function finish() {
    el.classList.remove('is-spinning'); el.classList.add('is-done', 'is-landed'); onDone();
    // A short shower of coins inside the machine.
    const box = el.querySelector('.roulette-coins'); if (!box || calm) return;
    for (let i = 0; i < 16; i++) { const coin = document.createElement('i'); coin.textContent = i % 3 ? '🪙' : '✨';
      coin.style.cssText = `left:${4 + Math.random() * 92}%;animation-delay:${Math.random() * 380}ms;font-size:${14 + Math.random() * 12}px;--rot:${(Math.random() - .5) * 540}deg`; box.append(coin); }
    setTimeout(() => box.replaceChildren(), 2200);
  }
}

// Form: title + one option per line; the last list is remembered.
export function openRouletteComposer(anchor, onSend) {
  document.querySelector('.chat-roulette-composer')?.remove();
  let last = ''; try { last = localStorage.getItem('voxora-roulette-last') || ''; } catch {}
  const box = document.createElement('form'); box.className = 'chat-poll-composer chat-roulette-composer'; box.setAttribute('aria-label', 'Рулетка');
  box.innerHTML = `<b>🎰 Рулетка</b><input name="t" maxlength="80" placeholder="Что выбираем? (например: игра на вечер)">
    <textarea name="o" rows="5" maxlength="800" placeholder="Варианты — каждый с новой строки&#10;CS2&#10;Dota 2&#10;Minecraft" required>${last.replace(/[&<>]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;'}[c]))}</textarea>
    <div><button type="button" data-poll-cancel>Отмена</button><button type="submit">Крутить!</button></div>`;
  document.body.append(box);
  const rr = anchor.getBoundingClientRect();
  box.style.left = `${Math.max(8, Math.min(innerWidth - box.offsetWidth - 8, rr.right - box.offsetWidth))}px`;
  box.style.top = `${Math.max(8, rr.top - box.offsetHeight - 10)}px`;
  const close = () => { box.remove(); document.removeEventListener('pointerdown', outside, true); };
  const outside = e => { if (!box.contains(e.target) && !anchor.contains(e.target)) close(); };
  document.addEventListener('pointerdown', outside, true);
  box.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); close(); anchor.focus(); } });
  box.querySelector('[data-poll-cancel]').onclick = close;
  box.addEventListener('submit', e => {
    e.preventDefault(); const f = new FormData(box), raw = String(f.get('o') || '');
    const text = rouletteText(f.get('t'), raw.split('\n'));
    if (!text) { box.querySelector('textarea').setCustomValidity('Нужно минимум два варианта'); box.reportValidity(); return; }
    try { localStorage.setItem('voxora-roulette-last', raw); } catch {}
    close(); onSend(text);
  });
  box.querySelector('textarea').addEventListener('input', e => e.target.setCustomValidity(''));
  box.querySelector('input').focus();
}

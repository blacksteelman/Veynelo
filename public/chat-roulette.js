import {actionForm} from './next/action-message.js';
import {modeFor,move} from './next/move.js';
import {icon} from './next/icons.js';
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
  if (options.length < 2 || options.length > 12 || options.some(o => !o) || !Number.isInteger(winner) || !(winner >= 0 && winner < options.length)) return null;
  return {title: lines[0].slice(HEAD.length).trim(), options, winner};
}

// Chat commands → message text (or null when the text is not a command).
export function chatCommand(text) {
  const m = /^\/(\S+)\s*([\s\S]*)$/.exec(String(text || '').trim()); if (!m) return null;
  const cmd = m[1].toLocaleLowerCase('ru'), rest = m[2].trim();
  if (['кубик', 'dice', 'roll'].includes(cmd)) { const sides = Math.max(2, Math.min(100, Math.trunc(Number(rest)) || 6)); return `🎲 Кубик d${sides}: выпало ${randomInt(sides) + 1}`; }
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
    <div class="roulette-marquee"><i class="roulette-bulbs" aria-hidden="true"></i>${icon('shuffle')}<b>${esc(r.title)}</b></div>
    <div class="roulette-window" aria-hidden="true"><ul class="roulette-reel"></ul><i class="roulette-glass"></i><span class="roulette-pay is-l"></span><span class="roulette-pay is-r"></span></div>
    <div class="roulette-result" role="status"><small>Выпало</small><b>${esc(r.options[r.winner])}</b></div>
    <ol class="roulette-list">${chips}</ol>
    <div class="roulette-coins" aria-hidden="true"></div></div>`;
}

// Spin: a long strip of options scrolls and decelerates onto the winner (same winner everywhere).
export function spinRoulette(el, r, {onDone = () => {}, tick = () => {}} = {}) {
  const reel = el.querySelector('.roulette-reel'); if (!reel) return;
  const mode=modeFor();
  const duration=mode==='full'?2650:mode==='balanced'?1650:0;
  if(!duration){finish();return;}
  const rounds = mode==='full'?5:3, items = [];
  for (let k = 0; k < rounds; k++) for (const o of r.options) items.push(o);
  items.push(...r.options.slice(0, r.winner + 1), ...r.options.slice(r.winner + 1), ...r.options);
  const target = rounds * r.options.length + r.winner;
  reel.innerHTML = items.map((o, i) => `<li class="${i === target ? 'is-win' : ''}">${o.replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]))}</li>`).join('');
  const rowH = reel.firstElementChild?.offsetHeight || 40, win = el.querySelector('.roulette-window');
  const offset = target * rowH - (win.clientHeight / 2 - rowH / 2);
  const anim=move(reel,'draw',[{transform:'translateY(0)'},{transform:`translateY(${-offset}px)`}],
    {duration,mode,curve:'cubic-bezier(.12,.72,.14,1)',done:finish});
  if(!anim)return;
  let last=-1,stamp=0;
  function step(now) {
    if(anim.playState==='finished'||anim.playState==='idle')return;
    if(document.hidden||!el.isConnected)return anim.cancel();
    const row=Math.floor((anim.effect.getComputedTiming().progress||0)*target);
    if(row!==last&&now-stamp>=55){last=row;tick();stamp=now;}
    requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
  function finish() {
    if(!el.isConnected)return;
    el.classList.remove('is-spinning');
    el.classList.add('is-done','is-landed');
    reel.replaceChildren();
    if(document.hidden)return;
    onDone();
    // A short shower of coins inside the machine.
    const box = el.querySelector('.roulette-coins'); if (!box || mode!=='full' || modeFor()!=='full') return;
    for (let i = 0; i < 16; i++) { const coin = document.createElement('i'); coin.textContent = i % 3 ? '🪙' : '✨';
      coin.style.cssText = `left:${4 + Math.random() * 92}%;animation-delay:${Math.random() * 380}ms;font-size:${14 + Math.random() * 12}px;--rot:${(Math.random() - .5) * 540}deg`; box.append(coin); }
    setTimeout(() => box.replaceChildren(), 2200);
  }
}

// Form: title + one option per line; the last list is remembered.
export function openRouletteComposer(anchor,onSend) {
  const box=actionForm(anchor,{
    title:'Рулетка',button:'Крутить',
    body:`<label><span>Что выбираем?</span><input name="t" maxlength="80" placeholder="Игра на вечер"></label>
      <label><span>Варианты с новой строки</span><textarea name="o" rows="5" maxlength="800" required></textarea></label>
      <small>От 2 до 12 вариантов. Все участники увидят один результат.</small>`,
    read:form=>{
      const raw=String(form.get('o')||'');
      const lines=raw.split('\n').map(line=>line.trim()).filter(Boolean);
      if(lines.length>12)throw Error('Оставь не больше 12 вариантов.');
      if(lines.some(line=>line.length>60))throw Error('В одном варианте может быть до 60 символов.');
      const text=rouletteText(form.get('t'),lines);
      if(text)try{localStorage.setItem('voxora-roulette-last',raw);}catch{}
      return text;
    },onSend
  });
  if(!box)return;
  box.classList.add('chat-roulette-composer');
  try{box.querySelector('textarea').value=localStorage.getItem('voxora-roulette-last')||'';}catch{}
}

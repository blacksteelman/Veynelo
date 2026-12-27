// Polls in chat. A poll is an ordinary chat message in a fixed shape:
//   📊 Question
//   1️⃣ Option · 2️⃣ Option … (one per line, 2–4 options)
// Votes are reactions with the matching keycap emoji, so the server needs nothing new and
// older clients still see a readable message with keycap reactions.
export const POLL_KEYS = Object.freeze(['1️⃣', '2️⃣', '3️⃣', '4️⃣']);
const HEAD = '📊 ';

export function pollText(question, options) {
  const q = String(question || '').replace(/\s+/g, ' ').trim().slice(0, 140);
  const opts = options.map(o => String(o || '').replace(/\s+/g, ' ').trim().slice(0, 80)).filter(Boolean).slice(0, 4);
  if (!q || opts.length < 2) return '';
  return [HEAD + q, ...opts.map((o, i) => `${POLL_KEYS[i]} ${o}`)].join('\n');
}

export function parsePoll(text) {
  const lines = String(text || '').split('\n');
  if (!lines[0]?.startsWith(HEAD) || lines.length < 3 || lines.length > 5) return null;
  const options = [];
  for (let i = 1; i < lines.length; i++) {
    const key = POLL_KEYS[i - 1];
    if (!lines[i].startsWith(key + ' ')) return null;
    options.push({key, label: lines[i].slice(key.length + 1).trim()});
  }
  const question = lines[0].slice(HEAD.length).trim();
  return question && options.every(o => o.label) ? {question, options} : null;
}

// Poll body: one row per option with a live bar; your choice is marked.
export function pollMarkup(message, poll, selfId, esc) {
  const counts = new Map((message.reactions || []).map(r => [r.emoji, r.peers]));
  const total = poll.options.reduce((sum, o) => sum + (counts.get(o.key)?.length || 0), 0);
  const rows = poll.options.map(o => {
    const peers = counts.get(o.key) || [], n = peers.length, pct = total ? Math.round(n / total * 100) : 0;
    const mine = peers.some(p => p.id === selfId), who = peers.map(p => p.id === selfId ? 'ты' : p.name).join(', ');
    return `<button type="button" class="chat-poll-option ${mine ? 'is-mine' : ''}" data-chat-react="${esc(message.id)}" data-emoji="${o.key}" aria-pressed="${mine}" title="${esc(who || 'Пока никто')}" style="--poll:${pct}%"><span>${esc(o.label)}</span><b>${n ? pct + '%' : ''}</b></button>`;
  }).join('');
  return `<div class="chat-poll"><b class="chat-poll-q">📊 ${esc(poll.question)}</b>${rows}<button type="button" class="chat-poll-spin" data-poll-spin="${esc(message.id)}">🎰 Не можем решить — крутить рулетку</button><small>${total ? `${total} ${total % 10 === 1 && total % 100 !== 11 ? 'голос' : total % 10 >= 2 && total % 10 <= 4 && (total % 100 < 12 || total % 100 > 14) ? 'голоса' : 'голосов'}` : 'Голосов пока нет'} · можно выбрать несколько</small></div>`;
}

// Small floating form next to the composer.
export function openPollComposer(anchor, onSend) {
  document.querySelector('.chat-poll-composer')?.remove();
  const box = document.createElement('form'); box.className = 'chat-poll-composer'; box.setAttribute('aria-label', 'Новый опрос');
  box.innerHTML = `<b>Новый опрос</b><input name="q" maxlength="140" placeholder="Вопрос, например: во что играем?" required>
    ${[1, 2, 3, 4].map(i => `<input name="o${i}" maxlength="80" placeholder="Вариант ${i}${i > 2 ? ' (необязательно)' : ''}" ${i <= 2 ? 'required' : ''}>`).join('')}
    <div><button type="button" data-poll-cancel>Отмена</button><button type="submit">Отправить опрос</button></div>`;
  document.body.append(box);
  const r = anchor.getBoundingClientRect();
  box.style.left = `${Math.max(8, Math.min(innerWidth - box.offsetWidth - 8, r.right - box.offsetWidth))}px`;
  box.style.top = `${Math.max(8, r.top - box.offsetHeight - 10)}px`;
  const close = () => { box.remove(); document.removeEventListener('pointerdown', outside, true); };
  const outside = e => { if (!box.contains(e.target) && !anchor.contains(e.target)) close(); };
  document.addEventListener('pointerdown', outside, true);
  box.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); close(); anchor.focus(); } });
  box.querySelector('[data-poll-cancel]').onclick = close;
  box.addEventListener('submit', e => {
    e.preventDefault(); const f = new FormData(box);
    const text = pollText(f.get('q'), [1, 2, 3, 4].map(i => f.get('o' + i)));
    if (!text) return; close(); onSend(text);
  });
  box.querySelector('input').focus();
}

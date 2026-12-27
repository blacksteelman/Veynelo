// Chat extras: reactions on messages and @mentions.
// Reactions are stored with the message on the server (so people who join later see them);
// the set is fixed and validated on both sides. Mentions are plain text ("@Имя") that the
// client recognises against the people currently in the room — nothing extra is stored.
import {mentionText} from './chat-links.js';
import {emojiArt} from './next/emoji.js';
import {isEmoji} from './emoji-picker.js';
// Quick row; any other emoji comes from the full picker ("＋").
export const CHAT_REACTIONS = Object.freeze(['👍','❤️','😂','🔥','👀','🎉']);

export function normalizeReactions(value) {
  if (!Array.isArray(value)) return [];
  return value.filter(item => item && isEmoji(item.emoji)).slice(0, 20).map(item => ({
    emoji: item.emoji,
    peers: (Array.isArray(item.peers) ? item.peers : []).slice(0, 40).map(peer => ({id: String(peer?.id || ''), name: String(peer?.name || 'Участник').slice(0, 28)})).filter(peer => peer.id)
  })).filter(item => item.peers.length);
}

export function reactionsMarkup(message, selfId, esc) {
  const chips = (message.reactions || []).map(item => {
    const mine = item.peers.some(peer => peer.id === selfId);
    const who = item.peers.map(peer => peer.id === selfId ? 'ты' : peer.name).join(', ');
    return `<button type="button" class="chat-reaction ${mine ? 'is-mine' : ''}" data-chat-react="${esc(message.id)}" data-emoji="${esc(item.emoji)}" aria-pressed="${mine}" title="${esc(who)}" aria-label="${esc(item.emoji)} ${item.peers.length}: ${esc(who)}"><span>${emojiArt(item.emoji,esc)}</span><b>${item.peers.length}</b></button>`;
  }).join('');
  return chips ? `<div class="chat-reactions">${chips}</div>` : '';
}

export function reactionPickerMarkup(messageId, esc) {
  return `<div class="chat-reaction-picker" role="group" aria-label="Реакция на сообщение">${CHAT_REACTIONS.map(emoji => `<button type="button" data-chat-react="${esc(messageId)}" data-emoji="${emoji}" aria-label="Реакция ${emoji}">${emojiArt(emoji,esc)}</button>`).join('')}<button type="button" class="emoji-more" data-chat-react-more="${esc(messageId)}" aria-label="Все эмодзи" title="Все эмодзи"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M8,3v10M3,8h10></path></svg></button></div>`;
}

// Longest names first, so "@Анна Мария" wins over "@Анна".
function namesOf(people) {
  return [...new Map([...people].filter(p => p?.name).map(p => [p.name.toLocaleLowerCase('ru'), p])).values()].sort((a, b) => b.name.length - a.name.length);
}
const boundary = ch => !ch || !/[\p{L}\p{N}_]/u.test(ch);

// Ids of people mentioned in a text: "@Имя" followed by a non-letter (or the end).
export function mentionedIds(text, people) {
  const source = mentionText(text), lower = source.toLocaleLowerCase('ru'), found = new Set(), taken = new Set();
  for (const person of namesOf(people)) {
    const needle = '@' + person.name.toLocaleLowerCase('ru');
    let at = lower.indexOf(needle);
    while (at >= 0) {
      // An "@" already used by a longer name ("@Анна Мария") does not also mention "Анна".
      if (!taken.has(at) && boundary(source[at - 1]) && boundary(source[at + needle.length])) { found.add(person.id); taken.add(at); }
      at = lower.indexOf(needle, at + 1);
    }
  }
  return [...found];
}

// Marks "@Имя" in already-escaped message HTML. Only text between tags is touched.
export function highlightMentions(html, people, selfId, esc) {
  const list = namesOf(people);
  if (!list.length || !html.includes('@')) return html;
  return html.split(/(<[^>]+>)/).map(part => {
    if (part.startsWith('<') || !part.includes('@')) return part;
    let out = '', rest = part;
    while (rest) {
      const at = rest.indexOf('@');
      if (at < 0) { out += rest; break; }
      out += rest.slice(0, at);
      const tail = rest.slice(at + 1), tailLower = tail.toLocaleLowerCase('ru');
      const hit = boundary(out.at(-1)) ? list.find(p => { const n = esc(p.name).toLocaleLowerCase('ru'); return tailLower.startsWith(n) && boundary(tail[n.length]); }) : null;
      if (!hit) { out += '@'; rest = tail; continue; }
      const length = esc(hit.name).length;
      out += `<mark class="chat-mention ${hit.id === selfId ? 'is-me' : ''}">@${tail.slice(0, length)}</mark>`;
      rest = tail.slice(length);
    }
    return out;
  }).join('');
}

// "@" in the composer opens a short list of people in the room; ↑/↓, Enter/Tab, Escape.
let mentionSequence=0;
export function attachMentionPicker({input, people, esc, replace, onInsert = () => {}}) {
  if (!input || input.__mentionPicker) return;
  input.__mentionPicker = true;
  const box = document.createElement('div');
  box.className = 'chat-mention-picker'; box.setAttribute('role', 'listbox'); box.setAttribute('aria-label', 'Упомянуть участника'); box.hidden = true;
  box.id='mention-list-'+(++mentionSequence);
  input.setAttribute('aria-controls',box.id);
  input.setAttribute('aria-autocomplete','list');
  input.closest('form')?.append(box);
  let items = [], active = 0, start = -1;
  const query = () => {
    const caret = input.selectionStart ?? input.value.length, before = input.value.slice(0, caret);
    const at = before.lastIndexOf('@');
    if (at < 0 || !boundary(before[at - 1]) || /\s{2}|\n/.test(before.slice(at))) return null;
    return {at, text: before.slice(at + 1)};
  };
  const close = () => { box.hidden = true; items = []; start = -1; input.removeAttribute('aria-activedescendant'); };
  const paint = () => {
    box.innerHTML = items.map((p, i) => `<button type="button" role="option" tabindex="-1" id="${box.id}-opt-${i}" aria-selected="${i === active}" data-mention-index="${i}">@${esc(p.name)}</button>`).join('');
    box.hidden = !items.length;
    if (!items.length) return close();
    box.children[active]?.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
    input.setAttribute('aria-activedescendant', `${box.id}-opt-${active}`);
  };
  const pick = index => {
    const person=items[index];
    if (!person||start<0||query()?.at!==start||input.readOnly||input.disabled) return close();
    const end=input.selectionStart??input.value.length;
    const text=`@${person.name} `,a=start+text.length;
    const change={start,end,text,a,b:a};
    if(replace){
      if(!replace(change))return close();
    }else{
      if(input.maxLength>=0&&input.value.length+text.length-end+start>input.maxLength)return close();
      input.setRangeText(text,start,end,'end');
      input.dispatchEvent(new Event('input',{bubbles:true}));
    }
    close();onInsert(person);input.focus({preventScroll:true});
  };
  input.addEventListener('input', () => {
    const q = query(); if (!q) return close();
    const needle = q.text.toLocaleLowerCase('ru');
    items = [...people()].filter(p => p.name.toLocaleLowerCase('ru').startsWith(needle) || (needle && p.name.toLocaleLowerCase('ru').includes(needle))).slice(0, 6);
    start = q.at; active = 0; paint();
  });
  input.addEventListener('keydown', event => {
    if (box.hidden||event.isComposing||event.keyCode===229) return;
    if (query()?.at!==start) return close();
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); active = (active + (event.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length; paint(); }
    else if (event.key === 'Enter' || event.key === 'Tab') { event.preventDefault(); event.stopImmediatePropagation(); pick(active); }
    else if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); close(); }
  }, true);
  box.addEventListener('mousedown', event => event.preventDefault());
  box.addEventListener('click', event => { const b = event.target.closest('[data-mention-index]'); if (b) pick(Number(b.dataset.mentionIndex)); });
  input.addEventListener('click',()=>{ if(!box.hidden&&query()?.at!==start)close(); });
  input.addEventListener('blur', () => setTimeout(()=>{ if(input.ownerDocument.activeElement!==input) close(); }, 120));
}

// Phone: swipe a message to the right to reply to it (touch only; vertical scrolling is left alone).
export function attachSwipeReply(container, selector, onReply) {
  if (!container || container.__swipeReply) return;
  container.__swipeReply = true;
  let start = null;
  container.addEventListener('touchstart', e => { const el = e.target.closest(selector); if (!el || e.touches.length !== 1 || e.target.closest('button,a,input,textarea')) { start = null; return; } start = {el, x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, lock: ''}; }, {passive: true});
  container.addEventListener('touchmove', e => {
    if (!start) return;
    const dx = e.touches[0].clientX - start.x, dy = e.touches[0].clientY - start.y;
    if (!start.lock) { if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return; start.lock = Math.abs(dx) > Math.abs(dy) * 1.4 && dx > 0 ? 'x' : 'y'; }
    if (start.lock !== 'x') return;
    start.dx = Math.max(0, Math.min(80, dx));
    start.el.style.transform = `translateX(${start.dx}px)`; start.el.classList.toggle('is-swipe-ready', start.dx > 56);
  }, {passive: true});
  const end = () => {
    if (!start) return; const {el, dx} = start; start = null;
    el.style.transform = ''; el.classList.remove('is-swipe-ready');
    if (dx > 56) { navigator.vibrate?.(12); onReply(el); }
  };
  container.addEventListener('touchend', end); container.addEventListener('touchcancel', end);
}

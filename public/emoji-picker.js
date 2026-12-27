// Emoji picker: every Unicode emoji (incl. flags) with Russian names, categories, search and recents.
// Data: /vendor/emoji/ru.json built from emojibase-data (MIT). Loaded once, on first open.
const GROUPS = [['recent','🕘','Недавние'],[0,'😀','Смайлы'],[1,'👋','Люди'],[3,'🐻','Животные и природа'],[4,'🍔','Еда'],[5,'✈️','Путешествия'],[6,'⚽','Занятия'],[7,'💡','Предметы'],[8,'💠','Символы'],[9,'🏳️','Флаги']];
const RECENT_KEY = 'voxora-emoji-recent';
let dataPromise = null;
const loadData = () => dataPromise ||= fetch('/vendor/emoji/ru.json').then(r => { if (!r.ok) throw Error('emoji data'); return r.json(); }).catch(e => { dataPromise = null; throw e; });
const recents = () => { try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]').filter(x => typeof x === 'string').slice(0, 32); } catch { return []; } };
const remember = emoji => { try { localStorage.setItem(RECENT_KEY, JSON.stringify([emoji, ...recents().filter(x => x !== emoji)].slice(0, 32))); } catch {} };

// A single emoji "grapheme": pictographs, flags (regional indicator pairs), keycaps, ZWJ sequences, skin tones.
export function isEmoji(value) {
  const v = String(value || '');
  if (!v || v.length > 16) return false;
  if (!/^[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}‍️⃣#*0-9\u{E0020}-\u{E007F}]+$/u.test(v)) return false;
  if (!/[\p{Extended_Pictographic}\p{Regional_Indicator}\u20e3]/u.test(v)) return false;
  return [...new Intl.Segmenter(undefined, {granularity: 'grapheme'}).segment(v)].length === 1;
}

let open = null; // one picker at a time

// openEmojiPicker(anchor, {onPick, title}) — floating panel next to the anchor.
// avoid: an element the panel must not cover (the chat composer, so picked emoji stay visible in the text).
export function openEmojiPicker(anchor, {onPick, title = 'Эмодзи', keepOpen = false, avoid = null} = {}) {
  if (open) { const same = open.anchor === anchor; open.close(); if (same) return; }
  const doc = anchor.ownerDocument, box = doc.createElement('div');
  box.className = 'emoji-picker'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', title);
  box.innerHTML = `<div class="emoji-picker-top"><input type="search" placeholder="Найти эмодзи: кот, огонь, флаг…" aria-label="Поиск эмодзи" autocomplete="off"></div>
    <nav class="emoji-picker-tabs" role="tablist">${GROUPS.map(([id, icon, label]) => `<button type="button" role="tab" data-group="${id}" title="${label}" aria-label="${label}">${icon}</button>`).join('')}</nav>
    <div class="emoji-picker-grid" role="listbox" aria-label="Эмодзи"><p class="emoji-picker-empty">Загружаем эмодзи…</p></div>
    <div class="emoji-picker-foot" aria-live="polite"></div>`;
  doc.body.append(box);
  const input = box.querySelector('input'), grid = box.querySelector('.emoji-picker-grid'), foot = box.querySelector('.emoji-picker-foot');
  let rows = [], group = recents().length ? 'recent' : 0;
  const cell = e => `<button type="button" role="option" data-emoji="${e[0]}" title="${e[1]}">${e[0]}</button>`;
  const paint = () => {
    const q = input.value.trim().toLocaleLowerCase('ru');
    box.querySelectorAll('[data-group]').forEach(b => b.setAttribute('aria-selected', String(!q && String(group) === b.dataset.group)));
    let list;
    if (q) list = rows.filter(e => e[1].toLocaleLowerCase('ru').includes(q) || e[2].toLocaleLowerCase('ru').includes(q)).slice(0, 240);
    else if (group === 'recent') { const byEmoji = new Map(rows.map(e => [e[0], e])); list = recents().map(x => byEmoji.get(x) || [x, x, '', -1]); }
    else list = rows.filter(e => e[3] === Number(group));
    grid.innerHTML = list.length ? list.map(cell).join('') : `<p class="emoji-picker-empty">${q ? 'Ничего не нашлось' : 'Здесь появятся недавние эмодзи'}</p>`;
    grid.scrollTop = 0;
  };
  let placed = false;
  const place = () => {
    const r = anchor.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight, vw = doc.documentElement.clientWidth, vh = doc.documentElement.clientHeight;
    // A hidden or re-rendered anchor reports a zero rect: keep the last spot, or centre the first time.
    if (!anchor.isConnected || (!r.width && !r.height)) {
      if (!placed) box.style.transform = `translate(${Math.round(Math.max(8, (vw - w) / 2))}px,${Math.round(Math.max(8, (vh - h) / 2))}px)`;
      placed = true; return;
    }
    placed = true;
    const v = avoid?.isConnected ? avoid.getBoundingClientRect() : r;
    let top = v.top - h - 8; if (top < 8) top = Math.min(vh - h - 8, v.bottom + 8);
    const left = Math.max(8, Math.min(vw - w - 8, r.left + r.width / 2 - w / 2));
    box.style.transform = `translate(${Math.round(left)}px,${Math.round(Math.max(8, top))}px)`;
  };
  const onDown = e => { if (!box.contains(e.target) && !anchor.contains(e.target)) close(); };
  const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); anchor.focus?.(); } };
  function close() { box.remove(); doc.removeEventListener('pointerdown', onDown, true); doc.removeEventListener('keydown', onKey, true); if (open?.box === box) open = null; }
  box.addEventListener('click', e => {
    const tab = e.target.closest('[data-group]'); if (tab) { group = tab.dataset.group === 'recent' ? 'recent' : Number(tab.dataset.group); input.value = ''; paint(); return; }
    const b = e.target.closest('[data-emoji]'); if (!b) return;
    remember(b.dataset.emoji); onPick?.(b.dataset.emoji); if (!keepOpen) { close(); return; }
    // Staying open: show that the pick landed.
    b.classList.remove('is-picked'); void b.offsetWidth; b.classList.add('is-picked'); foot.textContent = `Добавлено: ${b.dataset.emoji}`;
  });
  box.addEventListener('pointerover', e => { const b = e.target.closest('[data-emoji]'); if (b) foot.textContent = `${b.dataset.emoji}  ${b.title}`; });
  input.addEventListener('input', paint);
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); grid.querySelector('[data-emoji]')?.click(); } });
  doc.addEventListener('pointerdown', onDown, true); doc.addEventListener('keydown', onKey, true);
  open = {anchor, box, close};
  place(); input.focus({preventScroll: true});
  loadData().then(data => { rows = data; if (open?.box === box) { paint(); place(); } }).catch(() => { grid.innerHTML = '<p class="emoji-picker-empty">Не удалось загрузить эмодзи</p>'; });
  return {close};
}

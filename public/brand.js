// VEYNELO brand: the mark and the wordmark, drawn as SVG (no font dependency).
// Mark: a "V" made of six bars of sound, tall in the middle and short at the edges, warm from amber to coral.
// Wordmark: VEYNELO as a dot matrix; its "O" carries the warm accent. Letters use currentColor (follow the theme).
import {LUCIDE} from './vendor/icons/lucide.js';
let seq = 0;
const warm = id => `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4b56d"/><stop offset="1" stop-color="#e2735f"/></linearGradient>`;

// The six bars of the mark: x, length (from y 38 down), colour — a "V" drawn by sound levels.
export const MARK_BARS = [[26, 14, '#f4b56d'], [41, 34, '#f1a868'], [56, 52, '#ee9a64'], [72, 52, '#ea8c62'], [87, 34, '#e67f60'], [102, 14, '#e2735f']];
export function markSvg({size = 28, tile = false, title = ''} = {}) {
  const id = `vxm${++seq}`;
  const bars = MARK_BARS.map(([x, len, colour]) => `<path d="M${x} 38v${len}" stroke="${colour}"/>`).join('');
  return `<svg class="vx-mark" style="--vx-w:${size}px;--vx-h:${size}px" width="${size}" height="${size}" viewBox="0 0 128 128" ${title ? `role="img" aria-label="${title}"` : 'aria-hidden="true"'}><defs><radialGradient id="${id}g" cx=".5" cy=".42" r=".5"><stop offset="0" stop-color="#f4b56d" stop-opacity=".35"/><stop offset="1" stop-color="#f4b56d" stop-opacity="0"/></radialGradient></defs>`
    + (tile ? `<rect width="128" height="128" rx="30" fill="#17130f"/><rect width="128" height="128" rx="30" fill="url(#${id}g)"/>` : '')
    // without the tile the bars are drawn a little larger, so the mark keeps its weight next to text
    + `<g fill="none" stroke-width="10" stroke-linecap="round"${tile ? '' : ' transform="translate(64 64) scale(1.28) translate(-64 -64)"'}>${bars}</g></svg>`;
}

// The wordmark: VEYNELO as a dot matrix (5 × 7 dots a letter). Letters take the text colour, the "O" the warm accent.
const MATRIX = {V: '10001,10001,10001,10001,01010,01010,00100', E: '11111,10000,10000,11110,10000,10000,11111', Y: '10001,10001,01010,00100,00100,00100,00100', N: '10001,11001,10101,10101,10011,10001,10001', L: '10000,10000,10000,10000,10000,10000,11111', O: '01110,10001,10001,10001,10001,10001,01110'};
// Drawn on a whole-pixel grid: a dot is 2 px, the gap 1 px, at the base size (20 px high, 122 wide). Sizes are whole
// multiples of that, so the dots never fall between pixels and the matrix does not shimmer.
export const WORDMARK_BASE = {width: 122, height: 20};
export function wordmarkSvg({height = 20, title = 'VEYNELO'} = {}) {
  const id = `vxw${++seq}`, scale = Math.max(1, Math.round(height / WORDMARK_BASE.height)), w = WORDMARK_BASE.width * scale, h = WORDMARK_BASE.height * scale;
  let dots = '', accent = '', x = 0;
  for (const ch of 'VEYNELO') {
    MATRIX[ch].split(',').forEach((row, r) => [...row].forEach((bit, c) => { if (bit !== '1') return; const rect = `<rect x="${x + c * 3}" y="${r * 3}" width="2" height="2"/>`; if (ch === 'O') accent += rect; else dots += rect; }));
    x += 18;
  }
  return `<svg class="vx-wordmark" style="--vx-w:${w}px;--vx-h:${h}px" width="${w}" height="${h}" viewBox="0 0 ${WORDMARK_BASE.width} ${WORDMARK_BASE.height}" shape-rendering="crispEdges" role="img" aria-label="${title}"><defs>${warm(id)}</defs><g class="vx-wordmark-ink" fill="currentColor">${dots}</g><g class="vx-wordmark-accent" fill="url(#${id})">${accent}</g></svg>`;
}

// Small workspace variant. Keep all original bars and the matrix O.
// The original full dot-matrix artwork remains on boot and in heritage skins.
export function studioBrand({badge=''}={}){
  const last=MATRIX.O.split(',').flatMap((row,r)=>[...row].map((bit,c)=>bit==='1'?`<rect x="${c*3}" y="${r*3}" width="2" height="2"/>`:'')).join('');
  return `<span class="vx-brand vn-sign">${markSvg({size:29})}
    <b class="vx-name" aria-label="VEYNELO"><span class="vn-display-name" aria-hidden="true">VEYNEL<svg viewBox="0 0 14 20" width="14" height="20" fill="currentColor">${last}</svg></span>${wordmarkSvg()}</b>
    ${badge?`<small>${escText(badge)}</small>`:''}</span>`;
}

// Full lockup for headers.
export function brandLockup({mark = 26, word = 17, badge = ''} = {}) {
  return `<span class="vx-brand">${markSvg({size: mark})}<b class="vx-name" aria-label="VEYNELO">${wordmarkSvg({height: word})}</b>${badge ? `<small>${badge}</small>` : ''}</span>`;
}

// Room tile: every room gets a steady colour from its address (same everywhere, for everyone),
// its chosen emblem or its first letter, a live dot while people talk and a small lock if protected.
const TILE_PALETTES = [['#ff9a62','#e8506a'],['#5eead4','#0e8f86'],['#b69cff','#5b3fd0'],['#ffd166','#e8791f'],['#7cc6ff','#2d6fd1'],['#f9a8d4','#c2417a'],['#86efac','#16a34a'],['#fdba74','#dc2626']];
const hashOf = value => { let h = 2166136261; for (const ch of String(value || '')) h = Math.imul(h ^ ch.codePointAt(0), 16777619); return h >>> 0; };
const escText = value => String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
export function roomGlyph(room = {}) {
  const emblem = String(room.emblem || '');
  if (emblem && emblem !== '✦') return emblem;
  return ([...String(room.title || room.id || '').trim()][0] || '✦').toUpperCase();
}
export function roomTileStyle(room = {}) {
  const [a, b] = TILE_PALETTES[hashOf(room.id || room.title) % TILE_PALETTES.length];
  return `--rt-a:${a};--rt-b:${b}`;
}
export function roomTile(room = {}, {size = 'm', active = false, lock = false} = {}) {
  return `<span class="vx-room-tile vx-room-tile-${size}${active ? ' is-live' : ''}" style="${roomTileStyle(room)}" aria-hidden="true">${roomTileInner(room)}${lock ? '<i class="vx-room-lock"><svg viewBox="0 0 24 24" width="9" height="9" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg></i>' : ''}</span>`;
}

// Room marks: '✦' means "the first letter of the title"; the rest are Lucide icons (ISC, vendored in
// public/vendor/icons). Ids are stable (stored on the server); old glyph marks (before 7.10) map on read.
// The server keeps the same id list in ROOM_EMBLEMS (server.mjs).
const ROOM_ICON_SOURCES = [
  ['game','Игры','gamepad-2'],['music','Музыка','music'],['film','Кино','clapperboard'],['chat','Общение','message-circle'],
  ['coffee','Кофе','coffee'],['code','Работа','code-xml'],['book','Учёба','book-open'],['flame','Огонь','flame'],
  ['moon','Ночь','moon'],['star','Звезда','star'],['heart','Близкие','heart'],['rocket','Проект','rocket'],
  ['headphones','Слушаем','headphones'],['mic','Подкаст','mic'],['trophy','Турнир','trophy'],['swords','Рейд','swords'],
  ['palette','Творчество','palette'],['camera','Фото','camera'],['plane','Путешествия','plane'],['dumbbell','Спорт','dumbbell'],
  ['pizza','Еда','pizza'],['briefcase','Дела','briefcase'],['school','Школа','graduation-cap'],['paw','Питомцы','paw-print'],
  ['leaf','Природа','leaf'],['sun','Утро','sun'],['crown','Главная','crown'],['ghost','Страшилки','ghost'],
  ['bot','Боты','bot'],['tv','Сериалы','tv'],['guitar','Джем','guitar'],['dice','Настолки','dices'],
  ['globe','Мир','globe'],['anchor','Море','anchor'],['zap','Энергия','zap'],['shield','Клан','shield']
];
export const ROOM_ICONS = Object.freeze(Object.fromEntries(ROOM_ICON_SOURCES.map(([id, label, name]) => [id, [label, LUCIDE[name] || '']])));
export const ROOM_MARKS = Object.freeze(['✦', ...Object.keys(ROOM_ICONS)]);
const LEGACY_MARKS = {'☾':'moon','⚡':'flame','✧':'star','◉':'✦','◆':'✦'};
export function normalizeRoomMark(value) { const v = String(value || ''); return ROOM_MARKS.includes(v) ? v : (LEGACY_MARKS[v] || '✦'); }
export function roomMarkLabel(mark) { return mark === '✦' ? 'Буква названия' : ROOM_ICONS[mark]?.[0] || 'Знак'; }
// Inner content of a tile: a drawn icon or the title's first letter.
export function roomTileInner(room = {}) {
  const mark = normalizeRoomMark(room.emblem), icon = ROOM_ICONS[mark];
  return icon ? `<svg class="vx-room-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icon[1]}</svg>` : `<b>${escText(([...String(room.title || room.id || '').trim()][0] || '✦').toUpperCase())}</b>`;
}

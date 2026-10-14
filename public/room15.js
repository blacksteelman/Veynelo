// 15.0 the room, drawn anew: people and what they do come first. One view that rearranges itself — two people are
// large, up to twelve stand in a circle around me, more than that make a dense grid; when somebody
// shows a screen, the screen is large and people are a strip. The old room stays underneath as the engine (sound,
// chat, stream, dialogs): this file draws from `state` and presses the old controls by their ids.
import {nameHue, plural, placeLine, picKey, hydratePics} from './home15.js';
import {adoptV15} from './owner15.js';
import {patchMarkup} from './stable-markup.js';

// Pure enough to test with a DOM: brings the stage to the new markup person by person. A portrait that is already
// there is never recreated (so an animated picture keeps playing); only what changed is touched.
export function patchStage(stage, html, doc = document) {
  const t = doc.createElement('template'); t.innerHTML = html; const fresh = [...t.content.children], old = [...stage.children];
  if (fresh.length !== old.length || fresh.some((n, i) => n.className !== old[i].className)) { stage.replaceChildren(...fresh); return 'rebuilt'; }
  let touched = 0;
  fresh.forEach((nu, i) => { const cur = old[i], people = el => [...el.children].filter(c => c.dataset.r15Person), rest = el => [...el.children].filter(c => !c.dataset.r15Person);
    if (!people(nu).length && !people(cur).length) { if (cur.outerHTML !== nu.outerHTML) { cur.replaceWith(nu); touched++; } return; }
    if (rest(cur).map(c => c.outerHTML).join('') !== rest(nu).map(c => c.outerHTML).join('')) { rest(cur).forEach(c => c.remove()); cur.prepend(...rest(nu)); touched++; }
    const have = new Map(people(cur).map(e => [e.dataset.r15Person, e]));
    for (const n of people(nu)) { const e = have.get(n.dataset.r15Person); if (!e) { cur.append(n); touched++; continue; } have.delete(n.dataset.r15Person);
      const keep = e.classList.contains('is-dragged'); if (e.className !== n.className) { e.className = n.className; if (keep) e.classList.add('is-dragged'); touched++; }
      if (!keep && e.getAttribute('style') !== n.getAttribute('style')) { e.setAttribute('style', n.getAttribute('style')); touched++; } if (e.title !== n.title) e.title = n.title;
      const face = e.querySelector('.r15-face'), nface = n.querySelector('.r15-face'), av = face.querySelector('.r15-av'), nav = nface.querySelector('.r15-av');
      if ((av.dataset.pic || '') !== (nav.dataset.pic || '') || av.className !== nav.className || (!nav.dataset.pic && av.textContent !== nav.textContent)) { av.replaceWith(nav); touched++; }
      const extras = f => [...f.children].filter(c => !c.classList.contains('r15-ring') && !c.classList.contains('r15-av'));
      if (extras(face).map(c => c.outerHTML).join('') !== extras(nface).map(c => c.outerHTML).join('')) { extras(face).forEach(c => c.remove()); face.append(...extras(nface)); touched++; }
      for (const tag of ['b', 'small']) { const a = e.querySelector(':scope > ' + tag), b = n.querySelector(':scope > ' + tag); if (a && b && a.outerHTML !== b.outerHTML) { a.replaceWith(b); touched++; } } }
    for (const e of have.values()) { e.remove(); touched++; } });
  return touched;
}

// Pure, unit-tested: which arrangement fits. n — people in the room, screen — a stream is being shown.
// where a voice is heard from: the person's place across the circle, −1 (left) … 1 (right); the middle is 0
export function panFromPlace(x) { const v = (Number(x) - 50) / 42; return Number.isFinite(v) ? Math.round(Math.max(-1, Math.min(1, v)) * 100) / 100 : 0; }
// a talk of two: the other portrait stands to the right or to the left of mine — the voice is half-way to that side
export function duoPan(otherIndex, myIndex) { return otherIndex > myIndex ? .5 : otherIndex < myIndex ? -.5 : 0; }
// the frames a person may choose for their avatar ('' — none)
export const FRAMES = ['line', 'soft', 'gold', 'crystal', 'cyber', 'royal'];
// how the ring answers to speech ('' — the ordinary lively ring)
export const VOICE_LOOKS = ['quiet', 'off', 'wave', 'scan', 'particles'];
export function voiceOf(value) { return VOICE_LOOKS.includes(value) ? value : ''; }
export function frameOf(value) { return FRAMES.includes(value) ? value : ''; }
export function arrangement(n, screen = false) { return screen ? 'strip' : n <= 2 ? 'duo' : n <= 12 ? 'circle' : 'grid'; }
// Pure, unit-tested: places on the circle for the people around the focus, in percent of the stage (0..100).
// The bottom centre is left free for the call bar, so the arc is open downwards.
export function circlePlaces(count, {rx = 39, ry = 36, gap = 76} = {}) {
  const from = 90 + gap / 2, span = 360 - gap;
  return Array.from({length: count}, (_, i) => { const a = (from + (count === 1 ? span / 2 : span * i / (count - 1))) * Math.PI / 180; return {x: +(50 + Math.cos(a) * rx).toFixed(2), y: +(50 + Math.sin(a) * ry).toFixed(2)}; });
}
// Pure, unit-tested: who stands in the middle. The speaker stays for `hold` ms after falling silent; else the owner, else the first.
export function pickFocus(people, prev, now, hold = 2500) {
  const loud = people.filter(p => p.speaking).sort((a, b) => (b.level || 0) - (a.level || 0))[0];
  if (loud) return {id: loud.id, at: now};
  if (prev?.id && now - prev.at < hold && people.some(p => p.id === prev.id)) return prev;
  const fall = people.find(p => p.id === prev?.id) || people.find(p => p.owner) || people[0];
  return {id: fall?.id || '', at: prev?.at || 0};
}
// Pure, unit-tested: how loud a person is for me by how far they stand from the middle. scale 1 = their usual place =
// 100 %; about a quarter nearer = 200 %; four tenths farther = silence. And back: where to stand for a loudness.
export const NEAR = .72, FAR = 1.4;   // nearer than this a portrait would climb onto the one in the middle
export function volumeFromScale(scale) { const s = Math.max(NEAR, Math.min(FAR, Number(scale) || 1)); return Math.round(s <= 1 ? 100 + (1 - s) / (1 - NEAR) * 100 : 100 - (s - 1) / (FAR - 1) * 100); }
export function scaleFromVolume(volume) { const v = Math.max(0, Math.min(200, Number(volume))); return +(v >= 100 ? 1 - (v - 100) / 100 * (1 - NEAR) : 1 + (100 - v) / 100 * (FAR - 1)).toFixed(3); }
// Pure, unit-tested: how many dots a voice of this level sends out per second, and how fast they go (px/s).
export function dotRate(level) { const l = Math.max(0, Math.min(1, Number(level) || 0)); return l < .03 ? 0 : Math.round(6 + l * 38); }
export function dotSpeed(level) { const l = Math.max(0, Math.min(1, Number(level) || 0)); return Math.round(34 + l * 120); }
export const DOT_LIMIT = 220;
export const QUICK_TO_ROOM = ['👏', '🔥', '😂', '❤️', '🎉', '👍', '😮', '😢'], QUICK_TO_PERSON = ['👋', '👏', '😂', '❤️', '🔥'];
export function duration(ms) { const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60, p = n => String(n).padStart(2, '0'); return `${p(h)}:${p(m)}:${p(ss)}`; }

export function createRoom15({tone = () => {}, linkStats = () => '', linkState = () => 'good', state, esc, icon, speakingNow, handQueue, rackHtml, homeHtml, rackClick, place = () => null, portrait = () => ({}), oldRoomOff = () => {}, actions}) {
  const seen = new Set(); let tickN = 0, glowFor = '', glowOn = null;
  let shell = null, root = null, lastSig = '', focus = {id: '', at: 0}, chatOpen = false, timer = 0, parts = {}, away = false, awaySig = '', lastVisit = '', emoOpen = false;
  const EMOJI = QUICK_TO_ROOM; let drag = null, popFor = '';
  // «Дом» while the talk goes on: a small bar keeps who speaks, the microphone and the way back
  function mini(list, me) {
    const talker = list.find(p => p.speaking && !p.self) || list.find(p => p.speaking);
    return `<div class="r15-mini" role="toolbar" aria-label="Разговор продолжается"><i class="h15-led o"></i><b>${esc(state.roomTitle || state.roomId)}</b><span>${talker ? 'ГОВОРИТ ▸ ' + esc(talker.name.toUpperCase()) : list.length + ' В КОМНАТЕ'}</span><span class="r15-wave ${me.speaking ? 'is-on' : ''}" aria-hidden="true">${'<i></i>'.repeat(10)}</span><span class="r15-mini-keys"><button type="button" class="r15-mk ${me.muted ? 'is-off' : 'is-hot'}" data-r15="mute" title="${me.muted ? 'Включить микрофон' : 'Выключить микрофон'}">${icon(me.muted ? 'micOff' : 'mic')}</button><button type="button" class="r15-mk ${state.deafened ? 'is-off' : ''}" data-r15="deafen" title="Звук">${icon(state.deafened ? 'volumeOff' : 'headphones')}</button><button type="button" class="r15-mk is-back" data-r15="back">Вернуться в комнату</button><button type="button" class="r15-mk is-end" data-r15="leave" title="Выйти из комнаты">${icon('leave')}</button></span></div>`;
  }
  // what a control does: the application's own function when it gave one, the old hidden button otherwise
  const press = id => { const run = actions.direct?.[id]; if (run) return run(); document.getElementById(id)?.click(); };
  const imp = (el, css) => { for (const [k, v] of Object.entries(css)) el.style.setProperty(k, v, 'important'); };
  // 16.0: the volume hint on the ring is shown until the person has changed a volume once
  const ringHint = () => { try { return localStorage.getItem('voxora-ring-hint-done') !== '1'; } catch { return true; } };
  const hintDone = () => { try { localStorage.setItem('voxora-ring-hint-done', '1'); } catch {} root?.querySelector('.r15-ringhint')?.setAttribute('hidden', ''); };
  function people() {
    return [...state.participants.values()].map(p => ({id: p.id, name: p.id === state.selfId ? (state.name.trim() || p.name) : p.name, self: p.id === state.selfId, owner: p.id === state.roomOwnerId, muted: Boolean(p.muted), deafened: Boolean(p.deafened),
      speaking: speakingNow(p), level: Math.max(0, Math.min(1, Number(p.id === state.selfId ? state.inputLevel : p.voiceLevel) || 0)), sharing: Boolean(p.screenSharing), link: p.id === state.selfId ? 'good' : (linkState(p.id) || 'good'), hand: Boolean(p.social?.hand), canSpeak: p.canSpeak !== false, status: p.social?.statusText || '', st: String(p.social?.status || ''), volume: p.id === state.selfId ? 100 : Math.max(0, Math.min(200, Number(p.volume ?? 100))), game: p.activity?.name || '', ...(pr => ({pic: picKey(pr.avatar), color: /^#[0-9a-f]{6}$/i.test(pr.color || '') ? pr.color : '', frame: frameOf(pr.frame), voice: voiceOf(pr.voice)}))(portrait(p) || {})}));
  }
  // «⏳ занят», «🌙 не беспокоить», «💤 нет на месте» — nothing for the ordinary «в разговоре»
  const statusLine = key => { const s = actions.statuses?.()?.[key]; return s?.icon && s.short ? s.icon + ' ' + esc(s.short) : ''; };
  const statusBadge = key => { const s = actions.statuses?.()?.[key]; return s?.icon ? `<s class="r15-st" title="${esc(s.label)}" aria-label="${esc(s.label)}">${s.icon}</s>` : ''; };
  const gameBadge=p=>{const game=state.participants.get(p.id)?.activity;if(!game?.enabled||!game.name)return '';const image=/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]{0,22000}$/.test(game.icon||'')?game.icon:'';return `<span class="r15-game" data-r15-game="${esc(p.id)}" title="${esc(game.name)}">${image?`<img src="${esc(image)}" alt="">`:icon('game')}</span>`;};
  let escapeBound = false;
  const newcomers = new Map();   // id → until when the portrait invites a wave
  const sub = p => !p.self && p.volume === 0 ? ['заглушён у тебя', 'bad'] : !p.self && (newcomers.get(p.id) || 0) > Date.now() && !p.speaking && !p.sharing ? ['помаши 👋', 'acc'] : p.link === 'reconnecting' ? ['связь восстанавливается', 'bad'] : p.link === 'poor' ? ['слабая связь', 'bad'] : p.sharing ? ['показывает экран', 'acc'] : p.speaking ? ['говорит', 'acc'] : p.hand ? ['✋ просит слово', 'acc'] : p.muted ? ['микрофон выключен', 'bad'] : p.deafened ? ['звук выключен', 'bad'] : statusLine(p.st) ? [statusLine(p.st), ''] : p.self ? ['это ты', ''] : [p.game ? esc(p.game) : 'слушает', ''];
  const person = (p, cls = '', style = '') => { const [text, tone] = sub(p); return `<button type="button" class="r15-p ${cls} ${p.voice ? 'vs-' + p.voice : ''} ${p.self ? 'is-self' : ''} ${p.speaking ? 'is-speaking' : ''} ${p.muted ? 'is-muted' : ''} ${seen.has(p.id) ? '' : 'is-new'}" data-r15-person="${esc(p.id)}" data-link="${p.link}" data-status="${esc(p.st)}" style="--h:${nameHue(p.name)};${p.color ? `--c:${p.color};` : ''}${style}" title="${esc(p.name)}"><span class="r15-face"><i class="r15-ring" data-r15-ring="${esc(p.id)}"></i><span class="r15-av ${p.pic ? 'has-pic' : ''} ${p.color ? 'has-col' : ''} ${p.frame ? 'f-' + p.frame : ''}" ${p.pic ? `data-pic="${esc(p.pic)}"` : ''}>${p.pic ? '' : esc(p.name.trim().slice(0, 1).toUpperCase() || '?')}</span>${p.owner ? '<u title="Хозяин комнаты">★</u>' : ''}${statusBadge(p.st)}${gameBadge(p)}${!p.self && p.volume !== 100 ? `<em class="r15-vol" title="Громкость для тебя">${p.volume}%</em>` : ''}</span><b>${esc(p.name)}</b><small class="${tone}">${text}</small></button>`; };
  // alone in the room: what this place remembers
  function alone() {
    const r = place() || {}, regs = (r.place?.regulars || []).filter(n => n !== (state.name.trim() || '')), memory = r.place?.lastActiveAt || r.nextEvent ? placeLine({...r, topic: ''}) : '';
    return `<div class="r15-alone"><b>Ты здесь один</b>${memory ? `<span>${esc(memory)}</span>` : ''}${regs.length ? `<span>Здесь бывают: ${esc(regs.slice(0, 5).join(', '))}</span>` : ''}${r.place?.lines ? `<span>В чате осталось ${r.place.lines} ${plural(r.place.lines, 'строка', 'строки', 'строк')} прошлого разговора.</span>` : ''}<span>Позови кого-нибудь — ссылка в кнопке «Позвать».</span></div>`;
  }
  const pans = new Map();
  function stage(list, mode) {
    if (mode !== 'circle') pans.clear();
    // two people stand side by side: the other one is heard from their side, half-way
    if (mode === 'duo' && list.length === 2) { const me = list.findIndex(p => p.self); list.forEach((p, i) => { if (!p.self) pans.set(p.id, duoPan(i, me)); }); }
    if (!list.length) return '<p class="r15-none">Подключаюсь…</p>';
    if (mode === 'strip') return `<div class="r15-screen"><slot name="watch"></slot><slot name="screen"></slot></div><div class="r15-strip">${list.map(p => person(p, 's')).join('')}</div>`;
    if (mode === 'duo') return `<div class="r15-duo">${list.map(p => person(p, 'xl')).join('')}${list.length === 1 ? alone() : ''}</div>`;
    if (mode === 'grid') return `<div class="r15-grid">${list.map(p => person(p, 'm')).join('')}</div>`;
    // I stand in the middle and everybody keeps their own place on the circle (nobody jumps when somebody starts to speak);
    // how far a person stands from me is how loud they are for me
    const mid = list.find(p => p.self) || list[0], rest = list.filter(p => p !== mid), at = circlePlaces(rest.length);
    pans.clear(); rest.forEach((p, i) => pans.set(p.id, panFromPlace(at[i].x)));
    return `<div class="r15-circle ${list.length > 8 ? 'is-dense' : ''}"><i class="r15-orbit is-near"><u>громче</u></i><i class="r15-orbit"><u>100%</u></i><i class="r15-orbit is-far"><u>тише</u></i>${ringHint() ? '<p class="r15-ringhint">' : '<p class="r15-ringhint" hidden>'}Громкость: тяни человека к центру или от центра, или крути колёсико над портретом. Двойной щелчок — 100 %.</p>${person(mid, 'xl is-mid', 'left:50%;top:51%')}${rest.map((p, i) => { const s = scaleFromVolume(p.volume), x = 50 + (at[i].x - 50) * s, y = 51 + (at[i].y - 50) * s; return person(p, 'm', `left:${Math.max(7, Math.min(93, x)).toFixed(2)}%;top:${Math.max(12, Math.min(86, y)).toFixed(2)}%`); }).join('')}</div>`;
  }
  function side(list) {
    const queue = handQueue(state.participants.values()), host = state.selfId === state.roomOwnerId, sharer = list.find(p => p.sharing), link = (document.getElementById('roomConnectionCopy')?.textContent || '').trim();
    return `<span class="h15-lcd"><small>В КОМНАТЕ</small><b data-r15-time>${duration(Date.now() - (state.roomJoinedAt || Date.now()))}</b><small>${list.length} ${plural(list.length, 'ЧЕЛОВЕК', 'ЧЕЛОВЕКА', 'ЧЕЛОВЕК')}${sharer ? ' · ЭФИР: ' + esc(sharer.name.toUpperCase()) : ''}</small></span>
      <span class="h15-lcd"><small>ОЧЕРЕДЬ РУК</small>${queue.length ? queue.slice(0, 4).map((id, i) => `<b>${i + 1} ▸ ${esc((state.participants.get(id)?.name || '…').toUpperCase())}</b>`).join('') : '<b>ПУСТО</b>'}</span>
      ${(next => next && host ? `<button type="button" class="h15-pill r15-go" data-r15-give="${esc(next)}">Дать слово: ${esc(state.participants.get(next)?.name || '')}</button>` : '')(queue.find(id => id !== state.selfId))}
      ${link ? `<span class="h15-lcd"><small>СВЯЗЬ</small><b>${esc(link.toUpperCase().slice(0, 40))}</b></span>` : ''}
      <button type="button" class="h15-ghost" data-r15="roomSettings">${icon('settings')}<span>Комната: название, вход</span></button>
      ${state.selfId === state.roomOwnerId ? `<button type="button" class="h15-ghost" data-r15="access" aria-pressed="${Boolean(state.roomClosed)}" title="${state.roomClosed ? 'Сейчас новые люди не могут войти' : 'Никто новый не войдёт, пока не откроешь'}">${icon('lock')}<span>${state.roomClosed ? 'Открыть вход' : 'Закрыть вход'}</span></button>` : ''}
      <button type="button" class="h15-ghost" data-r15="center">${icon('share')}<span>Связь в комнате</span></button>
      <button type="button" class="h15-ghost" data-r15="ptt" aria-pressed="${Boolean(state.ptt)}" title="Микрофон включается, только пока держишь клавишу">${icon('mic')}<span>Говорить по нажатию</span><em class="r15-onoff">${state.ptt ? 'вкл' : 'выкл'}</em></button>
      <button type="button" class="h15-ghost" data-r15="repair" title="Заново соединиться со всеми — если кого-то не слышно">${icon('refresh')}<span>Переподключить связь</span></button>
      <button type="button" class="h15-ghost" data-r15="roomEvents">${icon('clock')}<span>Что было в комнате</span></button>
      <button type="button" class="h15-ghost" data-r15="appearance">${icon('palette')}<span>Оформление</span></button>

`;
  }
  function paint(force = true) {
    if (!root?.isConnected) return;
    if (!force && ++tickN % 4 && !away) return levels();
    const html = document.documentElement, olive = html.dataset.design === 'olive', light = !olive && html.dataset.colorScheme === 'light', still = html.dataset.fx === 'off' || html.classList.contains('vx-economy');
    const list = people(), screenEl = parts.screen, watchOn = Boolean(shell?.querySelector(':scope > .watch-together')), screenOn = Boolean(screenEl && !screenEl.hidden) || watchOn, mode = arrangement(list.length, screenOn);
    // the chat drawer follows the app's own switch (the old button, the hot key, a jump from a notice)
    if (Boolean(state.chatOpen) !== chatOpen) { chatOpen = Boolean(state.chatOpen); lastSig = ''; }
    focus = pickFocus(list, focus, Date.now());
    { const c = html.classList, set = (name, on) => { if (c.contains(name) !== on) c.toggle(name, on); }; set('vx15', true); set('vx15-room', !away); set('vx15-away', away); }
    const me = list.find(p => p.self) || {}, unread = Number(document.querySelector('#chatToggle [data-chat-badge], #chatToggle .badge')?.textContent) || 0;
    const head = `<button type="button" class="h15-ghost r15-burger" data-h15-ui="rack" aria-label="Комнаты и каналы">${icon('menu')}</button><div class="r15-title"><b>${esc(state.roomTitle || state.roomId)}</b>${state.roomTopic ? `<span>${esc(state.roomTopic)}</span>` : ''}</div><div class="r15-tools"><button type="button" class="h15-ghost" data-r15="watch" title="Смотреть вместе: одно видео у всех в комнате">${icon('tv')}<span>Вместе</span></button><button type="button" class="h15-ghost ${chatOpen ? 'is-on' : ''}" data-r15="chat">${icon('chat')}<span>Чат</span>${unread ? `<b class="r15-badge">${unread}</b>` : ''}</button><button type="button" class="h15-ghost" data-r15="invite">${icon('plus')}<span>Позвать</span></button><button type="button" class="h15-ghost" data-r15="people" title="Список участников">${icon('users')}<span>${list.length}</span></button></div>`;
    const dock = `<button type="button" class="r15-b ${me.muted ? 'is-off' : 'is-hot'}" data-r15="mute" aria-pressed="${!me.muted}" title="${state.ptt ? 'Говорить по нажатию: держи, пока говоришь' : me.muted ? 'Включить микрофон' : 'Выключить микрофон'}">${icon(me.muted ? 'micOff' : 'mic')}</button><button type="button" class="r15-b ${state.deafened ? 'is-off' : ''}" data-r15="deafen" title="${state.deafened ? 'Включить звук' : 'Выключить звук'}">${icon(state.deafened ? 'volumeOff' : 'headphones')}</button><button type="button" class="r15-b ${me.sharing ? 'is-live' : ''}" data-r15="screen" title="${me.sharing ? 'Остановить показ экрана' : 'Показать экран'}">${icon('screen')}</button><s></s><button type="button" class="r15-b ${me.hand ? 'is-live' : ''}" data-r15="hand" title="${me.hand ? 'Опустить руку' : 'Поднять руку'}">✋</button><button type="button" class="r15-b ${emoOpen ? 'is-live' : ''}" data-r15="emo" aria-expanded="${emoOpen}" title="Реакция — смайлик летит над твоим портретом">${icon('smile')}</button>${emoOpen ? `<span class="r15-emo" role="menu">${EMOJI.map(e => `<button type="button" role="menuitem" data-r15-emo="${e}">${e}</button>`).join('')}<button type="button" role="menuitem" class="r15-emo-more" data-r15-emo-more title="Все эмодзи" aria-label="Все эмодзи">＋</button></span>` : ''}<button type="button" class="r15-b" data-r15="sounds" title="Саундборд — звуки для комнаты">${icon('music')}</button><button type="button" class="r15-b" data-r15="settings" title="Настройки">${icon('settings')}</button><s></s><span class="r15-wave ${me.speaking ? 'is-on' : ''}" aria-hidden="true">${'<i></i>'.repeat(14)}</span><s></s><button type="button" class="r15-b r15-more" data-r15="more" title="Ещё: комната, связь, говорить по нажатию" aria-label="Ещё">⋯</button><button type="button" class="r15-b is-end" data-r15="leave" title="Выйти из комнаты">${icon('leave')}</button>`;
    if (away) {
      const html = mini(list, me) + `<div class="h15-main ${olive ? 'h15-menu' : 'h15-home'}">${homeHtml()}</div>`, sigA = [olive, light, still, html].join('\u0001');
      if (sigA !== awaySig) { awaySig = sigA; lastSig = ''; root.className = 'h15 r15 is-away' + (olive ? ' is-olive' : '') + (light ? ' is-light' : '') + (still ? ' is-still' : ''); root.querySelector('.h15-rack').innerHTML = rackHtml(state.roomId, true); root.querySelector('.r15-away').innerHTML = html; hydratePics(root); }
      root.querySelector('.r15-wave')?.style.setProperty('--lv', (me.speaking ? Math.max(.2, me.level || 0) : .08).toFixed(2));
      return;
    }
    awaySig = '';
    if (drag?.moved) return levels(list);   // a portrait is being dragged: nothing may be redrawn under the finger
    const sig = [olive, light, still, mode, chatOpen, emoOpen, head, dock, list.length === 1 ? alone() : '', list.map(p => p.volume).join(), focus.id, list.map(p => p.id + p.name + sub(p).join('') + p.owner + p.muted + p.pic + p.frame + p.voice).join('|'), side(list).replace(/data-r15-time>[^<]*/, '')].join('\u0001');
    const gameSig=list.map(p=>{const a=state.participants.get(p.id)?.activity;return a?.enabled?a.name+'|'+a.startedAt+'|'+picKey(a.icon):'';}).join('|');
    if (sig !== lastSig || gameSig!==paint.gameSig) {
      paint.gameSig=gameSig;
      lastSig = sig;
      root.className = 'h15 r15' + (root.classList.contains('rack-open') ? ' rack-open' : '') + (root.classList.contains('is-enter') ? ' is-enter' : '') + (olive ? ' is-olive' : '') + (light ? ' is-light' : '') + (still ? ' is-still' : '') + (chatOpen ? ' has-chat' : '') + ' m-' + mode;
      patchMarkup(root.querySelector('.h15-rack'), rackHtml(state.roomId, false));
      patchMarkup(root.querySelector('.r15-head'), head); patchStage(root.querySelector('.r15-stage'), stage(list, mode)); hydratePics(root);
      patchMarkup(root.querySelector('.r15-side'), side(list)); patchMarkup(root.querySelector('.r15-dock'), dock);
      if (parts.chat) imp(parts.chat, {display: chatOpen ? 'flex' : 'none', position: 'static', width: '100%', height: '100%', 'max-width': 'none', margin: '0', transform: 'none', inset: 'auto'});
      if (screenEl) imp(screenEl, {position: 'static', width: '100%', height: '100%', margin: '0', 'max-height': 'none', display: watchOn && screenEl.hidden ? 'none' : ''});
    }
    for (const p of list) seen.add(p.id);
    levels(list);
    for(const badge of root.querySelectorAll('[data-r15-game]')){const game=state.participants.get(badge.dataset.r15Game)?.activity;if(!game)continue;const title=game.name+(game.startedAt?' · '+Math.max(0,Math.floor((Date.now()-game.startedAt)/60000))+' мин с запуска':'');if(badge.title!==title)badge.title=title;}
    for(const [id,note] of soundNotes)if(note.until>Date.now())attachSound(id,note.detail);
  }
  // somebody speaks: a soft light in their colour behind the stage and a row of slow bars at its foot. Only opacity and
  // transforms move, so the picture is composed by the video card without redrawing anything.
  function glow(list) {
    const el = root.querySelector('.r15-glow'); if (!el) return;
    const talker = list.find(p => p.id === focus.id && p.speaking) || list.find(p => p.speaking), on = Boolean(talker);
    if (on !== glowOn) { glowOn = on; el.classList.toggle('is-on', on); }
    const key = talker ? (talker.color || 'h' + nameHue(talker.name)) : glowFor;
    if (talker && key !== glowFor) { glowFor = key; el.style.setProperty('--gc', talker.color || `hsl(${nameHue(talker.name)} 70% 58%)`); }
  }
  // the rings and the timer move without redrawing anything
  // ---- dots that drift away from the one who speaks
  const dots = []; let dotFrame = 0, dotLast = 0, dotCarry = new Map(), dotSources = [];
  function dotsWake(list) {
    dotSources = root.classList.contains('is-still') || away ? [] : list.filter(p => p.speaking && p.level > .03);
    if (dotSources.length && !dotFrame && !document.hidden) { dotLast = 0; dotFrame = requestAnimationFrame(dotsTick); }
  }
  function dotsTick(now) {
    dotFrame = 0; const cv = root?.isConnected && root.querySelector('.r15-dots'); if (!cv) { dots.length = 0; return; }
    if (now - dotLast < 32) { dotFrame = requestAnimationFrame(dotsTick); return; }   // 30 pictures a second are enough
    const dt = Math.min(.1, dotLast ? (now - dotLast) / 1000 : .033); dotLast = now;
    const box = cv.getBoundingClientRect(), W = Math.round(box.width), H = Math.round(box.height); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    for (const p of dotSources) {
      const face = root.querySelector(`[data-r15-person="${CSS.escape(p.id)}"] .r15-face`); if (!face) continue;
      const r = face.getBoundingClientRect(), cx = r.left - box.left + r.width / 2, cy = r.top - box.top + r.height / 2, rad = r.width / 2 + 12;
      let n = (dotCarry.get(p.id) || 0) + dotRate(p.level) * dt; const whole = Math.floor(n); dotCarry.set(p.id, n - whole);
      for (let i = 0; i < whole && dots.length < DOT_LIMIT; i++) { const a = Math.random() * 6.283, v = dotSpeed(p.level) * (.6 + Math.random() * .8);
        dots.push({x: cx + Math.cos(a) * rad, y: cy + Math.sin(a) * rad, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 1.5 + Math.random() * 1.1, size: 1.4 + Math.random() * 2.4 + p.level * 1.6, color: p.color || `hsl(${nameHue(p.name)} 75% 62%)`}); }
    }
    const g = cv.getContext('2d'); g.clearRect(0, 0, W, H);
    for (let i = dots.length - 1; i >= 0; i--) { const d = dots[i]; d.life += dt; if (d.life >= d.max) { dots.splice(i, 1); continue; }
      d.x += d.vx * dt; d.y += d.vy * dt; d.vx *= 1 - .55 * dt; d.vy *= 1 - .55 * dt;
      const k = d.life / d.max; g.globalAlpha = (k < .15 ? k / .15 : 1 - (k - .15) / .85) * .85; g.fillStyle = d.color; g.beginPath(); g.arc(d.x, d.y, d.size * (1 - k * .45), 0, 6.283); g.fill(); }
    g.globalAlpha = 1;
    if (dots.length || dotSources.length) dotFrame = requestAnimationFrame(dotsTick); else g.clearRect(0, 0, W, H);
  }
  function levels(list = people()) {
    { const line = root?.querySelector('.r15-pop [data-r15-link]'); if (line) { const text = linkStats(line.dataset.r15Link) || ''; if (line.textContent !== text) line.textContent = text; } }
    glow(list); dotsWake(list);
    for (const p of list) root.querySelector(`[data-r15-ring="${CSS.escape(p.id)}"]`)?.style.setProperty('--lv', (p.speaking ? Math.max(.12, p.level) : 0).toFixed(2));
    const t = root.querySelector('[data-r15-time]'); if (t) { const v = duration(Date.now() - (state.roomJoinedAt || Date.now())); if (t.textContent !== v) t.textContent = v; }
    const me = list.find(p => p.self); root.querySelector('.r15-wave')?.style.setProperty('--lv', (me?.speaking ? Math.max(.2, me.level) : .08).toFixed(2));
  }
  function onClick(e) {
    const give = e.target.closest('[data-r15-give]'); if (give) { document.querySelector(`.hand-queue [data-hand-give="${CSS.escape(give.dataset.r15Give)}"]`)?.click(); return; }
    const emo = e.target.closest('[data-r15-emo]'); if (emo) { emoOpen = false; if (actions.cheer(emo.dataset.r15Emo) === false) actions.toast?.('Чуть медленнее — реакция раз в пару секунд'); lastSig = ''; paint(); return; }
    if (e.target.closest('[data-r15-emo-more]')) { const anchor = e.target.closest('[data-r15-emo-more]'); actions.emojiPicker?.(anchor, {title: 'Всей комнате', onPick: emoji => actions.cheer(emoji)}); return; }
    if (e.target.closest('.r15-pop')) return popClick(e);
    const who = e.target.closest('[data-r15-person]'); if (who) { if (dragJustEnded) return; openPop(who.dataset.r15Person, who); return; }
    if (popFor) closePop();
    if (e.target.closest('[data-h15-ui="rack"]')) { root.classList.toggle('rack-open'); return; }
    if (root.classList.contains('rack-open')) { root.classList.remove('rack-open'); if (e.target.closest('.h15-scrim')) return; }
    const act = e.target.closest('[data-r15]')?.dataset.r15;
    if (act === 'back' || e.target.closest('[data-h15-room]')?.dataset.h15Room === state.roomId) return setAway(false);
    if (!act && e.target.closest('[data-h15="home"]')) return setAway(true);
    if (!act) return rackClick(e);
    if (act === 'emo') { emoOpen = !emoOpen; lastSig = ''; paint(); return; }
    if (emoOpen) { emoOpen = false; lastSig = ''; }
    if (act === 'chat') { chatOpen = !chatOpen; actions.setChat?.(chatOpen); lastSig = ''; paint(); return; }
    ({mute: () => press('mute'), deafen: () => press('deafen'), screen: () => press('shareScreen'), hand: () => actions.hand(), settings: () => press('settings'), leave: () => press('leave'), invite: () => press('copy'), center: () => press('roomCenterHeader'), roomSettings: () => press('roomSettings'), ptt: () => press('ptt'), access: () => press('access'), repair: () => press('repair'), sounds: () => press('soundboard'), watch: () => press('watchTogetherButton'), roomEvents: () => press('eventsRail'), appearance: () => press('appearanceRail'), people: () => openList(e.target.closest('[data-r15]')), more: () => shell.classList.toggle('side-open')})[act]?.(); if (act !== 'more') shell.classList.remove('side-open');
    setTimeout(paint, 60);
  }
  function mount(host, adopt = {}) {
    clearInterval(timer); parts = adopt;
    const visit = state.roomId + '|' + (state.roomJoinedAt || 0), arrived = visit !== lastVisit; if (arrived) { lastVisit = visit; away = false; chatOpen = false; actions.setChat?.(false); seen.clear(); }
    glowOn = null; glowFor = ''; dots.length = 0; dotSources = []; dotCarry.clear(); cancelAnimationFrame(dotFrame); dotFrame = 0;
    shell = document.createElement('section'); shell.className = 'h15-shell r15-shell';
    const shadow = shell.attachShadow({mode: 'open'});
    adoptV15(shadow, shell); shadow.innerHTML = '<section class="h15 r15"><canvas class="h15-wall" hidden aria-hidden="true"></canvas><aside class="h15-rack" aria-label="Навигация"></aside><i class="h15-scrim"></i><div class="r15-away"></div><div class="r15-main"><header class="r15-head"></header><div class="r15-banners"><slot name="banner-a"></slot><slot name="banner-b"></slot><slot name="banner-c"></slot></div><div class="r15-glow" aria-hidden="true"></div><canvas class="r15-dots" aria-hidden="true"></canvas><div class="r15-fx" aria-hidden="true"></div><div class="r15-pop" role="dialog" aria-label="Человек" hidden></div><div class="r15-body"><div class="r15-stage"></div><aside class="r15-side"></aside><aside class="r15-chat"><slot name="chat"></slot></aside></div><footer class="r15-dock" role="toolbar" aria-label="Звонок"></footer></div></section>';
    root = shadow.querySelector('.h15'); root.addEventListener('click', onClick);
    // 15.1: volume without opening anything — the mouse wheel over a portrait, 5 % a notch, with a badge showing the value;
    // a double click puts it back to 100 %. The ring placement still works as before.
    let wheelTip = 0;
    root.addEventListener('wheel', e => {
      const el = e.target.closest?.('[data-r15-person]'); if (!el || el.classList.contains('is-self')) return;
      e.preventDefault(); const p = people().find(x => x.id === el.dataset.r15Person); if (!p) return;
      const v = Math.max(0, Math.min(200, Math.round((p.volume + (e.deltaY < 0 ? 5 : -5)) / 5) * 5)); hintDone(), actions.setVolume(p.id, v); volTip(el, v);
    }, {passive: false});
    root.addEventListener('dblclick', e => { const el = e.target.closest?.('[data-r15-person]'); if (!el || el.classList.contains('is-self')) return; hintDone(), actions.setVolume(el.dataset.r15Person, 100); volTip(el, 100); });
    function volTip(el, v) {
      let t = root.querySelector('.r15-voltip'); if (!t) { t = document.createElement('span'); t.className = 'r15-voltip'; root.querySelector('.r15-main').append(t); }
      const host = root.querySelector('.r15-main').getBoundingClientRect(), r = el.getBoundingClientRect();
      t.textContent = v === 0 ? 'Не слышно' : v + ' %'; t.style.left = (r.left + r.width / 2 - host.left) + 'px'; t.style.top = (r.top - host.top - 8) + 'px'; t.hidden = false;
      clearTimeout(wheelTip); wheelTip = setTimeout(() => { t.hidden = true; }, 1100);
    }
    root.addEventListener('pointerdown', onDown); root.addEventListener('pointermove', onMove); root.addEventListener('pointerup', onUp); root.addEventListener('pointercancel', onUp);
    root.addEventListener('keydown', e => { if (e.key === 'Escape' && popFor) { e.stopPropagation(); closePop(); } });
    if (!escapeBound) { escapeBound = true;   // once for the page: the room is mounted again and again
      document.addEventListener('keydown', e => { if (e.key !== 'Escape' || !root?.isConnected || away || document.querySelector('.modal-bg,.channel-sheet,.emoji-picker')) return;
        if (popFor) { e.stopPropagation(); closePop(); } else if (emoOpen) { e.stopPropagation(); emoOpen = false; lastSig = ''; paint(); } }, true); }
    popFor = ''; drag = null;
    for (const [name, node] of Object.entries(adopt)) if (node) { node.slot = name; shell.append(node); }
    host.append(shell); lastSig = ''; paint();
    if (arrived) { root.classList.add('is-enter'); setTimeout(() => root?.classList.remove('is-enter'), 700); }
    oldRoomOff();   // the old room is the engine only: it must not draw under this one
    // the old chat has its own «закрыть»: it closes the drawer of the new room too
    adopt.chat?.addEventListener('click', e => { if (e.target.closest('button[aria-label*="акрыть"],button[title*="акрыть"],[data-chat-close],#closeChat,#chatClose')) { chatOpen = false; actions.setChat?.(false); lastSig = ''; setTimeout(paint, 30); } });
    timer = setInterval(() => { if (!shell.isConnected) return clearInterval(timer); if (!document.hidden) paint(false); }, 120);
    syncWall();
    return shell;
  }
  // an emoji flies up from a person's portrait (towards another person when it is a greeting)
  function burst(id, emoji, toId) {
    if (!root?.isConnected || away || document.hidden) return;
    const face = root.querySelector(`[data-r15-person="${CSS.escape(String(id))}"] .r15-face`), layer = root.querySelector('.r15-fx'); if (!face || !layer) return;
    const o = layer.getBoundingClientRect(), r = face.getBoundingClientRect(), still = root.classList.contains('is-still'), n = still ? 1 : 7;
    const t = toId && root.querySelector(`[data-r15-person="${CSS.escape(String(toId))}"] .r15-face`)?.getBoundingClientRect();
    for (let i = 0; i < n; i++) { const s = document.createElement('span'); s.className = 'r15-fly' + (still ? ' is-plain' : ''); s.textContent = emoji;
      s.style.left = (r.left - o.left + r.width / 2) + 'px'; s.style.top = (r.top - o.top + r.height * .3) + 'px';
      s.style.setProperty('--dx', (t ? t.left + t.width / 2 - r.left - r.width / 2 + (Math.random() - .5) * 40 : (Math.random() - .5) * 180).toFixed(0) + 'px');
      s.style.setProperty('--dy', (t ? t.top + t.height / 2 - r.top - r.height * .3 : -(120 + Math.random() * 160)).toFixed(0) + 'px');
      s.style.setProperty('--rot', ((Math.random() - .5) * 70).toFixed(0) + 'deg'); s.style.setProperty('--sc', (.8 + Math.random() * .9).toFixed(2)); s.style.animationDelay = (i * 70) + 'ms';
      layer.append(s); setTimeout(() => s.remove(), 2200 + i * 70); }
  }
  // ---- a press on a person: reactions for them, how loud they are for me, mute for me, their card; on myself — my status
  function popHtml(p) {
    if (p.self) { const mine = actions.mine?.() || {}, all = actions.statuses?.() || {};
      return `<header><b>Ты</b><small>${esc(all[mine.status]?.label || 'В разговоре')}</small></header><div class="r15-pop-status" role="radiogroup" aria-label="Статус">${Object.entries(all).map(([id, s]) => `<button type="button" role="radio" aria-checked="${mine.status === id}" data-r15-status="${esc(id)}"><i>${s.icon || '●'}</i>${esc(s.label)}</button>`).join('')}</div><div class="r15-pop-row"><button type="button" class="h15-ghost" data-r15-pop="photo">Сменить фото</button><button type="button" class="h15-ghost" data-r15-pop="profile">Профиль</button></div>`; }
    return `<header><b>${esc(p.name)}</b><small>${sub(p)[0]}</small></header><div class="r15-pop-react" role="group" aria-label="Реакция лично ${esc(p.name)}"><span>Лично</span>${QUICK_TO_PERSON.map(e => `<button type="button" data-r15-react="${e}" aria-label="Отправить ${e}">${e}</button>`).join('')}<button type="button" class="r15-emo-more" data-r15-react-more title="Все эмодзи" aria-label="Все эмодзи">＋</button></div>
      <label class="r15-pop-vol"><span>Громкость для тебя</span><input type="range" min="0" max="200" step="5" value="${p.volume}" data-r15-volume aria-label="Громкость ${esc(p.name)}"><output>${p.volume}%</output></label><button type="button" class="h15-ghost r15-pop-wide" data-r15-pop="volume-reset" ${p.volume===100?'disabled':''}>Вернуть громкость к 100%</button><p class="r15-pop-hint">Или перетащи портрет: ближе к центру — громче, дальше — тише.</p><p class="r15-pop-link" data-r15-link="${esc(p.id)}">${esc(linkStats(p.id) || '')}</p>
      <div class="r15-pop-row"><button type="button" class="h15-ghost" data-r15-pop="mute">${p.volume === 0 ? 'Вернуть звук' : 'Заглушить у себя'}</button><button type="button" class="h15-ghost ${actions.soloId?.() === p.id ? 'is-on' : ''}" data-r15-pop="solo" title="Остальных не слышно, пока не выключишь">${actions.soloId?.() === p.id ? 'Слушать всех' : 'Слушать только'}</button></div>
      ${p.hand && actions.canLowerHands?.() ? '<button type="button" class="h15-ghost r15-pop-wide" data-r15-pop="lower">✋ Опустить руку — слово дано</button>' : ''}
      ${actions.canGiveWord?.() ? `<button type="button" class="h15-ghost r15-pop-wide" data-r15-pop="word" data-allow="${p.canSpeak === false ? '1' : '0'}">${p.canSpeak === false ? '🎙 Дать слово' : 'Забрать слово'}</button>` : ''}
      <div class="r15-pop-row"><button type="button" class="h15-ghost" data-r15-pop="profile-of">Профиль, заметка</button><button type="button" class="h15-ghost" data-r15-pop="card">Все настройки</button></div>`;
  }
  function openPop(id, anchor) {
    const p = people().find(x => x.id === id), pop = root.querySelector('.r15-pop'); if (!p || !pop) return;
    popFor = id; pop.innerHTML = popHtml(p); pop.hidden = false;
    const host = root.querySelector('.r15-main').getBoundingClientRect(), a = anchor.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
    let x = a.right + 10; if (x + w > host.right - 8) x = a.left - w - 10; x = Math.max(host.left + 8, Math.min(host.right - w - 8, x));
    const y = Math.max(host.top + 8, Math.min(host.bottom - h - 96, a.top + a.height / 2 - h / 2));
    pop.style.left = (x - host.left) + 'px'; pop.style.top = (y - host.top) + 'px';
    const vol = pop.querySelector('[data-r15-volume]'); if (vol) { vol.oninput = () => { pop.querySelector('output').textContent = vol.value + '%';const reset=pop.querySelector('[data-r15-pop="volume-reset"]');if(reset)reset.disabled=Number(vol.value)===100; hintDone(), actions.setVolume(id, Number(vol.value)); }; vol.ondblclick = () => { vol.value = 100; vol.oninput(); }; }
    pop.querySelector('button')?.focus({preventScroll: true});
  }
  function closePop() { popFor = ''; const pop = root?.querySelector('.r15-pop'); if (pop) { pop.hidden = true; pop.innerHTML = ''; } }
  // the list of everybody in the room (the counter in the header opens it): a way to a person when the stage is crowded
  function openList(anchor) {
    const pop = root.querySelector('.r15-pop'), list = people(); if (!pop || !anchor) return;
    popFor = 'list'; pop.hidden = false;
    pop.innerHTML = `<header><b>В комнате</b><small>${list.length} ${plural(list.length, 'человек', 'человека', 'человек')}</small></header><div class="r15-pop-list">${list.map(p => `<button type="button" data-r15-list="${esc(p.id)}"><span class="r15-av ${p.pic ? 'has-pic' : ''} ${p.color ? 'has-col' : ''} ${p.frame ? 'f-' + p.frame : ''}" ${p.pic ? `data-pic="${esc(p.pic)}"` : ''} style="--h:${nameHue(p.name)};${p.color ? `--c:${p.color};` : ''}">${p.pic ? '' : esc(p.name.trim().slice(0, 1).toUpperCase() || '?')}</span><b>${esc(p.name)}${p.owner ? ' ★' : ''}</b><small class="${sub(p)[1]}">${sub(p)[0]}${!p.self && p.volume !== 100 ? ` · ${p.volume}%` : ''}</small></button>`).join('')}</div>`;
    hydratePics(pop);
    const host = root.querySelector('.r15-main').getBoundingClientRect(), a = anchor.getBoundingClientRect();
    pop.style.left = Math.max(8, a.right - host.left - pop.offsetWidth) + 'px'; pop.style.top = (a.bottom - host.top + 8) + 'px';
  }
  function popClick(e) {
    const row = e.target.closest('[data-r15-list]'); if (row) { const el = root.querySelector(`[data-r15-person="${CSS.escape(row.dataset.r15List)}"]`); if (el) openPop(row.dataset.r15List, el); return; }
    const id = popFor, react = e.target.closest('[data-r15-react]'), anchorEl = root.querySelector(`[data-r15-person="${CSS.escape(id)}"]`);
    if (react) { if (actions.react(id, react.dataset.r15React) === false) react.animate?.([{transform: 'translateX(-3px)'}, {transform: 'translateX(3px)'}, {transform: 'none'}], {duration: 180}); return; }
    if (e.target.closest('[data-r15-react-more]')) return void actions.emojiPicker?.(e.target.closest('[data-r15-react-more]'), {title: 'Реакция лично', onPick: emoji => actions.react(id, emoji)});
    const status = e.target.closest('[data-r15-status]'); if (status) { actions.setStatus?.(status.dataset.r15Status); if (anchorEl) setTimeout(() => openPop(id, anchorEl), 40); return; }
    const act = e.target.closest('[data-r15-pop]')?.dataset.r15Pop; if (!act) return;
    if(act==='volume-reset'){const input=root.querySelector('.r15-pop [data-r15-volume]');if(input){input.value='100';input.oninput?.();}return;}
    if (act === 'solo' || act === 'lower' || act === 'word') { if (act === 'solo') actions.solo?.(id); else if (act === 'lower') actions.lowerHand?.(id); else actions.giveWord?.(id, e.target.closest('[data-allow]').dataset.allow === '1');
      lastSig = ''; setTimeout(() => { paint(); const el = root.querySelector(`[data-r15-person="${CSS.escape(id)}"]`); if (el && act === 'solo') openPop(id, el); else closePop(); }, 80); return; }
    if (act === 'profile-of') { closePop(); actions.profileOf?.(id); return; }
    if (act === 'mute') { actions.muteLocal(id); lastSig = ''; setTimeout(() => { paint(); const el = root.querySelector(`[data-r15-person="${CSS.escape(id)}"]`); if (el) openPop(id, el); }, 60); return; }
    closePop(); if (act === 'card') actions.person?.(id, anchorEl || root); else actions.profile?.(act === 'photo' ? 'avatar' : 'profile');
  }
  // ---- drag a portrait: nearer to the middle is louder for me, farther is quieter (as on the old field)
  let dragJustEnded = false;
  let micHeld = false;
  const forward = type => { if (actions.pttHold) return actions.pttHold(type === 'pointerdown'); document.getElementById('mute')?.dispatchEvent(new PointerEvent(type, {bubbles: true})); };
  addEventListener('pointerup', () => { if (micHeld) { micHeld = false; forward('pointerup'); } }); addEventListener('pointercancel', () => { if (micHeld) { micHeld = false; forward('pointercancel'); } });
  function onDown(e) {
    if (state.ptt && e.target.closest('[data-r15="mute"]')) { micHeld = true; forward('pointerdown'); return; }
    const el = e.target.closest('.r15-circle [data-r15-person]'); if (!el || e.button > 0 || el.classList.contains('is-mid') || el.dataset.r15Person === state.selfId) return;
    const stage = root.querySelector('.r15-circle').getBoundingClientRect(), r = el.getBoundingClientRect(), cx = stage.left + stage.width * .5, cy = stage.top + stage.height * .51;
    const px = r.left + r.width / 2, py = r.top + r.height / 2, now = Math.hypot(px - cx, py - cy), id = el.dataset.r15Person, vol = people().find(p => p.id === id)?.volume ?? 100;
    drag = {id, el, cx, cy, stage, base: now / scaleFromVolume(vol), sx: e.clientX, sy: e.clientY, ox: px - e.clientX, oy: py - e.clientY, moved: false, volume: vol};
    el.setPointerCapture?.(e.pointerId);
  }
  function onMove(e) {
    if (!drag) return; if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 7) return;
    if (!drag.moved) { drag.moved = true; closePop(); drag.el.classList.add('is-dragged'); }
    const x = e.clientX + drag.ox, y = e.clientY + drag.oy, d = Math.hypot(x - drag.cx, y - drag.cy), s = Math.max(NEAR, Math.min(FAR, d / drag.base)), a = Math.atan2(y - drag.cy, x - drag.cx);
    const previous = drag.volume; drag.volume = Math.round(volumeFromScale(s) / 5) * 5;
    // 16.0: as in 14.0.1 — a soft click when the person passes 0 %, 100 % or 200 %, and a short buzz on a phone
    for (const [mark, kind] of [[0, 'low'], [100, 'mid'], [200, 'high']]) if (previous !== drag.volume && previous !== mark && (previous - mark) * (drag.volume - mark) <= 0) { tone('detent-' + kind); navigator.vibrate?.(8); }
    drag.el.style.left = ((drag.cx + Math.cos(a) * drag.base * s - drag.stage.left) / drag.stage.width * 100).toFixed(2) + '%'; drag.el.style.top = ((drag.cy + Math.sin(a) * drag.base * s - drag.stage.top) / drag.stage.height * 100).toFixed(2) + '%';
    const small = drag.el.querySelector('small'); if (small) { small.textContent = drag.volume === 0 ? 'заглушён у тебя' : `громкость ${drag.volume}%`; small.className = 'acc'; }
    hintDone(), actions.setVolume(drag.id, drag.volume);
  }
  function onUp() { if (!drag) return; const moved = drag.moved; drag.el.classList.remove('is-dragged'); drag = null; if (moved) { dragJustEnded = true; setTimeout(() => { dragJustEnded = false; }, 250); lastSig = ''; paint(); } }
  function setAway(value) { away = Boolean(value); lastSig = ''; awaySig = ''; if (root?.isConnected) paint(); }
  // the wall of «Олива» behind the room. One observer for the life of the page: a per-mount one kept every old screen alive.
  let wallPainter = null;
  function syncWall() { const wall = root?.isConnected && root.querySelector('.h15-wall'); if (!wall) return; const on = document.documentElement.dataset.design === 'olive'; wall.hidden = true; if (false) (wallPainter ? Promise.resolve(wallPainter) : import('./olive-wall.js').then(m => (wallPainter = m.paintOliveWall))).then(fn => { const go = (left = 20) => { if (!wall.isConnected || wall.hidden) return; if (fn(wall) === false && wall.clientWidth < 50 && left) requestAnimationFrame(() => go(left - 1)); }; go(); }); }
  new MutationObserver(syncWall).observe(document.documentElement, {attributes: true, attributeFilter: ['data-design']});
  const soundTimers=new Map(),soundNotes=new Map();
  function attachSound(id,detail){
    const host=root?.querySelector(`[data-r15-person="${CSS.escape(String(id))}"]`),main=root?.querySelector('.r15-main');if(!host||!main)return;
    let layer=main.querySelector('.r15-sound-layer');if(!layer){layer=document.createElement('div');layer.className='r15-sound-layer';main.append(layer);}
    let notice=layer.querySelector(`[data-r15-sound-author="${CSS.escape(String(id))}"]`);if(!notice){notice=document.createElement('div');notice.className='r15-sound-tag';notice.dataset.r15SoundAuthor=id;notice.setAttribute('role','status');layer.append(notice);}
    if(notice.textContent!==`♫ ${detail}`)notice.textContent=`♫ ${detail}`;notice.hidden=false;
    const face=host.querySelector('.r15-face').getBoundingClientRect(),box=main.getBoundingClientRect(),left=(face.left+face.width/2-box.left)+'px',top=(face.top-box.top-notice.offsetHeight-8)+'px';
    if(notice.style.left!==left)notice.style.left=left;if(notice.style.top!==top)notice.style.top=top;notice.style.bottom='auto';
  }
  function showSound(id,detail){
    soundNotes.set(id,{detail,until:Date.now()+4500});attachSound(id,detail);clearTimeout(soundTimers.get(id));
    soundTimers.set(id,setTimeout(()=>{soundNotes.delete(id);root?.querySelector(`[data-r15-sound-author="${CSS.escape(String(id))}"]`)?.remove();soundTimers.delete(id);},4500));
  }
  return {showSound,offerGreeting(id) { if (!id || id === state.selfId) return; newcomers.set(String(id), Date.now() + 15000); setTimeout(() => { newcomers.delete(String(id)); lastSig = ''; }, 15200); lastSig = ''; }, panOf: id => root?.isConnected ? (pans.get(id) ?? 0) : null, mount, paint, burst, setAway, away: () => away, el: () => root, shell: () => shell, openChat: () => { if (!chatOpen) { chatOpen = true; lastSig = ''; paint(); } }};
}

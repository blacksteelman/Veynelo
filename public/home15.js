// 15.0 «Дом»: the main screen is a live picture of the server, not a list of cards — who talks where, what is on
// (talk, stream), what happened while I was away, what is planned. One press on a scene enters the talk.
// The same screen in «Олива» is the old game's menu: live rooms and actions are lines of one list.
// All data comes from the modules that already hold it (rooms, people, notices, events); this file only draws.
import {paintOliveWall} from './olive-wall.js';
import {ago, adoptV15} from './owner15.js';
import {patchMarkup} from './stable-markup.js';

export const plural = (n, one, few, many) => { const a = Math.abs(n) % 10, b = Math.abs(n) % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many; };
const NUM = ['', 'один', 'двое', 'трое', 'четверо', 'пятеро', 'шестеро', 'семеро', 'восьмеро', 'девятеро', 'десятеро'];
// Pure, unit-tested: the headline. talking = people in rooms right now.
export function headline(talking) {
  if (!talking) return {lead: 'Сейчас', em: 'тихо'};
  if (talking === 1) return {lead: 'Сейчас в комнате', em: 'один'};
  return {lead: talking <= 4 ? 'Сейчас говорят' : 'Сейчас говорят', em: NUM[talking] || `${talking} ${plural(talking, 'человек', 'человека', 'человек')}`};
}
// Pure, unit-tested: rooms in the order of the scenes — talking first (more people first), streams break ties, quiet last.
export function sceneOrder(rooms = []) {
  return rooms.filter(r => !r.closed).slice().sort((a, b) => (b.participants > 0) - (a.participants > 0) || b.participants - a.participants || (b.sharing || 0) - (a.sharing || 0) || String(a.title).localeCompare(String(b.title), 'ru'));
}
// Pure, unit-tested: a stable colour for a name (hue 0..359).
export function nameHue(name) { let h = 7; for (const ch of String(name || '')) h = (h * 31 + ch.codePointAt(0)) % 360; return h; }
// Pure, unit-tested: what a quiet room says about itself — when people gather next, else when it was last alive, else its topic.
export function placeLine(r, now = Date.now()) {
  if (r.nextEvent?.at) { const c = clock(r.nextEvent.at, now); return `Соберутся ${c.day === 'сегодня' ? 'сегодня' : 'в ' + c.day} в ${c.time}`; }
  if (r.place?.lastActiveAt && now - r.place.lastActiveAt < 2 * 3600000) return `Были ${ago(r.place.lastActiveAt, now)}${r.place.lastPeople > 1 ? ' · ' + r.place.lastPeople + ' ' + plural(r.place.lastPeople, 'человек', 'человека', 'человек') : ''}`;
  return r.topic || 'Свободно — заходи';
}
// Portrait pictures. A picture may be a short address on the server or a long one kept in this browser; the markup
// carries only a short key, the <img> is attached once by hydratePics. Pure part is unit-tested.
export const PIC = /^(\/api\/avatars\/[a-f0-9]{64}\.(?:png|jpeg|webp|gif)|\/api\/peer-avatar\/[0-9a-f-]{36}\?v=\d+|data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+)$/;
const pics = new Map();
export function picKey(url) { if (typeof url !== 'string' || !PIC.test(url)) return ''; const key = url.length < 160 ? url : 'local-' + url.length + '-' + url.slice(-32).replace(/[^A-Za-z0-9]/g, ''); pics.set(key, url); return key; }
export function hydratePics(scope) {
  for (const el of scope.querySelectorAll('[data-pic]')) { const key = el.dataset.pic; if (!key || el.querySelector('img[data-key]')?.dataset.key === key) continue; const url = pics.get(key); if (!url) continue;
    const img = document.createElement('img'); img.alt = ''; img.draggable = false; img.decoding = 'async'; img.dataset.key = key; img.src = url; el.replaceChildren(img); }
}
export function clock(at, now = Date.now()) { const d = new Date(at), same = new Date(now).toDateString() === d.toDateString(); const t = d.toLocaleTimeString('ru', {hour: '2-digit', minute: '2-digit'}); return {time: t, day: same ? 'сегодня' : d.toLocaleDateString('ru', {weekday: 'long'})}; }

// pure: does «Дом» play its entrance now? Not in the first seconds of the application and not when it was drawn a moment ago.
export const ENTER_AFTER_LAUNCH = 4000, ENTER_GAP = 1500;
export function shouldEnter(now, lastMountAt) { return now > ENTER_AFTER_LAUNCH && now - lastMountAt > ENTER_GAP; }
let lastMountAt = -1e9;
export function createHome15({state, esc, icon, markSvg, wordmarkSvg, rooms, people, events, notices, unreadChannels = () => 0, serverRole = () => ({role: 'guest', hasOwner: true}), accentColor = () => '', self = () => ({}), unreadNotices = () => 0, presenceOn = () => false, canInstall = () => false, actions}) {
  let root = null, lastSig = '', rackOpen = false, entering = false;
  const olive = () => document.documentElement.dataset.design === 'olive';
  // a portrait: the person's picture when there is one, else the first letter on their accent colour
  const av = (who, size = '') => { const p = typeof who === 'string' ? {name: who} : who || {}, name = String(p.name || '?'), pic = picKey(p.avatar), col = /^#[0-9a-f]{6}$/i.test(p.color || '') ? p.color : /^#[0-9a-f]{6}$/i.test(accentColor(p.accent, name) || '') ? accentColor(p.accent, name) : '';
    return `<span class="h15-av ${size} ${pic ? 'has-pic' : ''} ${col ? 'has-col' : ''}" ${pic ? `data-pic="${esc(pic)}"` : ''} style="--h:${nameHue(name)};${col ? `--c:${col};` : ''}">${pic ? '' : esc(name.trim().slice(0, 1).toUpperCase() || '?')}</span>`; };
  const meter = (n, max = 8) => `<span class="h15-hm" aria-hidden="true">${Array.from({length: 8}, (_, i) => `<i class="${i < Math.min(8, Math.ceil(n / Math.max(1, max) * 8)) ? 'a' : ''}"></i>`).join('')}</span>`;
  const roomLine = r => `${r.participants ? `${r.participants} ${plural(r.participants, 'говорит', 'говорят', 'говорят')}` : 'Тихо'}${r.sharing ? ' · идёт трансляция' : ''}${r.protected ? ' · нужен пароль' : ''}${r.topic ? ' · ' + esc(r.topic) : ''}`;
  const chips = (r, limit = 3) => { const list = (r.people || []).slice(0, limit), rest = r.participants - list.length; return list.map(p => `<span class="h15-chip ${p.speaking ? 'is-speaking' : ''}">${av(p)}<span><b>${esc(p.name)}</b><i>${p.sharing ? 'показывает экран' : p.speaking ? 'говорит' : p.activity?.name ? esc(p.activity.name) : 'слушает'}</i></span></span>`).join('') + (rest > 0 ? `<span class="h15-chip h15-more">+${rest}</span>` : ''); };
  // «Мой сервер»: for the owner and helpers; on a server without an owner — an offer to take the role
  const ownerLine = () => { const r = serverRole(); return r.role === 'owner' || r.role === 'helper' ? `<button type="button" class="h15-ch" data-h15="owner">${icon('crown')}<span>${r.hasOwner ? 'Мой сервер' : 'Стать хозяином сервера'}</span></button>` : ''; };
  function rack(active = '', away = false) {
    const list = sceneOrder(rooms()), online = people().filter(p => p.status !== 'offline').length;
    return `<div class="h15-brand">${markSvg({size: 28})}<span>${wordmarkSvg({})}</span></div>
      <button type="button" class="h15-lcd" data-h15="server" title="Сервер: адрес и приглашение"><small>СЕРВЕР · ${esc(location.host)}</small><b>${online ? `${online} В СЕТИ` : 'НА СВЯЗИ'}</b><small>${state.healthOk === false ? 'НЕТ СВЯЗИ' : 'СВЯЗЬ ЕСТЬ'}</small></button>
      <button type="button" class="h15-ch ${active && !away ? '' : 'is-on'}" data-h15="home">${icon('grid')}<span>${olive() ? 'Меню' : 'Дом'}</span></button>
      <p class="h15-lab">Комнаты</p>
      <div class="h15-rooms">${list.length ? list.slice(0, 8).map(r => `<button type="button" class="h15-ch ${r.id === active && !away ? 'is-on' : ''} ${r.id === active ? 'is-mine' : ''}" data-h15-room="${esc(r.id)}" data-title="${esc(r.title)}" title="${esc(r.title)} — войти"><i class="h15-led ${r.sharing ? 'o' : r.participants ? 'g' : ''}"></i><span>${esc(r.title)}</span>${r.protected ? icon('lock') : ''}${meter(r.participants, r.maxParticipants)}</button>`).join('') : '<p class="h15-none">Комнат пока нет</p>'}</div>
      <button type="button" class="h15-ch h15-add" data-h15="create">${icon('plus')}<span>Создать комнату</span></button>
      ${(actions.recentList?.() || []).filter(n => !list.some(r => r.id === n)).slice(0, 3).map(n => `<button type="button" class="h15-ch ${n === active && !away ? 'is-on' : ''}" data-h15-room="${esc(n)}" data-title="${esc(n)}" title="Недавняя комната не из общего списка">${icon('clock')}<span>${esc(n)}</span></button>`).join('')}
      <button type="button" class="h15-ch" data-h15="sounds">${icon('music')}<span>Саундборд</span></button><button type="button" class="h15-ch" data-h15="appearance">${icon('palette')}<span>Оформление</span></button>${ownerLine()}
      <div class="h15-slot"><slot name="channels"></slot></div><div class="h15-slot"><slot name="friends"></slot></div>
      <div class="h15-me"><button type="button" class="h15-me-id" data-h15="profile" title="Профиль и аватар">${av({name: state.name || 'V', ...self()}, 'm')}<span><b>${esc(state.name.trim() || 'Без имени')}</b><i>● в сети</i></span></button><button type="button" class="h15-key h15-bell" data-h15="bell" aria-label="Уведомления" title="Уведомления">${icon('bell')}${unreadNotices() ? `<u>${Math.min(99, unreadNotices())}</u>` : ''}</button><button type="button" class="h15-key" data-h15="theme" aria-label="${olive() ? 'Оформление: главная или «Олива»' : 'Тёмная или светлая тема'}" title="${olive() ? 'Оформление: главная или «Олива»' : 'Тёмная или светлая тема'}">${icon(olive() ? 'palette' : 'sun')}</button><button type="button" class="h15-key" data-h15="help" aria-label="Справка: как всё устроено" title="Справка: как всё устроено"><b aria-hidden="true">?</b></button><button type="button" class="h15-key" data-h15="settings" aria-label="Настройки" title="Настройки">${icon('settings')}</button></div>`;
  }
  function side() {
    const away = notices().filter(n => !n.read).slice(-4).reverse(), plan = events().filter(e => e.at > Date.now() - 3600000).sort((a, b) => a.at - b.at).slice(0, 3), online = people().filter(p => p.status !== 'offline');
    return `<p class="h15-k">Пока тебя не было</p>${away.length ? away.map(n => `<button type="button" class="h15-row" data-h15-notice="${esc(n.id)}"><time>${clock(n.at).time}</time>${av(noticeWho(n), 'm')}<span><b>${esc(n.title)}</b><i>${esc(n.body || '')}</i></span></button>`).join('') : '<p class="h15-none">Ничего не пропущено.</p>'}
      <p class="h15-k">Намечено</p>${plan.length ? plan.map(e => { const c = clock(e.at); return `<button type="button" class="h15-row" data-h15="events"><span class="h15-lcd h15-when"><b>${c.time}</b><small>${esc(c.day)}</small></span><span><b>${esc(e.title)}</b><i>${(e.going || []).length ? `идут ${e.going.length}` : 'пока никто не отметился'}</i></span></button>`; }).join('') : `<button type="button" class="h15-row h15-ghostrow" data-h15="events">${icon('calendar')}<span><b>Назначить встречу</b><i>Соберёмся в назначенный час</i></span></button>`}
      <p class="h15-k">В сети · ${online.length}</p><button type="button" class="h15-row h15-ghostrow" data-h15="presence">${icon('users')}<span><b>${presenceOn() ? 'Меня видно в этом списке' : 'Показать меня в сети'}</b><i>${presenceOn() ? 'Нажми, чтобы скрыться' : 'Сейчас другие тебя здесь не видят'}</i></span></button><div class="h15-stack">${online.slice(0, 9).map(p => `<span title="${esc(p.name)}">${av(p, 'm')}</span>`).join('') || '<p class="h15-none">Никого нет.</p>'}</div>`;
  }
  // the room's own cover and accent on its scene
  const coverOf = r => /^\/api\/room-cover\/[^'"()\s]+\?v=\d+$/.test(r.cover || '') ? `<span class="h15-cover" style="background-image:url('${r.cover}')"></span>` : '';
  // 16.0: a notice shows the person it is about (the name before «·»), with their picture when they are known
  const noticeWho = n => { const name = String(n.who || n.body || n.title || '').split(' · ')[0].trim() || n.title; const p = people().find(x => x.name === name); if (p) return p; for (const r of rooms()) { const i = (r.place?.regulars || []).indexOf(name); if (i >= 0) return {name, avatar: (r.place.regularAvatars || [])[i] || ''}; } return {name}; };
  // who was in any room during the last two hours, newest rooms first (for the quiet «Дом»)
  const recentGuests = () => { const seen = new Map(); for (const r of [...rooms()].sort((a, b) => (b.place?.lastActiveAt || 0) - (a.place?.lastActiveAt || 0))) (r.place?.regulars || []).forEach((n, i) => { if (!seen.has(n) && n !== state.name.trim()) seen.set(n, {name: n, avatar: (r.place.regularAvatars || [])[i] || ''}); }); return [...seen.values()].slice(0, 8); };
  const accentOf = r => /^#[0-9a-f]{6}$/i.test(r.accent || '') ? `--ac:${r.accent};` : '';
  function scenes() {
    const list = sceneOrder(rooms()), hero = list[0], rest = list.slice(1, 7), talking = list.reduce((n, r) => n + r.participants, 0), head = headline(talking), recent = actions.recent?.() || '';
    const heroHtml = hero && hero.participants
      ? `<button type="button" class="h15-scene h15-hero" data-h15-room="${esc(hero.id)}" data-title="${esc(hero.title)}" style="--h:${nameHue(hero.title)};${accentOf(hero)}">${coverOf(hero)}<span class="h15-live">${hero.sharing ? 'идёт разговор и трансляция' : 'идёт разговор'}</span>${hero.sharing ? `<span class="h15-screen">${icon('screen')}<i>${esc((hero.people || []).find(p => p.sharing)?.name || 'Трансляция')}</i></span>` : ''}<span class="h15-scene-body"><b class="h15-title">${esc(hero.title)}</b><span class="h15-chips">${chips(hero)}</span></span><span class="h15-pill">${state.phase === 'room' && hero.id === state.roomId ? '◀ Вернуться в разговор' : '▶ Войти в разговор'}</span></button>`
      : `<div class="h15-scene h15-hero h15-quiet" style="--h:210"><span class="h15-k">никто не говорит</span><span class="h15-scene-body"><b class="h15-title">Тишина</b><span class="h15-sub">Зайди первым — остальные увидят, что ты здесь.</span>${(g => g.length ? `<span class="h15-recent" title="Были за последние два часа: ${esc(g.map(x => x.name).join(', '))}"><i>Недавно были</i><span class="h15-stack">${g.map(x => av(x, 'm')).join('')}</span></span>` : '')(recentGuests())}</span><span class="h15-acts">${recent ? `<button type="button" class="h15-pill" data-h15-room="${esc(recent)}" data-title="${esc(recent)}">▶ Вернуться в «${esc(recent)}»</button>` : ''}<button type="button" class="h15-pill ${recent ? 'h15-soft' : ''}" data-h15="create">Создать комнату</button></span></div>`;
    return `<header class="h15-head"><div><p class="h15-k">${esc(new Date().toLocaleDateString('ru', {weekday: 'long'}))} · ${esc(new Date().toLocaleTimeString('ru', {hour: '2-digit', minute: '2-digit'}))}${state.serverNotice ? ` · <span class="h15-notice">${esc(state.serverNotice)}</span>` : ''}</p><h1>${head.lead} <em>${head.em}</em></h1></div><div class="h15-tools">${canInstall() ? `<button type="button" class="h15-ghost" data-h15="install">${icon('download')}<span>Установить приложение</span></button>` : ''}<button type="button" class="h15-ghost" data-h15="join">${icon('link')}<span>Войти по адресу</span></button></div></header>
      <div class="h15-grid"><div class="h15-scenes">${heroHtml}<div class="h15-more-scenes">${rest.map(r => `<button type="button" class="h15-scene" data-h15-room="${esc(r.id)}" data-title="${esc(r.title)}" style="--h:${nameHue(r.title)};${accentOf(r)}">${coverOf(r)}<span class="${r.participants ? 'h15-live' : 'h15-k'}">${r.sharing ? 'трансляция' : r.participants ? 'говорят' : 'тихо'}${r.protected ? ' · пароль' : ''}</span><span class="h15-scene-body"><b class="h15-title">${esc(r.title)}</b>${r.participants ? `<span class="h15-stack">${(r.people || []).slice(0, 5).map(p => av(p, 'm')).join('')}${r.participants > 5 ? `<span class="h15-av m h15-n">+${r.participants - 5}</span>` : ''}</span>` : `<span class="h15-sub">${esc(placeLine(r))}</span>${(r.place?.regulars || []).length ? `<span class="h15-stack h15-faded" title="Были здесь за последние два часа: ${esc(r.place.regulars.join(', '))}">${r.place.regulars.slice(0, 5).map((n, i) => av({name: n, avatar: (r.place.regularAvatars || [])[i] || ''}, 'm')).join('')}</span>` : ''}`}</span></button>`).join('')}</div></div><aside class="h15-side">${side()}</aside></div>`;
  }
  function menu() {
    const list = sceneOrder(rooms()), live = list.filter(r => r.participants).slice(0, 4), hero = live[0], away = notices().filter(n => !n.read).slice(-5).reverse(), online = people().filter(p => p.status !== 'offline').length, recent = actions.recent?.() || '';
    const hour = new Date().getHours(), hello = hour >= 5 && hour < 12 ? 'Доброе утро' : hour >= 12 && hour < 18 ? 'Добрый день' : hour >= 18 && hour < 23 ? 'Добрый вечер' : 'Доброй ночи';
    const glow = Array.from({length: 7}, (_, i) => `<i class="h15-glow" style="left:${(i * 100 / 7).toFixed(2)}%"></i>`).join('');
    const line = (attr, title, note) => `<button type="button" ${attr}><b>${title}</b><span>${note}</span></button>`;
    return `<div class="h15-won-head"><div class="h15-won-logo">${glow}${wordmarkSvg({})}</div><p class="h15-won-hello">${esc(hello)}${state.name.trim() ? ', ' + esc(state.name.trim()) : ''}</p><div class="h15-won-chips"><span><i class="h15-led g"></i>${online} в сети</span><span><i class="h15-led ${live.length ? 'o' : ''}"></i>${live.length ? `${live.length} ${plural(live.length, 'комната говорит', 'комнаты говорят', 'комнат говорят')}` : 'сейчас тихо'}</span></div>${state.serverNotice ? `<p class="h15-won-notice"><b>Объявление</b> ${esc(state.serverNotice)}</p>` : ''}</div>
      <nav class="h15-won" aria-label="Меню">${live.map(r => line(`data-h15-room="${esc(r.id)}" data-title="${esc(r.title)}"`, esc(r.title), roomLine(r) + ' · войти')).join('')}${live.length ? '<hr>' : ''}
        ${recent && !live.some(r => r.id === recent) ? line(`data-h15-room="${esc(recent)}" data-title="${esc(recent)}"`, `Вернуться в ${esc(recent)}`, 'Где был в прошлый раз') : ''}
        ${line('data-h15="create"', 'Создать комнату', 'Новая комната')}${line('data-h15="join"', 'Войти по адресу', 'По адресу или ссылке')}${line('data-h15="rooms"', 'Все комнаты', `${list.length} на сервере`)}${line('data-h15="profile"', 'Профиль', `${esc(state.name.trim() || 'Без имени')} — имя, аватар, статус`)}${line('data-h15="sounds"', 'Саундборд', 'Звуки для комнаты')}${line('data-h15="settings"', 'Настройки', 'Звук, вид, клавиши')}${line('data-h15="server"', 'Сервер', 'Адрес и приглашение')}${(r => r.role === 'owner' || r.role === 'helper' ? line('data-h15="owner"', r.hasOwner ? 'Мой сервер' : 'Стать хозяином', 'Объявление, роли, приглашения, журнал') : '')(serverRole())}${line('data-h15="help"', 'Справка', 'Как всё устроено')}</nav>
      <aside class="h15-won-side">${hero ? `<section class="h15-vg"><h3><i class="h15-led o"></i>${esc(hero.title)}<u>${roomLine(hero)}</u></h3><div class="h15-sunk h15-vg-people">${(hero.people || []).slice(0, 6).map(p => `<span>${av(p, 'm')}<span><b>${esc(p.name)}</b><i class="h15-seg ${p.speaking ? 'is-on' : ''}"></i></span></span>`).join('') || '<p class="h15-none">Имена скрыты — комната с паролем.</p>'}</div><button type="button" class="h15-pill" data-h15-room="${esc(hero.id)}" data-title="${esc(hero.title)}">▶ Войти в разговор</button></section>` : ''}
        <section class="h15-vg"><h3>Пока тебя не было</h3><div class="h15-sunk h15-vg-list">${away.length ? away.map((n, i) => `<button type="button" class="${i ? '' : 'is-sel'}" data-h15-notice="${esc(n.id)}"><time>${clock(n.at).time}</time>${av(noticeWho(n), 'm')}<span><b>${esc(n.title)}</b><i>${esc(n.body || '')}</i></span></button>`).join('') : '<p class="h15-none">Ничего не пропущено.</p>'}</div><div class="h15-vg-foot"><span class="h15-lcd">НОВЫХ В КАНАЛАХ <b>${String(unreadChannels()).padStart(3, '0')}</b></span><button type="button" class="h15-ghost" data-h15="events">${icon('calendar')} События</button></div></section></aside>`;
  }
  function paint() {
    if (!root?.isConnected) return;
    const html = document.documentElement, isOlive = olive(), light = !isOlive && html.dataset.colorScheme === 'light', still = html.dataset.fx === 'off' || html.classList.contains('vx-economy');
    const rackHtml = rack(), mainHtml = isOlive ? menu() : scenes(), sig = rackHtml + '\u0000' + mainHtml + isOlive + light + still + rackOpen;
    if (sig === lastSig) return; lastSig = sig;
    root.className = 'h15' + (isOlive ? ' is-olive' : '') + (light ? ' is-light' : '') + (still ? ' is-still' : '') + (rackOpen ? ' rack-open' : '') + (entering ? ' is-enter' : '');
    patchMarkup(root.querySelector('.h15-tabs'), `<button type="button" class="is-on" data-h15="home">${icon('grid')}<span>${isOlive ? 'Меню' : 'Дом'}</span></button><button type="button" data-h15="rooms">${icon('users')}<span>Комнаты</span></button><button type="button" data-h15-ui="rack">${icon('chat')}<span>Каналы</span></button><button type="button" data-h15="settings">${icon('settings')}<span>Настройки</span></button>`);
    // only when it really changes: writing the same class again would wake the observer below for ever
    { const c = html.classList; if (!c.contains('vx15')) c.add('vx15'); if (c.contains('vx15-room')) c.remove('vx15-room'); if (c.contains('vx15-away')) c.remove('vx15-away'); }
    patchMarkup(root.querySelector('.h15-rack'), rackHtml);
    const mainEl = root.querySelector('.h15-main'); mainEl.className = 'h15-main ' + (isOlive ? 'h15-menu' : 'h15-home'); patchMarkup(mainEl, mainHtml); hydratePics(root);
    const wall = root.querySelector('.h15-wall'); wall.hidden = true; if (false) {   /* 15.0.1: the approved backdrop (olive-world.js) is the wall again */ const go = (left = 20) => requestAnimationFrame(() => { if (wall.isConnected && !wall.hidden && paintOliveWall(wall) === false && wall.clientWidth < 50 && left) go(left - 1); }); go(); }
  }
  function onClick(e) {
    // phone: the rack is a drawer; it closes after any choice in it or a press outside
    const host = e.currentTarget?.classList ? e.currentTarget : root;
    if (e.target.closest('[data-h15-ui="rack"]')) { host.classList.toggle('rack-open'); if (host === root) rackOpen = host.classList.contains('rack-open'); return; }
    if (host.classList.contains('rack-open') && (e.target.closest('.h15-scrim') || e.target.closest('.h15-rack button'))) { host.classList.remove('rack-open'); if (host === root) rackOpen = false; if (e.target.closest('.h15-scrim')) return; }
    const room = e.target.closest('[data-h15-room]'); if (room) { actions.enterRoom(room.dataset.h15Room, room.dataset.title || ''); return; }
    const notice = e.target.closest('[data-h15-notice]'); if (notice) { const item = notices().find(n => n.id === notice.dataset.h15Notice); if (item) actions.openNotice(item); return; }
    const hit = e.target.closest('[data-h15]'), act = hit?.dataset.h15; if (act && actions[act]) actions[act](hit);
  }
  // host: the element that holds the lobby. adopt: the channel and friend lists of the old sidebar; they stay ordinary
  // page elements (their own module keeps painting them) and show through the rack's slots.
  function mount(host, {adopt = {}} = {}) {
    shell = document.createElement('section'); shell.className = 'h15-shell';
    const shadow = shell.attachShadow({mode: 'open'});
    adoptV15(shadow, shell); shadow.innerHTML = '<section class="h15"><canvas class="h15-wall" hidden aria-hidden="true"></canvas><aside class="h15-rack" aria-label="Навигация"></aside><div class="h15-banner"><slot name="banner"></slot></div><div class="h15-main"></div><i class="h15-scrim"></i><nav class="h15-tabs" aria-label="Разделы"></nav></section>';
    root = shadow.querySelector('.h15'); root.addEventListener('click', onClick);
    for (const [name, node] of Object.entries(adopt)) if (node) { node.slot = name; shell.append(node); }
    // scenes rise once, on arrival from somewhere else — never at launch (the first screen must be there at once) and not on a mere redraw
    entering = shouldEnter(performance.now(), lastMountAt); lastMountAt = performance.now();
    if (entering) setTimeout(() => { entering = false; root?.classList.remove('is-enter'); }, 700);
    host.append(shell); lastSig = ''; paint();
    return shell;
  }
  let shell = null;
  addEventListener('resize', () => { const wall = root?.isConnected && root.querySelector('.h15-wall'); if (wall && !wall.hidden) paintOliveWall(wall); });
  new MutationObserver(() => paint()).observe(document.documentElement, {attributes: true, attributeFilter: ['data-design', 'data-color-scheme', 'data-fx', 'class']});
  return {mount, paint, el: () => root, shell: () => shell, rackHtml: (active, away) => rack(active, away), mainHtml: () => olive() ? menu() : scenes(), click: onClick};
}

import {move,modeFor} from './next/move.js';
// "Терминал" world: everything that makes the green palette feel like a retro-future wasteland
// wrist computer, not just a colour. Only active while html[data-design=terminal] (dark or light).
//  • boot screen: a VEYCO TERMLINK power-on log, once per session (skippable);
//  • the wrist-computer bar over the room: tabs СТАТ / ИНВ / ДАННЫЕ / КАРТА / РАДИО that open the
//    real VEYNELO sections, plus a status line (shelter = room, residents, signal, date and time);
//  • «Вокси», VEYNELO's own mascot (original art: a cheerful 50s-style operator in a headset,
//    thumbs up) in the lobby hero and in an empty room.
// All of it is decoration over existing controls: no new data, nothing sent anywhere.

export const MASCOT_SVG = `<svg class="vx-mascot-art" viewBox="0 0 220 260" role="img" aria-label="Вокси показывает большой палец" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">
  <path class="m-fill" d="M52 258c2-44 22-70 58-70s56 26 58 70"/>
  <path d="M92 190l18 22 18-22"/><path d="M110 212v46"/>
  <path class="m-skin" d="M96 170h28v24H96z"/>
  <ellipse class="m-skin" cx="110" cy="108" rx="54" ry="60"/>
  <path class="m-fill" d="M60 86c2-34 24-52 52-52 18 0 30 6 38 14l6-16 6 22c8 8 12 20 12 32-10-10-22-16-36-18l4-14-16 12c-14-6-32-6-46 2l-6-12-4 16c-6 2-10 6-16 14z"/>
  <path class="m-skin" d="M56 110c-10-2-14 6-12 14s8 12 14 10M164 110c10-2 14 6 12 14s-8 12-14 10"/>
  <path d="M54 104c0-46 24-78 56-78s56 32 56 78" stroke-width="7"/>
  <rect class="m-fill" x="40" y="96" width="20" height="34" rx="9"/><rect class="m-fill" x="160" y="96" width="20" height="34" rx="9"/>
  <path d="M50 130c2 22 14 34 36 36"/><circle class="m-fill" cx="90" cy="166" r="6"/>
  <path d="M76 96c6-6 16-6 22-2"/><path d="M124 92c6-4 16-4 22 2"/>
  <path d="M78 112c6 5 14 5 20 0" stroke-width="6"/>
  <ellipse class="m-eye" cx="135" cy="112" rx="8" ry="11"/><circle cx="137" cy="114" r="3" fill="currentColor" stroke="none"/>
  <path d="M108 120c-2 10-2 16 6 16"/>
  <path class="m-mouth" d="M84 142c12 18 44 20 58 0-18 4-40 4-58 0z"/><path d="M92 146c14 3 30 3 44-1" stroke-width="3"/>
  <circle cx="84" cy="136" r="5" class="m-cheek" stroke="none"/><circle cx="146" cy="136" r="5" class="m-cheek" stroke="none"/>
  <path class="m-skin" d="M160 214c-4-14 0-24 10-26l6-26c2-10 14-10 14 0l-2 20h12c10 0 12 10 8 16 4 4 4 10-2 14 2 6-2 12-8 12h-26c-6 0-10-4-12-10z"/>
  <path d="M176 196h28M174 208h30M176 220h24"/>
</svg>`;

// A skin greeting never claims that permission or a connection succeeded.
const BOOT_LINES = ['VEYCO · TERMLINK','ДОБРО ПОЖАЛОВАТЬ, ЖИТЕЛЬ'];

// «Зона» (field PDA) — its own wording, original art; nothing taken from any game.
const ZONE = {
  boot: ['КПК «ПОЛЕВОЙ»','УДАЧНОЙ ОХОТЫ, СТАЛКЕР'],
  tabs: [['map', 'Карта', 'Комнаты сервера', '#roomDirectory'], ['contacts', 'Контакты', 'Люди сервера', '#mobileMembersToggle'], ['msg', 'Сообщения', 'Чат комнаты', '#chatRail,#chatToggle'], ['inv', 'Инвентарь', 'Саундборд', '#soundboard'], ['radio', 'Радио', 'Звук и устройства', '#settings']],
  label: 'КПК',
};
const TABS = [
  ['stat', 'СТАТ', 'Профиль и оформление', '#appearanceRail,#appearance'],
  ['inv', 'ИНВ', 'Саундборд — твой инвентарь звуков', '#soundboard'],
  ['data', 'ДАННЫЕ', 'Чат комнаты', '#chatRail,#chatToggle'],
  ['map', 'КАРТА', 'Комнаты сервера', '#roomDirectory'],
  ['radio', 'РАДИО', 'Звук и устройства', '#settings']
];

export function installTerminalWorld({doc = document, storage = globalThis.sessionStorage, tone = () => {}} = {}) {
  const root = doc.documentElement;
  const theme = () => root.dataset.design;
  const zone = () => theme() === 'zone';
  const on = () => theme() === 'terminal' || zone();
  let barTheme = '', lastPip = '';
  const dark = () => root.dataset.colorScheme !== 'light';
  const hidden = () => doc.hidden || root.dataset.background === '1';
  const motion = () => !hidden() && ['full','balanced'].includes(modeFor(root));
  let clock = 0, pending = 0, cancelBoot = null;

  function boot() {
    // A brief, non-blocking overlay in the illustration. Never covers the studio or controls.
    const host=doc.querySelector('.classic-lobby:not(.connect-open) .lobby-header-main');
    if (!host || !on() || !dark() || doc.querySelector('.profile-studio-bg') || host.clientWidth < 680 || !motion()) return;
    const key = zone() ? 'voxora-pda-boot' : 'voxora-termlink-boot', lines = zone() ? ZONE.boot : BOOT_LINES;
    if(host.dataset.booted===theme())return;
    host.dataset.booted=theme();
    try { if (storage?.getItem(key)) return; storage?.setItem(key, '1'); } catch {}
    tone('theme-boot');
    const el = doc.createElement('div');
    el.className = 'vx-boot-term' + (zone() ? ' is-zone' : '');
    el.setAttribute('aria-hidden', 'true');
    const pre = doc.createElement('pre');
    pre.textContent = lines.join('\n');
    el.append(pre);
    host.append(el);
    const initial=theme();
    const done=()=>{
      doc.removeEventListener('pointerdown',end,true);doc.removeEventListener('keydown',end,true);
      el.remove();
      if(cancelBoot===cancel)cancelBoot=null;
    };
    const cancel=force=>{if(force||theme()!==initial||!dark()||!motion()||!host.isConnected){animation?.cancel();done();}};
    const end=()=>cancel(true);
    doc.addEventListener('pointerdown',end,true);doc.addEventListener('keydown',end,true);
    cancelBoot=cancel;
    const animation=move(el,'device-welcome',[
      {opacity:0,translate:'0 -4px'},{opacity:1,translate:'0 0',offset:.15},
      {opacity:1,offset:.72},{opacity:0,translate:'0 3px'}
    ],{duration:920,curve:'linear',done});
  }

  const pad = n => String(n).padStart(2, '0');
  function statusLine() {
    const room = doc.querySelector('.room-title-wrap h2,.room-heading-line h2')?.textContent?.trim() || '—';
    const people = doc.querySelectorAll('.field-person:not(.is-leaving)').length || Number(doc.querySelector('#mainVoiceChannel small')?.textContent);
    const mic = doc.querySelector('#mute');
    const muted = mic?.getAttribute('aria-pressed') === 'true';
    const d = new Date();
    const route=doc.querySelector('#roomConnectionCopy');
    const level=route?.dataset.link || '';
    const signal=route?.textContent?.trim().replace(/^Связь · (через )?/,'') || '';
    const count=people>0 ? people : '—';
    const ready=muted ? 'Выкл' : mic?.classList.contains('ptt-active') ? 'PTT' : 'Вкл';
    return `<span title="${escapeText(room)}">${zone()?'Локация':'Убежище'} <b>${escapeText(room)}</b></span><span>${zone()?'Сталкеров':'Жителей'} <b>${count}</b></span><span>Микр. <b>${mic ? ready : '—'}</b></span><span class="vx-pip-rad" title="Громкость голосов в комнате">Уровень <i><em></em></i></span>${signal?`<span class="vx-route" data-level="${escapeText(level)}">${escapeText(signal)}</span>`:''}<span class="vx-readout">${pad(d.getHours())}:${pad(d.getMinutes())}</span>`;
  }
  const escapeText = s => s.replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));

  function pipBar() {
    const host = doc.querySelector('.live-field');
    let bar = doc.querySelector('.vx-pipbar');
    // A low field has no room for the device bar and people both: the bar steps aside (case keys and wheel still work).
    if (!host || host.clientHeight < 400) { bar?.remove(); return; }
    const tabs = zone() ? ZONE.tabs : TABS;
    if (!bar || bar.parentElement !== host || barTheme !== theme()) {
      bar?.remove(); barTheme = theme();
      bar = doc.createElement('nav'); bar.className = 'vx-pipbar' + (zone() ? ' is-zone' : ''); bar.setAttribute('aria-label', zone() ? 'КПК' : 'Наручный компьютер');
      bar.innerHTML = `<div class="vx-pip-tabs">${tabs.map(([id, label, title]) => `<button type="button" data-pip="${id}" title="${title}">${label}</button>`).join('')}</div><div class="vx-pip-status"></div>`;
      bar.addEventListener('click', e => {
        const b = e.target.closest('[data-pip]'); if (!b) return;
        tone('theme-tab');
        const tab = tabs.find(t => t[0] === b.dataset.pip); const target = tab && doc.querySelector(tab[3]);
        bar.querySelectorAll('[data-pip]').forEach(x => x.classList.toggle('is-active', x === b));
        bar.dataset.litAt = String(Date.now()); lastPip = b.dataset.pip;
        bar.classList.remove('is-blink'); void bar.offsetWidth; bar.classList.add('is-blink');
        target?.click();
      });
      host.append(bar);
    }
    // The lit tab shows what is open right now: it goes dark again when its window (or the chat) is closed.
    const lit = bar.querySelector('[data-pip].is-active');
    if (lit) {
      const chatOpen = Boolean(doc.querySelector('#chatToggle.active, .room-shell.chat-panel-open'));
      const open = ['data', 'msg'].includes(lit.dataset.pip) ? chatOpen : Boolean(doc.querySelector('.modal-bg, .profile-studio, .mobile-members-open'));
      if (!open && Date.now() - Number(bar.dataset.litAt || 0) > 700) lit.classList.remove('is-active');
    }
    const status = bar.querySelector('.vx-pip-status'), html = statusLine();
    // Serialized HTML differs for entities, causing a DOM mutation loop.
    if (status.dataset.last !== html) { status.dataset.last = html; status.innerHTML = html; }
  }

  function mascots() {
    if (zone()) { doc.querySelectorAll('.vx-mascot').forEach(el => el.remove()); return; }
    const hero = doc.querySelector('.lobby-v55 .lobby-header-main');
    if (hero && !hero.querySelector('.vx-mascot')) hero.insertAdjacentHTML('beforeend', `<div class="vx-mascot is-hero" aria-hidden="true">${MASCOT_SVG}<span class="vx-mascot-say">Хорошего эфира, житель!</span></div>`);
    const field = doc.querySelector('.live-field');
    const alone = field?.classList.contains('is-alone');
    const mark = field?.querySelector('.vx-mascot');
    if (field && alone && !mark) field.insertAdjacentHTML('beforeend', `<div class="vx-mascot is-field" aria-hidden="true">${MASCOT_SVG}<span class="vx-mascot-say">Убежище пустует. Позови друзей — кнопка «Пригласить»!</span></div>`);
    else if (mark && !alone) mark.remove();
  }

  // The PDA's working controls next to the screen: red key hangs up, green key is the microphone (in the lobby it
  // opens «Войти по адресу»), the d-pad walks the bottom strip (←/→), scrolls (↑/↓) and opens the chosen tab (centre).
  // Two LEDs on the left: green follows the voices (--room-voice), red is lit while the microphone is off.
  function stripStep(step) {
    const tabs = [...doc.querySelectorAll('#vxPdaStrip [data-strip]')]; if (!tabs.length) return;
    const at = Math.max(0, tabs.findIndex(b => b.classList.contains('is-active')));
    const next = tabs[(at + step + tabs.length) % tabs.length];
    stripActive = next.dataset.strip; tone('theme-tab'); pdaStrip(); staticFlash();
  }
  function staticFlash() {
    if (!motion() || root.dataset.fx === 'eco') return;
    doc.querySelector('.vx-pda-noise')?.remove();
    const n = doc.createElement('div'); n.className = 'vx-pda-noise'; n.setAttribute('aria-hidden', 'true'); doc.body.append(n);
    setTimeout(() => n.remove(), 380);
  }
  function pdaPress(action) {
    const room = Boolean(doc.querySelector('#leave'));
    if (action === 'hang') { if (room) { tone('theme-tab'); doc.querySelector('#leave')?.click(); } else tone('mute'); return; }
    if (action === 'call') { tone('theme-tab'); (room ? doc.querySelector('#mute') : doc.querySelector('#lobbyJoinByAddress'))?.click(); return; }
    if (action === 'left' || action === 'right') return stripStep(action === 'left' ? -1 : 1);
    if (action === 'up' || action === 'down') { tone('theme-tab'); scrollHost()?.scrollBy({top: action === 'up' ? -160 : 160, behavior: motion() ? 'smooth' : 'auto'}); return; }
    if (action === 'ok') doc.querySelector('#vxPdaStrip [data-strip].is-active')?.click();
  }
  function pdaKeys() {
    if (!zone()) { doc.getElementById('vxPdaLeds')?.remove(); doc.getElementById('vxPdaKeys')?.remove(); return; }
    if (!doc.getElementById('vxPdaKeys')) {
      const phone = color => `<svg viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/></svg>`;
      const el = doc.createElement('div'); el.id = 'vxPdaKeys'; el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Кнопки КПК');
      el.innerHTML = `<button type="button" class="vx-pda-key is-hang" data-pda="hang" title="Выйти из комнаты">${phone('#c83a32')}</button>
        <div class="vx-pda-pad">${[['up', 'Вверх'], ['left', 'Предыдущая вкладка'], ['ok', 'Открыть вкладку'], ['right', 'Следующая вкладка'], ['down', 'Вниз']].map(([id, label]) => `<button type="button" data-pda="${id}" aria-label="${label}" title="${label}"></button>`).join('')}</div>
        <button type="button" class="vx-pda-key is-call" data-pda="call" title="Микрофон">${phone('#3f9e43')}</button>`;
      el.addEventListener('click', e => { const b = e.target.closest('[data-pda]'); if (!b) return; b.classList.remove('is-hit'); void b.offsetWidth; b.classList.add('is-hit'); pdaPress(b.dataset.pda); });
      doc.body.append(el);
    }
    if (!doc.getElementById('vxPdaLeds')) {
      const l = doc.createElement('div'); l.id = 'vxPdaLeds'; l.setAttribute('aria-hidden', 'true');
      l.innerHTML = '<i class="led-red"></i><i class="led-green"></i><i class="lens"></i>'; doc.body.append(l);
    }
    const room = Boolean(doc.querySelector('#leave')), mic = doc.querySelector('#mute');
    const keys = doc.getElementById('vxPdaKeys');
    keys.classList.toggle('in-room', room);
    keys.querySelector('.is-hang').title = room ? 'Выйти из комнаты' : 'Сначала войди в комнату';
    keys.querySelector('.is-call').title = room ? 'Микрофон' : 'Войти по адресу';
    keys.querySelector('.is-call').setAttribute('aria-label', room ? 'Микрофон' : 'Войти по адресу');
    keys.querySelector('.is-hang').setAttribute('aria-label', room ? 'Выйти из комнаты' : 'Выйти (нет комнаты)');
    const micOff = room && Boolean(mic?.classList.contains('danger'));
    doc.getElementById('vxPdaLeds').classList.toggle('mic-off', micOff);
    keys.querySelector('.is-call').classList.toggle('is-lit', room && !micOff);
  }
  // «Терминал» on a dark screen: the app sits inside a worn wrist computer (original art): a left column with a
  // needle gauge, grille and knob, and three lit round keys under the screen that really work (mic, chat, settings).
  const wristOn = () => root.dataset.design === 'terminal' && dark();
  // Case controls. Knob: screen brightness in 5 detents (remembered). Wheel: steps through the device tabs in a room,
  // scrolls the lobby elsewhere. Both turn with the mouse wheel, a vertical drag, a click or the arrow keys.
  const BRIGHT_KEY = 'voxora-wrist-bright', DIM = [.52, .38, .24, .11, 0];
  let bright = 5, wheelTurn = 0;
  try { bright = Math.min(5, Math.max(1, Number(localStorage.getItem(BRIGHT_KEY)) || 5)); } catch {}
  function setBright(value, knob = doc.querySelector('#vxWrist .vx-knob')) {
    const next = Math.min(5, Math.max(1, value));
    if (next !== bright) { bright = next; tone('theme-tab'); try { localStorage.setItem(BRIGHT_KEY, String(bright)); } catch {} }
    root.style.setProperty('--wrist-dim', String(DIM[bright - 1]));
    if (!knob) return;
    knob.style.setProperty('--turn', `${-120 + (bright - 1) * 60}deg`);
    knob.setAttribute('aria-valuenow', String(bright)); knob.setAttribute('aria-valuetext', `Яркость ${bright} из 5`);
    knob.closest('.vx-knob-wrap')?.querySelectorAll('.vx-knob-scale b').forEach((b, i) => b.classList.toggle('is-on', i < bright));
  }
  function scrollHost() {
    for (let n = doc.querySelector('.lobby-discovery-panel, #app main, #app'); n && n !== doc.body; n = n.parentElement) {
      const s = getComputedStyle(n); if (/(auto|scroll)/.test(s.overflowY) && n.scrollHeight > n.clientHeight + 4) return n;
    }
    return doc.scrollingElement;
  }
  function turnWheel(step, wheel = doc.querySelector('#vxWrist .vx-wheel')) {
    wheelTurn += step; wheel?.style.setProperty('--roll', `${wheelTurn * 6}px`);
    const tabs = [...doc.querySelectorAll('.vx-pipbar [data-pip]')];
    if (tabs.length) {
      // The wheel continues from the tab used last, whether or not its window is still open.
      const at = tabs.findIndex(b => b.dataset.pip === lastPip);
      const next = tabs[((at < 0 ? (step > 0 ? -1 : 0) : at) + step + tabs.length) % tabs.length];
      next.click(); wheel?.setAttribute('aria-valuetext', next.textContent.trim());
    } else { tone('theme-tab'); scrollHost()?.scrollBy({top: step * 140, behavior: motion() ? 'smooth' : 'auto'}); }
  }
  // Mouse wheel, vertical drag (one step per 18 px), click and keys on one control.
  function turnable(el, onStep, onClick = () => onStep(1)) {
    let drag = null, wheelAcc = 0;
    el.addEventListener('wheel', e => { e.preventDefault(); wheelAcc += e.deltaY; if (Math.abs(wheelAcc) >= 40) { onStep(wheelAcc < 0 ? 1 : -1); wheelAcc = 0; } }, {passive: false});
    el.addEventListener('pointerdown', e => { drag = {y: e.clientY, moved: false}; el.setPointerCapture?.(e.pointerId); el.classList.add('is-grabbed'); });
    el.addEventListener('pointermove', e => { if (!drag) return; const dy = drag.y - e.clientY; if (Math.abs(dy) >= 18) { onStep(dy > 0 ? 1 : -1); drag.y = e.clientY; drag.moved = true; } });
    const up = () => { if (drag && !drag.moved) onClick(); drag = null; el.classList.remove('is-grabbed'); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', () => { drag = null; el.classList.remove('is-grabbed'); });
    el.addEventListener('keydown', e => {
      const step = {ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 1, PageDown: -1}[e.key];
      if (step) { e.preventDefault(); onStep(step); }
    });
  }
  function wireWrist(w) {
    const knob = w.querySelector('.vx-knob'), wheel = w.querySelector('.vx-wheel');
    // A click on the knob steps up and wraps from the brightest back to the dimmest; a click on the wheel = next tab.
    turnable(knob, step => setBright(bright + step), () => setBright(bright === 5 ? 1 : bright + 1));
    knob.addEventListener('keydown', e => { if (e.key === 'Home') setBright(1); if (e.key === 'End') setBright(5); });
    turnable(wheel, step => turnWheel(-step, wheel), () => turnWheel(1, wheel));
    w.querySelectorAll('.vx-screw').forEach(s => { let a = 35; s.addEventListener('click', () => { a += 45; s.style.setProperty('--screw', `${a}deg`); }); });
    setBright(bright, knob);
  }
  function wrist() {
    const want = wristOn(), el = doc.getElementById('vxWrist');
    root.classList.toggle('vx-wrist', want);
    if (!want) { el?.remove(); doc.getElementById('vxWristKeys')?.remove(); doc.getElementById('vxScreenDim')?.remove(); return; }
    if (!el) {
      const w = doc.createElement('div'); w.id = 'vxWrist';
      // Gauge: 11 ticks over 220°, a red zone at the loud end; the needle follows --room-voice (set by live-field.js).
      const ticks = Array.from({length: 11}, (_, i) => `<line x1="50" y1="12" x2="50" y2="${i % 5 ? 18 : 22}" transform="rotate(${-110 + i * 22} 50 50)"/>`).join('');
      const pt = (d, r) => [50 + r * Math.sin(d * Math.PI / 180), 50 - r * Math.cos(d * Math.PI / 180)].map(n => n.toFixed(2)).join(' ');
      w.innerHTML = `<div class="vx-wrist-col">
        <div class="vx-gauge" aria-hidden="true"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" class="rim"/><circle cx="50" cy="50" r="40" class="face"/><path d="M${pt(66, 33)} A33 33 0 0 1 ${pt(110, 33)} L${pt(110, 27)} A27 27 0 0 0 ${pt(66, 27)}Z" class="red"/>${ticks}<text x="50" y="37" class="unit">ГОЛОС</text><text x="50" y="72">×10</text><g class="needle"><line x1="50" y1="57" x2="50" y2="15"/></g><circle cx="50" cy="50" r="4.5" class="hub"/></svg><i class="glass"></i></div>
        <div class="vx-grille" aria-hidden="true"><i class="vx-cone"></i></div>
        <div class="vx-plate" aria-hidden="true"><i class="vx-led"></i>VEYCO · M-7</div>
        <div class="vx-knob-wrap"><div class="vx-knob" role="slider" tabindex="0" aria-label="Яркость экрана" aria-valuemin="1" aria-valuemax="5" title="Яркость экрана: колёсико мыши, перетаскивание или стрелки"><i></i></div><span class="vx-knob-scale" aria-hidden="true">${'<b></b>'.repeat(5)}</span><small aria-hidden="true">ЯРКОСТЬ</small></div></div>
        <div class="vx-wheel" role="slider" tabindex="0" aria-label="Колесо прибора" aria-valuemin="1" title="Колесо: вкладки прибора в комнате, прокрутка в лобби"></div><div class="vx-vents" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div><div class="vx-underslats" aria-hidden="true"></div>
        <i class="vx-screw s1"></i><i class="vx-screw s2"></i><i class="vx-screw s3"></i><i class="vx-screw s4"></i>`;
      doc.body.append(w);
      wireWrist(w);
    }
    if (!doc.getElementById('vxScreenDim')) { const d = doc.createElement('div'); d.id = 'vxScreenDim'; d.setAttribute('aria-hidden', 'true'); doc.body.append(d); }
    if (!doc.getElementById('vxWristKeys')) {
      const k = doc.createElement('div'); k.id = 'vxWristKeys';
      k.innerHTML = [['mic', 'МИКР', '#mute', 'Микрофон'], ['chat', 'ЧАТ', '#chatToggle', 'Чат'], ['set', 'НАСТР', '#settings,#lobbySettings', 'Настройки']]
        .map(([id, label, target, aria]) => `<button type="button" data-wrist="${id}" data-target="${target}" aria-label="${aria}"><b>${label}</b><i></i></button>`).join('');
      k.addEventListener('click', e => {
        const b = e.target.closest('[data-wrist]'); if (!b) return;
        const target = doc.querySelector(b.dataset.target);
        if (target) { tone('theme-tab'); target.click(); } else tone('mute');
      });
      doc.body.append(k);
    }
    // The first key glows while the microphone is on, the second while the chat is open.
    const keys = doc.getElementById('vxWristKeys');
    const mic = doc.querySelector('#mute'), chat = doc.querySelector('#chatToggle');
    keys?.querySelector('[data-wrist=mic]')?.classList.toggle('is-lit', Boolean(mic && !mic.classList.contains('danger')));
    keys?.querySelector('[data-wrist=chat]')?.classList.toggle('is-lit', Boolean(chat?.classList.contains('active')));
    keys?.querySelector('[data-wrist=set]')?.classList.toggle('is-lit', Boolean(doc.querySelector('.settings-modal-v55')));
    keys?.classList.toggle('is-idle', !doc.querySelector('#leave'));
    const chatUnread = unreadOf('Чат'); if (chatUnread > (seenUnread.get('wrist-chat') || 0)) incoming('Чат'); seenUnread.set('wrist-chat', chatUnread);
    keys?.querySelector('[data-wrist=chat]')?.classList.toggle('has-unread', chatUnread > 0);
  }
  // «Зона»: the PDA's bottom strip on every screen — «▪ Комнаты // ▪ Каналы // …» with the active tab in orange and a
  // clock box on the right. Tabs are real shortcuts; only the ones that exist on the current screen are shown.
  const STRIP = {
    lobby: [['Комнаты', '.lobby-discovery-panel'], ['Каналы', '[data-channel-open]'], ['Друзья', '[data-friends-nav]'], ['Сервер', '#lobbyServerRail'], ['Настройки', '#lobbySettings'], ['Справка', '#lobbyHow']],
    room: [['Круг', '#vnViews [data-option=field]'], ['Чат', '#chatToggle'], ['Контакты', '#mobileMembersToggle'], ['Звуки', '#soundboard'], ['Настройки', '#settings']]
  };
  let stripActive = '';
  // Unread counters shown on the strip (and used by the wrist «ЧАТ» key): chat of the room, channels, friends.
  const unreadOf = name => {
    if (name === 'Чат') return Number(doc.querySelector('[data-chat-badge]:not([hidden])')?.textContent) || 0;
    if (name === 'Каналы') return doc.querySelectorAll('[data-channels-nav] .channel-link.is-unread').length;
    if (name === 'Друзья' || name === 'Контакты') return doc.querySelectorAll('[data-friends-nav] .friend-link.is-unread').length + doc.querySelectorAll('[data-friends-nav] .friend-request').length;
    return 0;
  };
  const seenUnread = new Map();
  // Something new arrived: the tab blinks three times and the green LED flickers (finite animations only).
  function incoming(name) {
    const leds = doc.getElementById('vxPdaLeds'); if (leds) { leds.classList.remove('is-msg'); void leds.offsetWidth; leds.classList.add('is-msg'); setTimeout(() => leds.classList.remove('is-msg'), 1300); }
    const key = doc.querySelector('#vxWristKeys [data-wrist=chat]'); if (key && name === 'Чат') { key.classList.remove('is-new'); void key.offsetWidth; key.classList.add('is-new'); setTimeout(() => key.classList.remove('is-new'), 1300); }
  }
  function pdaStrip() {
    // Below 981 px the room switches to the phone layout with its own bottom bar: no strip there.
    const want = zone() && innerWidth > 980 && innerHeight >= 430; let el = doc.getElementById('vxPdaStrip');
    root.classList.toggle('vx-pda-strip', want);
    if (!want) { el?.remove(); return; }
    const where = doc.querySelector('#leave') ? 'room' : 'lobby';
    const tabs = STRIP[where].filter(([, sel]) => doc.querySelector(sel));
    if (!el) {
      el = doc.createElement('nav'); el.id = 'vxPdaStrip'; el.setAttribute('aria-label', 'КПК');
      el.addEventListener('click', e => {
        const b = e.target.closest('[data-strip]'); if (!b) return;
        stripActive = b.dataset.strip; tone('theme-tab'); staticFlash();
        const target = doc.querySelector(b.dataset.target);
        if (target) { if (target.matches('button,a,[role=button]')) target.click(); else target.scrollIntoView({block: 'start', behavior: motion() ? 'smooth' : 'auto'}); }
        pdaStrip();
      });
      doc.body.append(el);
    }
    if (!tabs.some(([n]) => n === stripActive)) stripActive = tabs[0]?.[0] || '';
    const now = new Date(), pad = n => String(n).padStart(2, '0');
    const clockText = `${pad(now.getHours())}<b class="colon">:</b>${pad(now.getMinutes())}&nbsp; ${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`;
    const fresh = new Set();
    for (const [name] of tabs) { const n = unreadOf(name), before = seenUnread.get(name) || 0; if (n > before) fresh.add(name); seenUnread.set(name, n); }
    const html = `<div class="vx-strip-tabs">${tabs.map(([name, sel], i) => { const n = seenUnread.get(name) || 0; return `${i ? '<span class="sep">//</span>' : ''}<button type="button" data-strip="${name}" data-target="${sel}" class="${name === stripActive ? 'is-active' : ''}${n ? ' has-unread' : ''}"><i></i>${name}${n ? `<em class="vx-strip-count" aria-label="Новых: ${n}">${Math.min(99, n)}</em>` : ''}</button>`; }).join('')}</div><div class="vx-strip-clock">${clockText}</div>`;
    if (el.dataset.html !== html) {
      const focused = el.contains(doc.activeElement) ? doc.activeElement.dataset.strip : '';
      el.dataset.html = html; el.innerHTML = html;
      if(focused) Array.from(el.querySelectorAll('[data-strip]')).find(b=>b.dataset.strip===focused)?.focus({preventScroll:true});
    }
    for (const name of fresh) { el.querySelector(`[data-strip="${name}"]`)?.classList.add('is-new'); incoming(name); }
  }
  function cleanup() { doc.querySelectorAll('.vx-pipbar,.vx-mascot').forEach(el => el.remove()); }

  // Entering a room: a round, toothed shelter door rolls aside (original art, dark tube only).
  let inRoom = false;
  function shelterDoor() {
    const now = Boolean(doc.querySelector('#leave'));
    if (now && !inRoom && zone() && motion()) {
      const room = doc.querySelector('.room-title-wrap h2,.room-heading-line h2')?.textContent?.trim() || '';
      const el = doc.createElement('div'); el.className = 'vx-zone-enter'; el.setAttribute('aria-hidden', 'true');
      el.innerHTML = `<small>ВХОД В ЛОКАЦИЮ</small><b>${escapeText(room.toUpperCase())}</b>`;
      doc.body.append(el); setTimeout(() => el.remove(), 650); tone('theme-geiger');
    } else if (now && !inRoom && !zone() && dark() && motion()) {
      tone('theme-door');
      const el = doc.createElement('div'); el.className = 'vx-door'; el.setAttribute('aria-hidden', 'true');
      const teeth = Array.from({length: 18}, (_, i) => `<rect x="96" y="2" width="8" height="16" rx="2" transform="rotate(${i * 20} 100 100)"/>`).join('');
      el.innerHTML = `<svg viewBox="0 0 200 200"><g class="vx-door-wheel">${teeth}<circle cx="100" cy="100" r="84"/><circle cx="100" cy="100" r="62" class="ring"/><circle cx="100" cy="100" r="18" class="hub"/>${[0, 60, 120].map(a => `<rect x="94" y="30" width="12" height="140" rx="4" class="bolt" transform="rotate(${a} 100 100)"/>`).join('')}<text x="100" y="152" text-anchor="middle">VOX-01</text></g></svg><span>ШЛЮЗ ОТКРЫТ</span>`;
      doc.body.append(el); setTimeout(() => el.remove(), 400);
    }
    inRoom = now;
  }
  // Keep the complete title accessible. Clip the paint only, with no relayout.
  function typeTitles(node) {
    if (!on() || !motion()) return;
    node.querySelectorAll?.(':is(.modal,.profile-studio) :is(h2,h3)').forEach(h => {
      if (h.dataset.typed || h.children.length || !h.textContent.trim()) return;
      h.dataset.typed = '1';
      move(h,'device-title',[{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0 0% 0 0)'}],
           {kind:'menu',curve:'steps('+Math.min(h.textContent.length,18)+', end)'});
    });
  }
  // Quiet key clicks while typing (terminal only; off with interface sounds or "animations off").
  let clickCtx = null;
  doc.addEventListener('keydown', e => {
    if (!on() || !motion() || e.repeat || e.ctrlKey || e.metaKey || e.key.length !== 1 && e.key !== 'Backspace' && e.key !== 'Enter') return;
    if (!['INPUT', 'TEXTAREA'].includes(e.target?.tagName) || e.target?.type==='password') return;
    try { if (localStorage.getItem('voxora-term-clicks') === 'off') return; } catch {}
    try {
      clickCtx ||= new AudioContext(); const t = clickCtx.currentTime, o = clickCtx.createOscillator(), g = clickCtx.createGain();
      const pda = zone(); o.type = pda ? 'sine' : 'square'; o.frequency.value = pda ? 2490 : 1800 + Math.random() * 600; g.gain.setValueAtTime(pda ? .03 : .018, t); g.gain.exponentialRampToValueAtTime(.0001, t + .025);
      o.connect(g).connect(clickCtx.destination); o.start(t); o.stop(t + .03);
    } catch {}
  }, true);

  // «Олива»: menu entries answer the pointer with a quiet tick, like an old game's main menu.
  const MENU_ITEMS = '.lobby-primary-actions button,.v55-sidebar nav>button,.v55-sidebar-links button,.andu-channel,.channel-link,.friend-link,.directory-filters>button,[data-settings-tab],.settings-tabs button';
  let hovered = null, hoverAt = 0;
  doc.addEventListener('pointerover', e => {
    if (theme() !== 'olive' || e.pointerType === 'touch') return;
    const item = e.target.closest?.(MENU_ITEMS); if (!item || item === hovered) return; hovered = item;
    const now = performance.now(); if (now - hoverAt < 70) return; hoverAt = now; tone('theme-hover');
  }, {passive: true});
  doc.addEventListener('pointerout', e => { if (hovered && !hovered.contains(e.relatedTarget)) hovered = null; }, {passive: true});
  doc.addEventListener('click', e => { if (theme() === 'olive' && e.target.closest?.(MENU_ITEMS)) tone('theme-select'); }, true);
  // Windows opening and closing sweep up and down, like entering and leaving a sub-menu.
  new MutationObserver(records => {
    if (theme() !== 'olive') return;
    for (const r of records) {
      if ([...r.addedNodes].some(n => n.classList?.contains('modal-bg'))) { tone('theme-menu-up'); return; }
      if ([...r.removedNodes].some(n => n.classList?.contains('modal-bg'))) { tone('theme-menu-down'); return; }
    }
  }).observe(doc.body, {childList: true});

  function silence(){
    if(clickCtx){clickCtx.close().catch(()=>{});clickCtx=null;}
    doc.querySelectorAll('.vx-zone-enter,.vx-door,.vx-pda-noise,.vx-case-hint').forEach(el=>el.remove());
  }
  function sync() {
    pending = 0;
    cancelBoot?.(false);
    wrist(); pdaStrip();
    if (!on()) { cleanup();pdaKeys();silence();inRoom = Boolean(doc.querySelector('#leave'));return; }
    if (!motion() && clickCtx)silence();
    boot(); pipBar(); mascots(); shelterDoor(); pdaKeys();
  }
  const schedule = () => { if (on() && !hidden() && !pending) pending = requestAnimationFrame(sync); };
  const appObserver = new MutationObserver(schedule);
  const modalObserver = new MutationObserver(records => {
    for (const r of records) {
      r.addedNodes.forEach(typeTitles);
      if ([...r.removedNodes].some(el => el.classList?.contains('profile-studio-bg'))) {
        schedule();
        caseHint();
      }
    }
  });
  // First time someone switches to a device theme: one short note about the case controls (not shown on a plain
  // start-up, only when the theme is chosen by hand; remembered per theme).
  const CASE_HINTS = {
    terminal: ['voxora-hint-wrist', 'Корпус работает: ручка слева — яркость экрана, колёсико у экрана — вкладки прибора, стрелка показывает голоса.'],
    zone: ['voxora-hint-pda', 'КПК работает: зелёная трубка — микрофон, красная — выйти, крестовина листает вкладки внизу.'],
  };
  let shownTheme = theme();
  function caseHint() {
    if (doc.querySelector('.profile-studio-bg')) {
      doc.querySelector('.vx-case-hint')?.remove();
      return;
    }
    const now = theme(); if (now === shownTheme) return; shownTheme = now;
    doc.querySelector('.vx-case-hint')?.remove();
    const hint = CASE_HINTS[now]; if (!hint || innerWidth <= 760 || (now === 'terminal' && !dark())) return;
    try { if (localStorage.getItem(hint[0])) return; localStorage.setItem(hint[0], '1'); } catch { return; }
    const el = doc.createElement('div'); el.className = 'vx-case-hint is-' + now; el.setAttribute('role', 'status');
    el.innerHTML = `<span>${hint[1]}</span><button type="button">Понятно</button>`;
    const close = () => el.remove(); el.querySelector('button').onclick = close; setTimeout(close, 14000);
    doc.body.append(el);
  }
  let active=false;
  function updateDevice(){
    clearInterval(clock);clock=0;
    const prev=active;
    active=on()&&!hidden();
    appObserver.disconnect();modalObserver.disconnect();
    if(pending){cancelAnimationFrame(pending);pending=0;}
    if(!active){
      if(!prev&&!doc.getElementById('vxPdaStrip')&&!doc.getElementById('vxWrist'))return;
      cancelBoot?.(true);silence();
      if(!on())sync();
      return;
    }
    if(!prev)inRoom=Boolean(doc.querySelector('#leave'));
    appObserver.observe(doc.getElementById('app')||doc.body,{childList:true,subtree:true,attributes:true,
      attributeFilter:['aria-expanded','aria-pressed','data-link','data-state','hidden']});
    modalObserver.observe(doc.body,{childList:true});
    schedule();caseHint();
    clock=setInterval(schedule,15000);
  }
  let lastState='';
  const refresh=()=>{
    const key=[theme(),dark(),hidden(),root.dataset.motion,root.dataset.fx].join('/');
    if(key===lastState)return;
    lastState=key;
    if(on()||active||doc.getElementById('vxPdaStrip')||doc.getElementById('vxWrist'))updateDevice();
    if(!on())shownTheme=theme();
  };
  const skinObserver = new MutationObserver(refresh);
  skinObserver.observe(root, {attributes: true, attributeFilter: ['data-design','data-color-scheme','data-background','data-motion','data-fx']});
  doc.addEventListener('visibilitychange',refresh);
  addEventListener('resize',schedule);
  refresh();
  return {sync, stop() {
    clearInterval(clock);cancelAnimationFrame(pending);cancelBoot?.(true);silence();cleanup();
    appObserver.disconnect();modalObserver.disconnect();skinObserver.disconnect();
    doc.removeEventListener('visibilitychange',refresh);removeEventListener('resize',schedule);
  }};
}

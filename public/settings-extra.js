// Settings window, 12.0 layout: ten sections in one order — Звук, Голос, Видео, Трансляция, Уведомления, Клавиши, Вид,
// Приложение, Сеть, О приложении (+ «Комната» for the owner). The old sections are kept and regrouped; the new ones
// (Видео, Трансляция, Клавиши, Вид, Приложение, sound profiles) are built here. Old tab ids stay valid:
// «interface» is Уведомления, «diagnostics» is Сеть.
const escHtml = v => String(v ?? '').replace(/[&<>"']/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[ch]));

export const SETTINGS_TABS = [
  ['audio', 'Звук', 'headphones'], ['voice', 'Голос', 'mic'], ['video', 'Видео', 'tv'], ['share', 'Трансляция', 'screen'],
  ['interface', 'Уведомления', 'bell'], ['keys', 'Клавиши', 'settings'], ['look', 'Вид', 'palette'], ['app', 'Приложение', 'grid'],
  ['diagnostics', 'Сеть', 'shield'], ['about', 'О приложении', 'spark'],
];
// Which sections each tab shows (CSS selectors over .settings-section).
export const SETTINGS_GROUPS = {
  room: '.room-identity-settings',
  audio: '.audio-devices,.audio-quality,.audio-profiles',
  voice: '.processing',
  video: '.video-settings',
  share: '.share-settings',
  interface: '.interface-sounds:not(.game-overlay-settings)',
  keys: '.keys-settings',
  look: '.look-settings',
  app: '.game-overlay-settings,.app-settings',   // the overlay comes first
  diagnostics: '.diagnostics',
  about: '.application-about',
};
// What «Сбросить раздел» removes for the sections added in 12.0 (merged into SETTINGS_SECTIONS of app.js).
export const EXTRA_RESET = {
  video: ['Видео', ['voxora-screen-view-low', 'voxora-screen-volume']],
  share: ['Трансляция', ['voxora-screen-options']],
  keys: ['Клавиши', ['voxora-keys', 'voxora-ptt']],
  look: ['Вид', ['voxora-performance-mode', 'voxora-theme-sounds', 'voxora-olive-motion', 'voxora-olive-scene']],
  app: ['Приложение', ['voxora-overlay', 'voxora-overlay-corner', 'voxora-overlay-speakers', 'voxora-autojoin', 'voxora-hints-12', 'voxora-hints']],
};

// Sound profiles: one press sets the voice processing for where you are. Pure, unit-tested.
export const AUDIO_PROFILES = {
  home: {title: 'Дома', hint: 'Обычная комната: шумоподавление, эхо под контролем, щелчки клавиатуры приглушены',
    keys: {'voxora-echo': '1', 'voxora-noise': '1', 'voxora-noise-gate': 'balanced', 'voxora-gain': '1', 'voxora-click-guard': '1', 'voxora-level-peers': '1', 'voxora-auto-sensitivity': '1'}},
  headphones: {title: 'Наушники', hint: 'Подавление эха выключено для разговора в наушниках',
    keys: {'voxora-echo': '0', 'voxora-noise': '1', 'voxora-noise-gate': 'balanced', 'voxora-gain': '1', 'voxora-click-guard': '0', 'voxora-level-peers': '1', 'voxora-auto-sensitivity': '1'}},
  speakers: {title: 'Колонки', hint: 'Подавление эха и сильное шумоподавление помогают при разговоре через колонки',
    keys: {'voxora-echo': '1', 'voxora-noise': '1', 'voxora-noise-gate': 'strong', 'voxora-gain': '1', 'voxora-click-guard': '1', 'voxora-level-peers': '1', 'voxora-auto-sensitivity': '1'}},
};
export function audioProfile(id) { return AUDIO_PROFILES[id] ? {...AUDIO_PROFILES[id].keys} : null; }
// Which profile the current settings equal ('' when they are the person's own mix). read: key → stored value or null.
export function currentAudioProfile(read) {
  const defaults = {'voxora-echo': '1', 'voxora-noise': '1', 'voxora-noise-gate': 'balanced', 'voxora-gain': '1', 'voxora-click-guard': '0', 'voxora-level-peers': '1', 'voxora-auto-sensitivity': '1'};
  const now = key => { const v = read(key); return v === null || v === undefined ? defaults[key] : String(v); };
  return Object.keys(AUDIO_PROFILES).find(id => Object.entries(AUDIO_PROFILES[id].keys).every(([k, v]) => now(k) === v)) || '';
}
// Search: wrap the found letters in <mark>. Works on text nodes only, never on markup. Returns how many were marked.
export function highlightText(root, query) {
  clearHighlight(root);
  const q = String(query || '').trim().toLocaleLowerCase('ru'); if (q.length < 2 || !root) return 0;
  const walker = root.ownerDocument.createTreeWalker(root, 4 /* SHOW_TEXT */), nodes = []; let n;
  while ((n = walker.nextNode())) { const p = n.parentElement; if (!p || p.closest('script,style,select,option,textarea,input,mark,svg,[hidden]')) continue; if (n.nodeValue.toLocaleLowerCase('ru').includes(q)) nodes.push(n); }
  let count = 0;
  for (const node of nodes) {
    const text = node.nodeValue, low = text.toLocaleLowerCase('ru'), frag = root.ownerDocument.createDocumentFragment(); let at = 0, i;
    while ((i = low.indexOf(q, at)) >= 0) { if (i > at) frag.append(text.slice(at, i)); const m = root.ownerDocument.createElement('mark'); m.className = 'settings-hit'; m.textContent = text.slice(i, i + q.length); frag.append(m); at = i + q.length; count++; }
    if (at < text.length) frag.append(text.slice(at));
    node.replaceWith(frag);
  }
  return count;
}
export function clearHighlight(root) { root?.querySelectorAll?.('mark.settings-hit').forEach(m => { const parent = m.parentNode; m.replaceWith(m.textContent); parent?.normalize?.(); }); }

// Defaults of the switches: a changed one is marked, so it is clear what is not as it was out of the box.
// 14.0: text size. Desktop scales the window; a browser scales the page.
export const TEXT_SCALES = [1, 1.15, 1.3];
export function textScale(raw) { const v = Number(raw); return TEXT_SCALES.includes(v) ? v : 1; }
export function applyTextScale() {
  let raw = '1'; try { raw = localStorage.getItem('voxora-text-scale') || '1'; } catch {}
  const zoom = textScale(raw);
  if (window.voxoraDesktop?.setZoom) window.voxoraDesktop.setZoom(zoom); else document.documentElement.style.zoom = zoom === 1 ? '' : String(zoom);
  return zoom;
}
export const SWITCH_DEFAULTS = {echoToggle: true, noiseToggle: true, gainToggle: true, clickGuardToggle: false, levelPeersToggle: true, autoSensitivityToggle: true, overlayToggle: false, viewLowToggle: false, autojoinToggle: false, hintsToggle: true, themeSoundsToggle: true, startSoundToggle: true, quietHoursToggle: false, enterSendToggle: true, oliveMotionToggle: true};
export const VALUE_DEFAULTS = {noiseGateMode: 'balanced', lookPerformance: 'auto', textScale: '1', oliveScene: 'menu', shareQualityDefault: '1080', shareFpsDefault: '60', sharePriorityDefault: 'detail', shareCodecDefault: 'auto', shareVolumeDefault: '100'};
export function markChanged(wrap) {
  for (const [id, def] of Object.entries(VALUE_DEFAULTS)) {
    const input = wrap.querySelector('#' + id), row = input?.closest('label') || (input && wrap.querySelector(`label[for="${id}"]`)); if (!input || !row) continue;
    const changed = String(input.value) !== def; let tag = row.querySelector('.settings-changed');
    if (changed && !tag) { tag = wrap.ownerDocument.createElement('em'); tag.className = 'settings-changed'; tag.textContent = 'изменено'; const o = [...input.options || []].find(x => x.value === def); tag.title = 'По умолчанию: ' + (o ? o.textContent : def); const span = row.querySelector('span'); if (span) span.append(tag); else if (input.parentNode === row) row.insertBefore(tag, input); else row.append(tag); } else if (!changed) tag?.remove();
  }
  for (const [id, def] of Object.entries(SWITCH_DEFAULTS)) {
    const input = wrap.querySelector('#' + id), row = input?.closest('.toggle-row,label'); if (!input || !row) continue;
    const changed = input.checked !== def; row.classList.toggle('is-changed', changed);
    let tag = row.querySelector('.settings-changed'); if (changed && !tag) { tag = wrap.ownerDocument.createElement('em'); tag.className = 'settings-changed'; tag.textContent = 'изменено'; tag.title = 'По умолчанию: ' + (def ? 'включено' : 'выключено'); (row.querySelector('b') || row).append(tag); } else if (!changed) tag?.remove();
  }
}

export function restructureSettings({wrap, content, icon = () => '', close = () => {}, selectTab = () => {}, keys = [], keyLabel = c => c, openKeys = () => {}, openAppearance = () => {}, openActivity = () => {}, openMusic = () => {}, openServer = null, mountKeys = null, codecs = [],
  scheme = () => 'dark', setScheme = () => {}, surface = () => 'glass', setSurface = () => {}, performance = () => 'auto', setPerformance = () => {}, toast = () => {}, storage = globalThis.localStorage, reload = () => location.reload(), inRoom = false} = {}) {
  const doc = wrap.ownerDocument, nav = wrap.querySelector('.settings-tabs');
  const get = k => { try { return storage.getItem(k); } catch { return null; } }, set = (k, v) => { try { storage.setItem(k, v); } catch {} };
  // ---- tabs: one order, one name each ----
  for (const b of nav.querySelectorAll('button:not([data-settings-tab])')) b.hidden = true;   // «Оформление» and «Игры» stay for the search jumps
  let after = nav.querySelector('[data-settings-tab="room"]') || nav.querySelector('.settings-search');
  for (const [id, title, ic] of SETTINGS_TABS) {
    let b = nav.querySelector(`[data-settings-tab="${id}"]`);
    if (!b) { b = doc.createElement('button'); b.type = 'button'; b.dataset.settingsTab = id; }
    b.innerHTML = icon(ic) + escHtml(title);
    after.after(b); after = b;
  }
  // ---- new sections ----
  const section = (cls, title, sub, body) => { const s = doc.createElement('section'); s.className = 'settings-section ' + cls; s.innerHTML = `<div class="setting-heading"><div><b>${escHtml(title)}</b><span>${escHtml(sub)}</span></div></div>${body}`; content.insertBefore(s, content.querySelector('.application-about') || null); return s; };
  const toggle = (id, title, hint, on) => `<label class="toggle-row"><div><b>${escHtml(title)}</b><span>${escHtml(hint)}</span></div><input id="${id}" type="checkbox" ${on ? 'checked' : ''}><i></i></label>`;
  // Звук: profiles
  const active = currentAudioProfile(get);
  const prof = section('audio-profiles', 'Профили звука', 'Один набор настроек голоса под то, где ты сейчас. Свои изменения в разделе «Голос» остаются возможны.',
    `<div class="audio-profile-list" role="group" aria-label="Профили звука">${Object.entries(AUDIO_PROFILES).map(([id, p]) => `<button type="button" data-audio-profile="${id}" aria-pressed="${active === id}"><b>${escHtml(p.title)}</b><small>${escHtml(p.hint)}</small></button>`).join('')}</div><small class="settings-note">${active ? '' : 'Сейчас — свои настройки. '}Профиль применяется сразу${inRoom ? '. Если он меняет обработку микрофона, приложение перезагрузится и звонок восстановится сам' : '. Если он меняет обработку микрофона, приложение перезагрузится'}.</small>`);
  content.querySelector('.audio-devices')?.after(prof);
  const LIVE = {'voxora-echo': '#echoToggle', 'voxora-noise': '#noiseToggle', 'voxora-gain': '#gainToggle', 'voxora-click-guard': '#clickGuardToggle', 'voxora-level-peers': '#levelPeersToggle', 'voxora-auto-sensitivity': '#autoSensitivityToggle'};
  const MIC = ['voxora-echo', 'voxora-noise', 'voxora-gain', 'voxora-noise-gate'];   // these need a fresh microphone: applied with a reload
  prof.querySelectorAll('[data-audio-profile]').forEach(b => b.onclick = () => {
    const keysOf = audioProfile(b.dataset.audioProfile), title = AUDIO_PROFILES[b.dataset.audioProfile].title;
    const differs = k => { const el = LIVE[k] && content.querySelector(LIVE[k]); return el ? el.checked !== (keysOf[k] === '1') : (get(k) ?? 'balanced') !== keysOf[k]; };
    const restart = MIC.some(differs), missing = Object.keys(LIVE).some(k => !content.querySelector(LIVE[k]));
    if (restart || missing) { for (const [k, v] of Object.entries(keysOf)) set(k, v); set('voxora-audio-profile', b.dataset.audioProfile); toast(`Профиль «${title}» применён`, 'good'); return reload(); }
    for (const [k, sel] of Object.entries(LIVE)) { const el = content.querySelector(sel), want = keysOf[k] === '1'; if (el.checked !== want) { el.checked = want; el.dispatchEvent(new Event('change', {bubbles: true})); } }
    for (const [k, v] of Object.entries(keysOf)) set(k, v); set('voxora-audio-profile', b.dataset.audioProfile);
    const gate = content.querySelector('#noiseGateMode'); if (gate) gate.value = keysOf['voxora-noise-gate'];
    prof.querySelectorAll('[data-audio-profile]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    markChanged(wrap); toast(`Профиль «${title}» применён — без перезагрузки`, 'good');
  });
  // Видео
  const video = section('video-settings', 'Видео', 'Как ты смотришь чужие трансляции.',
    toggle('viewLowToggle', 'Экономия трафика при просмотре', 'Трансляции сразу открываются в половинном разрешении. Остальным зрителям — без изменений.', get('voxora-screen-view-low') === '1') +
    `<label class="settings-range"><span>Громкость трансляций <output>${Math.round(Number(get('voxora-screen-volume') ?? 100) || 0)}%</output></span><input id="shareVolumeDefault" type="range" min="0" max="100" value="${Math.round(Number(get('voxora-screen-volume') ?? 100) || 0)}"></label>`);
  video.insertAdjacentHTML('beforeend', '<ul class="settings-facts"><li><b>Качество одной трансляции</b> меняется кнопкой качества прямо на ней — на этот раз и только у тебя.</li><li><b>Во весь экран</b> — двойной щелчок по трансляции, выход — Esc.</li><li><b>Отдельное окно поверх других</b> — кнопка «вынести» на трансляции.</li></ul>');
  video.querySelector('#viewLowToggle').onchange = e => { set('voxora-screen-view-low', e.target.checked ? '1' : '0'); markChanged(wrap); };
  video.querySelector('#shareVolumeDefault').oninput = e => { set('voxora-screen-volume', e.target.value); e.target.closest('label').querySelector('output').textContent = e.target.value + '%'; };
  // Трансляция
  let saved = {}; try { saved = JSON.parse(get('voxora-screen-options') || '{}') || {}; } catch {}
  const opt = (v, t, cur) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${t}</option>`;
  const share = section('share-settings', 'Трансляция', 'С чего начинается твоя трансляция экрана. В окне запуска это можно поменять на один раз.',
    `<div class="settings-grid"><label class="setting-label">Разрешение<select id="shareQualityDefault">${[[480, '480p · экономия'], [720, '720p'], [1080, '1080p'], [1440, '1440p (2K)'], [2160, '4K']].map(([v, t]) => opt(v, t, saved.quality || 1080)).join('')}</select></label>
     <label class="setting-label">Кадров в секунду<select id="shareFpsDefault">${[[30, '30'], [60, '60'], [120, '120 (если даст источник)']].map(([v, t]) => opt(v, t, saved.fps || 60)).join('')}</select></label>
     <label class="setting-label">Приоритет<select id="sharePriorityDefault">${[['detail', 'Чёткость · текст'], ['motion', 'Плавность · игры и видео']].map(([v, t]) => opt(v, t, saved.priority || 'detail')).join('')}</select></label>
     ${codecs.length ? `<label class="setting-label">Способ сжатия<select id="shareCodecDefault">${codecs.map(([v, t]) => opt(v, t, saved.codec || 'auto')).join('')}</select></label>` : ''}</div>
     <p class="settings-note" data-share-summary></p>
     <ul class="settings-facts"><li><b>Разрешение</b> — чем выше, тем чётче и тем больше нужно интернета. Если сеть не тянет, VEYNELO сама опустит его на ступень и вернёт обратно.</li><li><b>Кадры</b> — 30 хватает для работы и текста, 60 — для игр.</li><li><b>Приоритет</b> — что беречь при плохой сети: резкость букв или плавность движения.</li><li><b>Способ сжатия</b> — «Авто» подходит почти всегда; менять стоит, если у зрителей чёрный экран или рывки.</li></ul>`);
  const shareSummary = () => { const q = share.querySelector('#shareQualityDefault'), f = share.querySelector('#shareFpsDefault'), p = share.querySelector('#sharePriorityDefault'); share.querySelector('[data-share-summary]').textContent = `Следующая трансляция начнётся так: ${q.selectedOptions[0].textContent}, ${f.value} кадров в секунду, ${p.value === 'detail' ? 'чёткость важнее' : 'плавность важнее'}.`; };
  shareSummary();
  const saveShare = () => { set('voxora-screen-options', JSON.stringify({...saved, quality: Number(share.querySelector('#shareQualityDefault').value), fps: Number(share.querySelector('#shareFpsDefault').value), priority: share.querySelector('#sharePriorityDefault').value, codec: share.querySelector('#shareCodecDefault')?.value || saved.codec || 'auto'})); shareSummary(); markChanged(wrap); toast('Настройки трансляции сохранены — применятся к следующей', 'good'); };
  share.querySelectorAll('select').forEach(s => s.onchange = saveShare);
  // Клавиши
  const keysSection = section('keys-settings', 'Клавиши', 'Работают, пока открыто окно VEYNELO и курсор не в поле ввода.',
    mountKeys ? '<p class="settings-note">Нажми на клавишу в списке, затем на новую. Если она занята — действия поменяются клавишами. Esc — отмена.</p><div class="settings-keys settings-keys-edit"></div>'
      : `<ul class="settings-keys">${keys.map(([title, code]) => `<li><span>${escHtml(title)}</span><kbd>${escHtml(keyLabel(code))}</kbd></li>`).join('')}</ul><div class="settings-actions"><button type="button" class="secondary-button" id="settingsEditKeys">Изменить клавиши</button></div>`);
  if (mountKeys) mountKeys(keysSection.querySelector('.settings-keys-edit'));
  else keysSection.querySelector('#settingsEditKeys').onclick = () => { close(); openKeys(); };
  // Вид
  // 14.0 Ж3: «Не беспокоить» по расписанию
  const quiet = section('interface-sounds quiet-hours', 'Тихие часы', 'Каждый день в это время сигналы и обычные уведомления молчат — как при статусе «Не беспокоить». Статус при этом не меняется.',
    `${toggle('quietHoursToggle', 'Включить тихие часы', 'Удобно на ночь или на время работы.', get('voxora-quiet-on') === '1')}<div class="quiet-hours-row"><label>С <input type="time" id="quietFrom" value="${escHtml(get('voxora-quiet-from') || '23:00')}"></label><label>до <input type="time" id="quietTo" value="${escHtml(get('voxora-quiet-to') || '08:00')}"></label></div>`);
  if (quiet) { quiet.querySelector('#quietHoursToggle').onchange = e => { set('voxora-quiet-on', e.target.checked ? '1' : '0'); markChanged(wrap); };
    for (const [id, key] of [['quietFrom', 'voxora-quiet-from'], ['quietTo', 'voxora-quiet-to']]) quiet.querySelector('#' + id).onchange = e => { if (/^\d\d:\d\d$/.test(e.target.value)) set(key, e.target.value); }; }
  if (!window.voxoraDesktop) {
    const push = section('interface-sounds push-settings', 'Уведомления при закрытой странице',
      'Личные сообщения, звонки, упоминания и вход друзей в открытые комнаты.',
      '<p class="settings-note" data-push-note>Проверяю…</p><div class="device-actions"><button type="button" class="secondary-button" data-push-toggle hidden></button><button type="button" class="secondary-button" data-push-test hidden>Прислать пробное</button></div>');
    if (push) import('/push15.js').then(m => m.mountPushSettings(push, toast)).catch(() => {
      push.querySelector('[data-push-note]').textContent = 'Не удалось загрузить настройки уведомлений.';
    });
  }
  const look = section('look-settings', 'Вид', 'Тема, цвета и плавность. Дополнительные акценты — в окне «Оформление».',
    `<span class="setting-label">Тема</span><div class="settings-choice look-surfaces" role="group" aria-label="Тема">${[
      ['glass', 'VEYNELO', 'Обсидиан и тёплый янтарь'],
      ['midnight', 'Полночь', 'Глубокий холодный синий'],
      ['oled', 'OLED', 'Чистый чёрный фон'],
      ['graphite', 'Графит', 'Сдержанная студия'],
      ['aurora', 'Аврора', 'Изумрудный акцент'],
      ['olive', 'Олива', 'Меню классической игры'],
    ].map(([v, t, d]) => `<button type="button" data-look-surface="${v}" aria-pressed="${surface() === v}"><i class="look-swatch look-${v}" aria-hidden="true"><s></s><b></b><em></em></i><b>${t}</b><small>${d}</small></button>`).join('')}</div>
     <span class="setting-label" data-scheme-part>Тёмная или светлая</span><div class="settings-choice" role="group" aria-label="Тёмная или светлая тема" data-scheme-part>${[['dark', 'Тёмная'], ['light', 'Светлая'], ['system', 'Как в системе']].map(([v, t]) => `<button type="button" data-look-scheme="${v}" aria-pressed="${scheme() === v}">${t}</button>`).join('')}</div>
     <p class="settings-note" data-scheme-olive hidden>У «Оливы» один вид — тёмный.</p>
     <label class="setting-label" for="lookPerformance">Плавность и эффекты</label><select id="lookPerformance">${[['auto', 'Авто — по мощности компьютера'], ['full', 'Полные эффекты'], ['balanced', 'Сбалансированно'], ['eco', 'Экономно — без лишнего движения']].map(([v, t]) => opt(v, t, performance())).join('')}</select>
     <label class="setting-label" for="textScale">Размер текста и кнопок</label><select id="textScale">${[['1', 'Обычный — 100 %'], ['1.15', 'Крупнее — 115 %'], ['1.3', 'Крупный — 130 %']].map(([v, t]) => opt(v, t, get('voxora-text-scale') || '1')).join('')}</select>
     ${toggle('enterSendToggle', 'Отправлять сообщение по Enter', 'Включено: Enter отправляет, Shift+Enter — новая строка. Выключено: Enter — новая строка, отправка по Ctrl+Enter.', get('voxora-enter-send') !== 'ctrl')}
     ${toggle('themeSoundsToggle', 'Звуки темы', 'Щелчки меню, открытие окон и запуск темы в «Терминале», «Зоне» и «Оливе». Сигналы о людях и сообщениях это не трогает.', get('voxora-theme-sounds') !== '0')}
      ${toggle('startSoundToggle', 'Звук запуска', 'Короткий звук, когда приложение открылось. В «Терминале», «Зоне» и «Оливе» — звук запуска темы.', get('voxora-start-sound') !== '0')}
    ${toggle('oliveMotionToggle', 'Движение фона', 'Фон «Оливы» медленно движется. Выключи — останется неподвижная картинка.', get('voxora-olive-motion') !== '0')}
    <p class="settings-note settings-usage" data-usage hidden></p>
    <label class="setting-label" for="oliveScene">Фон «Оливы»</label><select id="oliveScene">${[['menu', 'Меню — чёрный фон, серый знак, как в старой игре'], ['hall', 'Зал — колонны идут навстречу'], ['skyline', 'Горизонт — силуэты на закате'], ['haze', 'Дымка — тёплый туман и искры']].map(([v, t]) => opt(v, t, get('voxora-olive-scene') || 'menu')).join('')}</select>
    <div class="settings-actions"><button type="button" class="secondary-button" id="settingsOpenLook">Тема, фон, аватар и рамка…</button></div>`);
  look.querySelectorAll('[data-look-scheme]').forEach(b => b.onclick = () => { setScheme(b.dataset.lookScheme); look.querySelectorAll('[data-look-scheme]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); });
  const schemeParts = () => { const isOlive = surface() === 'olive'; look.querySelectorAll('[data-scheme-part]').forEach(e => { e.hidden = isOlive; }); const note = look.querySelector('[data-scheme-olive]'); if (note) note.hidden = !isOlive; }; schemeParts();
  look.querySelectorAll('[data-look-surface]').forEach(b => b.onclick = () => { setSurface(b.dataset.lookSurface); look.querySelectorAll('[data-look-surface]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); schemeParts(); });
  look.querySelector('#lookPerformance').onchange = e => setPerformance(e.target.value);
  look.querySelector('#enterSendToggle').onchange = e => { set('voxora-enter-send', e.target.checked ? 'enter' : 'ctrl'); markChanged(wrap); };
  look.querySelector('#startSoundToggle').onchange = e => { set('voxora-start-sound', e.target.checked ? '1' : '0'); markChanged(wrap); };
  look.querySelector('#textScale').onchange = e => { set('voxora-text-scale', e.target.value); applyTextScale(); markChanged(wrap); };
  look.querySelector('#themeSoundsToggle').onchange = e => { set('voxora-theme-sounds', e.target.checked ? '1' : '0'); markChanged(wrap); };
  look.querySelector('#oliveMotionToggle').onchange = e => { set('voxora-olive-motion', e.target.checked ? '1' : '0'); dispatchEvent(new Event('voxora-olive-motion')); markChanged(wrap); };
  // What the app costs right now: the person sees it without the task manager.
  { const line = look.querySelector('[data-usage]'), bridge = globalThis.voxoraDesktop;
    if (line && bridge?.usage) { line.hidden = false; line.textContent = 'Сейчас VEYNELO занимает: считаю…';
      const tick = async () => { if (!line.isConnected) return clearInterval(timer); const u = await bridge.usage().catch(() => null); if (!u) return;
        line.textContent = `Сейчас VEYNELO занимает: процессор ${u.cpu < 0.1 ? 'меньше 0,1' : u.cpu.toFixed(1).replace('.', ',')}% · память ${u.memMb} МБ (все части приложения вместе). Окно настроек открыто — поэтому чуть больше, чем в покое.`; };
      const timer = setInterval(tick, 2000); tick(); } }
  look.querySelector('#oliveScene').onchange = e => { set('voxora-olive-scene', e.target.value); dispatchEvent(new Event('voxora-olive-motion')); markChanged(wrap); };
  look.querySelector('#settingsOpenLook').onclick = () => { close(); openAppearance('interface'); };
  // Приложение
  const appSection = section('app-settings', 'Приложение', 'Запуск, сервер и то, что вокруг разговора.',
    toggle('autojoinToggle', 'Входить в последнюю комнату при запуске', 'Через три секунды после запуска. Вход можно отменить.', get('voxora-autojoin') === '1') +
    `<div class="settings-actions">${openServer ? '<button type="button" class="secondary-button" id="settingsOpenServer">Серверы, трей и автозапуск…</button>' : ''}<button type="button" class="secondary-button" id="settingsOpenActivity">Игровая активность…</button><button type="button" class="secondary-button" id="settingsOpenMusic">Музыкальная активность…</button><button type="button" class="secondary-button" id="settingsHintsAgain">Показать подсказки заново</button></div>`);
  appSection.querySelector('#settingsOpenServer')?.addEventListener('click', () => { close(); openServer(); });
  appSection.querySelector('#settingsOpenActivity').onclick = () => { close(); openActivity(); };
  appSection.querySelector('#settingsOpenMusic').onclick = () => { close(); openMusic(); };
  appSection.querySelector('#settingsHintsAgain').onclick = () => { try { storage.removeItem('voxora-hints-12'); } catch {} toast('Подсказки появятся снова по ходу работы', 'good'); };
  // The overlay lived in «Сигналы» before 12.0: leave a signpost there, and keep it first in «Приложение».
  const overlay = content.querySelector('.game-overlay-settings');
  if (overlay) {
    overlay.classList.remove('interface-sounds'); appSection.before(overlay);
    const note = doc.createElement('section'); note.className = 'settings-section interface-sounds settings-moved';
    note.innerHTML = '<p>Оверлей поверх игр теперь в разделе «Приложение».</p><button type="button" class="secondary-button" data-goto-overlay>Открыть «Приложение»</button>';
    note.querySelector('button').onclick = () => { nav.querySelector('[data-settings-tab="app"]')?.click(); overlay.scrollIntoView({block: 'start'}); content.querySelector('#overlayToggle')?.focus(); };
    content.insertBefore(note, content.querySelector('.application-about') || null);
  }
  // «Подсказки»: the one-time hints can be switched off.
  appSection.querySelector('.settings-actions').insertAdjacentHTML('beforebegin', toggle('hintsToggle', 'Подсказки по ходу работы', 'Короткие разовые подсказки о том, что легко не заметить. Во время разговора — не больше одной за сеанс.', get('voxora-hints') !== '0'));
  appSection.querySelector('#hintsToggle').onchange = e => { set('voxora-hints', e.target.checked ? '1' : '0'); markChanged(wrap); };
  // ---- defaults visible + search highlight ----
  markChanged(wrap);
  wrap.addEventListener('change', () => markChanged(wrap));
  const search = wrap.querySelector('.settings-search');
  const repaint = () => { const typed = search.value.trim(); if (typed.length < 2) { clearHighlight(content); return; } highlightText(content, typed.length > 2 ? typed.slice(0, -1) : typed); };
  search?.addEventListener('input', () => setTimeout(repaint, 0));
  nav.addEventListener('click', e => { if (e.target.closest('[data-settings-tab]')) clearHighlight(content); });
  return {tabs: SETTINGS_TABS.map(t => t[0])};
}


// The same section buttons back the compact selector and desktop navigation.
export function mountSettingsSectionPicker(nav, signal) {
  const tabs = [...nav.querySelectorAll('[data-settings-tab]')];
  const picker = nav.ownerDocument.createElement('select');
  picker.className = 'settings-section-picker';
  picker.setAttribute('aria-label', 'Раздел настроек');
  for (const button of tabs) {
    const option = nav.ownerDocument.createElement('option');
    option.value = button.dataset.settingsTab;
    option.textContent = button.textContent.trim();
    picker.append(option);
  }
  const active = () => tabs.find(button => button.classList.contains('active'));
  const layout = matchMedia('(max-width: 860px), (max-height: 480px)');
  function syncLayout() {
    const compact = layout.matches;
    const focused = nav.ownerDocument.activeElement;
    picker.hidden = !compact;
    for (const button of tabs) button.hidden = compact;
    if (compact && tabs.includes(focused)) picker.focus({preventScroll:true});
    else if (!compact && focused === picker) active()?.focus({preventScroll:true});
  }
  picker.addEventListener('change', () => tabs.find(button => button.dataset.settingsTab === picker.value)?.click());
  nav.querySelector('.settings-search').after(picker);
  layout.addEventListener('change', syncLayout, {signal});
  syncLayout();
  return picker;
}

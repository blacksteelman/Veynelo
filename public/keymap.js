// Own keys inside the window: every single-key action of a call can be moved to another key. Nothing here listens
// outside the VEYNELO window (no global hotkeys). The map is {actionId: KeyboardEvent.code}; '' = no key.
const STORE = 'voxora-keys';
const escHtml = v => String(v ?? '').replace(/[&<>"']/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[ch]));
export const KEY_ACTIONS = [
  ['mute', 'Микрофон: включить / выключить', 'KeyM'],
  ['ptt', 'Говорить по нажатию (удержание)', 'Space'],
  ['deafen', 'Наушники: не слышать / вернуть звук', 'KeyD'],
  ['chat', 'Чат комнаты: открыть / закрыть', 'KeyC'],
  ['screen', 'Трансляция экрана: начать / остановить', 'KeyE'],
  ['hand', 'Поднять / опустить руку', 'KeyH'],
  ['invite', 'Пригласить в комнату', 'KeyI'],
  ['watch', 'Смотреть вместе', 'KeyW'],
  ['soundboard', 'Саундборд', 'KeyB'],
  ['appearance', 'Оформление', 'KeyA'],
  ['settings', 'Настройки', 'KeyS'],
  ['notifications', 'Центр уведомлений', 'KeyU']
];
// Keys that must stay what they are: typing, navigation, the system.
const RESERVED = new Set(['Escape', 'Tab', 'Enter', 'NumpadEnter', 'Space', 'Backspace', 'Delete', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight', 'CapsLock', 'ContextMenu', 'PrintScreen']);
export const keyAllowed = (code, id = '') => typeof code === 'string' && ((id === 'ptt' && code === 'Space') || (/^(Key[A-Z]|Digit\d|F([1-9]|1[0-2])|Numpad\d|Backquote|Minus|Equal|BracketLeft|BracketRight|Semicolon|Quote|Comma|Period|Backslash|Insert|Home|End|PageUp|PageDown)$/.test(code) && !RESERVED.has(code)));
export function keyLabel(code) {
  if (!code) return '—';
  if (code === 'Space') return 'Пробел';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'Num ' + code.slice(6);
  return ({Backquote: '`', Minus: '−', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Backslash: '\\', PageUp: 'PgUp', PageDown: 'PgDn'})[code] || code;
}
export const defaultKeymap = () => Object.fromEntries(KEY_ACTIONS.map(([id, , code]) => [id, code]));
export function normalizeKeymap(value) {
  const map = defaultKeymap(), src = value && typeof value === 'object' ? value : {}, used = new Set();
  for (const [id] of KEY_ACTIONS) if (id in src) map[id] = src[id] === '' ? '' : keyAllowed(src[id], id) ? src[id] : map[id];
  for (const [id] of KEY_ACTIONS) { if (map[id] && used.has(map[id])) map[id] = ''; if (map[id]) used.add(map[id]); }   // one key — one action
  return map;
}
// A corrupt entry must not turn an intentionally removed shortcut back on.
// The first launch, with no stored entry at all, still uses the default map.
const noShortcuts = () => Object.fromEntries(KEY_ACTIONS.map(([id])=>[id,'']));
export function loadKeymap(storage) {
  try {
    const raw=(storage??globalThis.localStorage).getItem(STORE);
    if(raw===null)return defaultKeymap();
    const parsed=JSON.parse(raw);
    if(!parsed || typeof parsed!=='object' || Array.isArray(parsed))return noShortcuts();
    for(const [id] of KEY_ACTIONS) {
      if(Object.hasOwn(parsed,id) && !keyAllowed(parsed[id],id))parsed[id]='';
    }
    return normalizeKeymap(parsed);
  } catch {return noShortcuts();}
}
export function saveKeymap(map, storage) {
  try {
    (storage??globalThis.localStorage).setItem(STORE,JSON.stringify(normalizeKeymap(map)));
    return true;
  } catch {return false;}
}
// Read the current value instead of trusting a delayed event from another tab.
// Clearing storage during a call revokes shortcuts until explicitly reassigned.
export function observeKeymap(update) {
  window.addEventListener('storage',event=>{
    if(event.key!==STORE && event.key!==null)return;
    if(event.storageArea!==window.localStorage)return;
    const map=localStorage.getItem(STORE)===null ? noShortcuts() : loadKeymap();
    update(map);
    for(const host of document.querySelectorAll('.keymap-bg,.keymap-inline')){
      host.dispatchEvent(new CustomEvent('vn-keymap-sync',{detail:map}));
    }
  });
}
function applyMap(map,toast,onChange) {
  const saved=saveKeymap(map);
  onChange(map);
  if(!saved)toast('Новые клавиши действуют в этом окне. Не удалось сохранить их для следующего запуска.','warn');
  return saved;
}
// Give `code` to `id`. If another action had that key, it takes the key `id` had before (a swap), so nothing is lost.
export function bindKey(map, id, code) {
  const next = {...normalizeKeymap(map)}; if (!(id in next)) return {map: next, swapped: ''};
  if (code !== '' && !keyAllowed(code, id)) return {map: next, swapped: '', refused: true};
  const other = code ? Object.keys(next).find(k => k !== id && next[k] === code) : '';
  if (other) next[other] = keyAllowed(next[id], other) ? next[id] : '';
  next[id] = code; return {map: next, swapped: other || ''};
}
export const actionForKey = (map, code) => Object.keys(map).find(id => map[id] && map[id] === code) || '';

// The window: a list with a search field; press a row, then the new key. «Сбросить всё» returns the defaults.
export function openKeymapDialog({toast = () => {}, onChange = () => {}} = {}) {
  document.querySelector('.keymap-bg')?.remove();
  let map = loadKeymap(), waiting = '';
  const wrap = document.createElement('div'); wrap.className = 'modal-bg conv-dialog-bg keymap-bg';
  wrap.innerHTML = `<section class="modal conv-dialog keymap-dialog" role="dialog" aria-modal="true" aria-label="Клавиши"><header><h3>Клавиши</h3><button type="button" data-close aria-label="Закрыть"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button></header>
    <div class="conv-dialog-body"><p class="conv-dialog-note">Клавиши работают, пока открыто окно VEYNELO и курсор не в поле ввода. Нажми на клавишу в списке, затем на новую. Если она уже занята — действия поменяются клавишами.</p>
      <input type="search" class="conv-dialog-search" placeholder="Найти действие" aria-label="Найти действие"><div class="keymap-list" role="list"></div>
      <div class="schedule-form-actions"><button type="button" class="secondary-button" data-reset>Сбросить всё</button></div></div></section>`;
  const list = wrap.querySelector('.keymap-list'), search = wrap.querySelector('input'), previous = document.activeElement;
  const draw = () => { const q = search.value.trim().toLocaleLowerCase('ru');
    list.innerHTML = KEY_ACTIONS.filter(([, label]) => label.toLocaleLowerCase('ru').includes(q)).map(([id, label, def]) => `<div class="keymap-row" role="listitem"><span>${escHtml(label)}</span>
      <button type="button" class="keymap-key ${waiting === id ? 'is-waiting' : ''}" data-key="${id}" aria-label="${escHtml(label)}: клавиша ${escHtml(keyLabel(map[id]))}. Нажми, чтобы изменить">${waiting === id ? 'нажми клавишу…' : escHtml(keyLabel(map[id]))}</button>
      <button type="button" class="keymap-clear" data-clear="${id}" title="Убрать клавишу" aria-label="Убрать клавишу у действия «${escHtml(label)}»" ${map[id] ? '' : 'disabled'}><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button>${map[id] !== def ? '<i title="Изменено">•</i>' : '<i></i>'}</div>`).join('') || '<small class="conv-dialog-note">Такого действия нет</small>'; };
  const commit = next => { map = next; const saved=applyMap(map,toast,onChange); draw(); return saved; };
  const shut = () => { wrap.remove(); document.removeEventListener('keydown', onKey, true); previous?.focus?.(); };
  const onKey = e => {
    if (!waiting) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(); } return; }
    e.preventDefault(); e.stopPropagation();
    if (e.key === 'Escape') { waiting = ''; return draw(); }
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (!keyAllowed(e.code, waiting)) return toast('Эту клавишу занять нельзя — выбери букву, цифру или F1–F12', 'warn');
    const id = waiting, result = bindKey(map, id, e.code); waiting = '';
    if (result.swapped) toast(`Клавиша ${keyLabel(e.code)} была у действия «${KEY_ACTIONS.find(a => a[0] === result.swapped)[1]}» — они поменялись`, 'neutral');
    commit(result.map); list.querySelector(`[data-key="${id}"]`)?.focus();
  };
  list.addEventListener('click', e => {
    const key = e.target.closest('[data-key]'), clear = e.target.closest('[data-clear]');
    if (key) { waiting = waiting === key.dataset.key ? '' : key.dataset.key; draw(); list.querySelector(`[data-key="${key.dataset.key}"]`)?.focus(); }
    if (clear) { waiting = ''; commit(bindKey(map, clear.dataset.clear, '').map); }
  });
  wrap.addEventListener('vn-keymap-sync',e=>{waiting='';map=e.detail;draw();});
  search.addEventListener('input', draw);
  wrap.querySelector('[data-reset]').onclick = () => { waiting = ''; if(commit(defaultKeymap()))toast('Клавиши возвращены к исходным', 'good'); };
  wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-close]')) shut(); });
  document.addEventListener('keydown', onKey, true);
  document.body.append(wrap); draw(); search.focus();
  return {close: shut};
}

// The same list inside a page (the «Клавиши» section of the settings): press a key in the list, then the new key.
// It listens to the keyboard only while a row is waiting, so Escape keeps closing the window around it.
export function mountKeymapEditor(host, {toast = () => {}, onChange = () => {}} = {}) {
  let map = loadKeymap(), waiting = '';
  host.classList.add('keymap-inline');
  host.innerHTML = '<div class="keymap-list" role="list"></div><div class="settings-actions"><button type="button" class="secondary-button" data-keys-reset>Вернуть исходные клавиши</button></div>';
  const list = host.querySelector('.keymap-list');
  const draw = () => { list.innerHTML = KEY_ACTIONS.map(([id, label, def]) => `<div class="keymap-row ${map[id] !== def ? 'is-changed' : ''}" role="listitem"><span>${escHtml(label)}${map[id] !== def ? ` <em class="settings-changed" title="По умолчанию: ${escHtml(keyLabel(def))}">изменено</em>` : ''}</span>
      <button type="button" class="keymap-key ${waiting === id ? 'is-waiting' : ''}" data-key="${id}" aria-label="${escHtml(label)}: клавиша ${escHtml(keyLabel(map[id]))}. Нажми, чтобы изменить">${waiting === id ? 'нажми клавишу…' : escHtml(keyLabel(map[id]))}</button>
      <button type="button" class="keymap-clear" data-clear="${id}" title="Убрать клавишу" aria-label="Убрать клавишу у действия «${escHtml(label)}»" ${map[id] ? '' : 'disabled'}><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button></div>`).join(''); };
  const listen = on => document[on ? 'addEventListener' : 'removeEventListener']('keydown', onKey, true);
  const wait = id => { waiting = id; listen(Boolean(id)); draw(); };
  const commit = next => { map = next; const saved=applyMap(map,toast,onChange); draw(); return saved; };
  const stop = (paint = false) => {
    if (!waiting) return;
    waiting = '';
    listen(false);
    if (paint && host.isConnected) draw();
  };
  // Re-rendering the shortcut list moves focus in the same task. Stop
  // capture only if the user really left for another tab or the search.
  host.addEventListener('vn-keymap-sync',e=>{stop();map=e.detail;draw();});
  host.addEventListener('focusout', () => queueMicrotask(() => {
    if (waiting && !host.contains(document.activeElement)) stop(true);
  }));
  function onKey(e) {
    if (!waiting || !host.isConnected || host.closest('[hidden],[inert]') || !host.contains(e.target)) {
      stop(true);
      return;
    }
    e.preventDefault(); e.stopPropagation();
    if (e.key === 'Escape') return wait('');
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (!keyAllowed(e.code, waiting)) return toast('Эту клавишу занять нельзя — выбери букву, цифру или F1–F12', 'warn');
    const id = waiting, result = bindKey(map, id, e.code); waiting = ''; listen(false);
    if (result.swapped) toast(`Клавиша ${keyLabel(e.code)} была у действия «${KEY_ACTIONS.find(a => a[0] === result.swapped)[1]}» — они поменялись`, 'neutral');
    commit(result.map); list.querySelector(`[data-key="${id}"]`)?.focus();
  }
  host.addEventListener('click', e => {
    const key = e.target.closest('[data-key]'), clear = e.target.closest('[data-clear]');
    if (key) { wait(waiting === key.dataset.key ? '' : key.dataset.key); list.querySelector(`[data-key="${key.dataset.key}"]`)?.focus(); }
    else if (clear) { wait(''); commit(bindKey(map, clear.dataset.clear, '').map); }
    else if (e.target.closest('[data-keys-reset]')) { wait(''); if(commit(defaultKeymap()))toast('Клавиши возвращены к исходным', 'good'); }
  });
  draw();
  return {stop};
}

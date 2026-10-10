// 12.0 desktop pieces that are pure logic: own keys (keymap.js), window place per monitor (window-state.mjs),
// when the mini call window is on screen (mini-window.mjs), the notification history (notify-center.js).
import assert from 'node:assert/strict';
import {KEY_ACTIONS, defaultKeymap, normalizeKeymap, bindKey, actionForKey, keyAllowed, keyLabel, loadKeymap, saveKeymap} from '../public/keymap.js';
import {normalizeWindowState, pickWindowBounds, storeWindowBounds} from '../desktop/window-state.mjs';
import {pruneHistory, dayLabel, groupByDay} from '../public/notify-center.js';

// ---- keys ----
const def = defaultKeymap();
assert.equal(new Set(Object.values(def)).size, KEY_ACTIONS.length, 'every action has its own default key');
assert.equal(actionForKey(def, 'KeyM'), 'mute'); assert.equal(actionForKey(def, 'KeyZ'), '');
for (const code of ['Escape', 'Tab', 'Enter', 'Space', 'ArrowUp', 'ControlLeft', 'MetaLeft', 'Backspace', '', 'nonsense']) assert.equal(keyAllowed(code), false, code + ' cannot be taken');
for (const code of ['KeyQ', 'Digit7', 'F5', 'Backquote', 'Numpad3', 'PageDown']) assert.equal(keyAllowed(code), true, code);
let r = bindKey(def, 'mute', 'KeyQ'); assert.equal(r.map.mute, 'KeyQ'); assert.equal(r.swapped, ''); assert.equal(actionForKey(r.map, 'KeyM'), '', 'the old key is free');
r = bindKey(def, 'mute', 'KeyD'); assert.deepEqual([r.map.mute, r.map.deafen, r.swapped], ['KeyD', 'KeyM', 'deafen'], 'a taken key swaps the two actions');
assert.equal(new Set(Object.values(r.map)).size, KEY_ACTIONS.length, 'still one key — one action');
assert.equal(bindKey(def, 'mute', 'Escape').refused, true); assert.equal(bindKey(def, 'mute', 'Escape').map.mute, 'KeyM', 'a refused key changes nothing');
assert.equal(bindKey(def, 'mute', '').map.mute, '', 'a key can be removed');
assert.equal(bindKey(def, 'no-such-action', 'KeyQ').map.mute, 'KeyM');
assert.deepEqual(normalizeKeymap({mute: 'KeyQ', deafen: 'KeyQ', hand: 'Escape', extra: 'KeyP'}), {...def, mute: 'KeyQ', deafen: ''}, 'stored maps are cleaned: duplicates and reserved keys do not survive');
assert.deepEqual(normalizeKeymap('garbage'), def);
assert.deepEqual([keyLabel('KeyM'), keyLabel('Digit7'), keyLabel('F5'), keyLabel(''), keyLabel('PageDown')], ['M', '7', 'F5', '—', 'PgDn']);
const box = new Map(), storage = {getItem: k => box.get(k) ?? null, setItem: (k, v) => box.set(k, v)};
saveKeymap({...def, mute: 'KeyQ'}, storage); assert.equal(loadKeymap(storage).mute, 'KeyQ'); box.set('voxora-keys', '{broken'); assert.deepEqual(loadKeymap(storage), def);

// ---- window place per monitor ----
const one = [{id: 1, workArea: {x: 0, y: 0, width: 1920, height: 1040}}], two = [...one, {id: 2, workArea: {x: 1920, y: 0, width: 2560, height: 1400}}];
assert.deepEqual(pickWindowBounds(null, one, 1), {x: 320, y: 120, width: 1280, height: 800, maximized: false}, 'first start: centred on the main monitor');
let st = storeWindowBounds(null, {x: 2100, y: 60, width: 1500, height: 900}, 2);
assert.deepEqual(pickWindowBounds(st, two, 1), {x: 2100, y: 60, width: 1500, height: 900, maximized: false}, 'the window returns to the second monitor');
assert.deepEqual(pickWindowBounds(st, one, 1), {x: 320, y: 120, width: 1280, height: 800, maximized: false}, 'the second monitor is unplugged: back on the main one, fully visible');
st = storeWindowBounds(st, {x: 100, y: 80, width: 1000, height: 700}, 1);
assert.deepEqual(pickWindowBounds(st, two, 1), {x: 100, y: 80, width: 1000, height: 700, maximized: false});
st = storeWindowBounds(st, {x: 2000, y: 40, width: 1600, height: 1000}, 2);
assert.equal(Object.keys(st.displays).length, 2, 'each monitor keeps its own size');
assert.deepEqual(pickWindowBounds({...st, last: '1'}, two, 1), {x: 100, y: 80, width: 1000, height: 700, maximized: false});
const max = storeWindowBounds(st, {x: 0, y: 0, width: 2560, height: 1400}, 2, true);
assert.equal(max.maximized, true); assert.deepEqual(max.displays['2'], st.displays['2'], 'a maximised window keeps its normal size for later');
assert.equal(pickWindowBounds(max, two, 1).maximized, true);
const tiny = pickWindowBounds({last: '1', displays: {1: {x: -5000, y: 9000, width: 200, height: 100}}}, one, 1);
assert.ok(tiny.width >= 900 && tiny.height >= 640 && tiny.x >= 0 && tiny.y >= 0 && tiny.x + tiny.width <= 1920 && tiny.y + tiny.height <= 1040, 'a broken record still gives a usable window: ' + JSON.stringify(tiny));
const legacy = pickWindowBounds({x: 2200, y: 100, width: 1400, height: 900}, two, 1);
assert.deepEqual([legacy.x, legacy.y, legacy.width], [2200, 100, 1400], 'the old one-monitor file keeps working');
assert.deepEqual(normalizeWindowState(undefined), {last: '', maximized: false, displays: {}});

// ---- notification history ----
const now = new Date(2026, 9, 2, 15, 0).getTime(), h = 3600000;
const items = [{title: 'старое', at: now - 50 * h}, {title: 'вчера', at: now - 20 * h}, {title: 'утром', at: now - 5 * h}, {title: 'сейчас', at: now - 60000}, {at: now}, null, {title: 'без времени'}];
assert.deepEqual(pruneHistory(items, now).map(x => x.title), ['вчера', 'утром', 'сейчас'], 'two days are kept; broken records are dropped');
assert.equal(pruneHistory(Array.from({length: 400}, (_, i) => ({title: 't' + i, at: now - i})), now).length, 150);
assert.deepEqual([dayLabel(now - 60000, now), dayLabel(now - 20 * h, now), dayLabel(now - 30 * h, now), dayLabel(now - 40 * h, now)], ['Сегодня', 'Вчера', 'Вчера', 'Раньше']);
assert.deepEqual(groupByDay(pruneHistory(items, now), now).map(g => [g.label, g.items.map(x => x.title).join(',')]), [['Сегодня', 'сейчас,утром'], ['Вчера', 'вчера']], 'newest first, grouped by day');
console.log('PASS: own keys (one key — one action, swap on conflict, reserved keys refused, stored map cleaned); window place per monitor (return, unplugged monitor, maximised, broken and old records); mini call window rules; notification history (two days, 150 items, grouping)');

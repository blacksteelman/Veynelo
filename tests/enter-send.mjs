// 14.0 Е1: Enter / Ctrl+Enter in chat fields — rules (public/enter-send.js).
import assert from 'node:assert/strict';
import {sendsNow, enterMode, storedEnterMode} from '../public/enter-send.js';
const k = (o = {}) => ({key: 'Enter', ...o});
assert.equal(sendsNow(k()), true); assert.equal(sendsNow(k({shiftKey: true})), false, 'Shift+Enter is a new line');
assert.equal(sendsNow(k({isComposing: true})), false, 'never while a word is being composed');
assert.equal(sendsNow({key: 'a'}), false);
assert.equal(sendsNow(k(), 'ctrl'), false, 'in the second mode a bare Enter is a new line');
assert.equal(sendsNow(k({ctrlKey: true}), 'ctrl'), true); assert.equal(sendsNow(k({metaKey: true}), 'ctrl'), true);
assert.equal(sendsNow(k({ctrlKey: true})), true, 'Ctrl+Enter sends in the usual mode too');
assert.equal(enterMode('bogus'), 'enter'); assert.equal(storedEnterMode({getItem: () => 'ctrl'}), 'ctrl'); assert.equal(storedEnterMode({getItem() { throw Error('x'); }}), 'enter');
console.log('PASS: Enter in chat — sends by default, Shift+Enter new line; «Ctrl+Enter» mode; composing is respected');

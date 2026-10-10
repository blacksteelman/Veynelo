// 14.0 В2: lobby search from the keyboard — rules (public/lobby-keys.js).
import assert from 'node:assert/strict';
import {stepIndex, typingTarget} from '../public/lobby-keys.js';
assert.equal(stepIndex(0, 3, 1), 1); assert.equal(stepIndex(2, 3, 1), 2, 'stops at the last room');
assert.equal(stepIndex(0, 3, -1), -1, 'up from the first room returns to the search'); assert.equal(stepIndex(1, 3, -1), 0);
assert.equal(stepIndex(0, 0, 1), -1, 'no rooms');
assert.equal(typingTarget({tagName: 'INPUT'}), true); assert.equal(typingTarget({tagName: 'TEXTAREA'}), true); assert.equal(typingTarget({tagName: 'DIV', isContentEditable: true}), true);
assert.equal(typingTarget({tagName: 'BUTTON'}), false); assert.equal(typingTarget(null), false);
console.log('PASS: lobby keys — arrows walk the rooms and return to the search, «/» is ignored while typing');

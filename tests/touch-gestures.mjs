// 14.0 К2: phone gestures — rules (public/touch-gestures.js).
import assert from 'node:assert/strict';
import {swipeIntent, pullIntent} from '../public/touch-gestures.js';
const mid = {startX: 180, width: 390, dt: 250};
assert.equal(swipeIntent({...mid, dx: 120}), 'channels', 'right: the channels come from the left');
assert.equal(swipeIntent({...mid, dx: -120}), 'members', 'left: the people come from the right');
assert.equal(swipeIntent({...mid, dx: -120, open: 'channels'}), 'close'); assert.equal(swipeIntent({...mid, dx: 120, open: 'members'}), 'close');
assert.equal(swipeIntent({...mid, dx: 120, open: 'channels'}), '', 'already open: nothing'); assert.equal(swipeIntent({...mid, dx: -120, open: 'members'}), '');
assert.equal(swipeIntent({...mid, dx: 40}), '', 'too short'); assert.equal(swipeIntent({...mid, dx: 120, dy: 80}), '', 'a diagonal move is scrolling, not a swipe');
assert.equal(swipeIntent({...mid, dx: 120, dt: 1200}), '', 'too slow');
assert.equal(swipeIntent({...mid, startX: 8, dx: 150}), '', 'the left edge belongs to the system (back)'); assert.equal(swipeIntent({...mid, startX: 384, dx: -150}), '', 'the right edge too');
assert.equal(pullIntent({dy: 130, dt: 300}), 'close'); assert.equal(pullIntent({dy: 60, dt: 300}), ''); assert.equal(pullIntent({dy: 130, dx: 90, dt: 300}), '');
assert.equal(pullIntent({dy: 130, dt: 300, scrolled: 40}), '', 'a scrolled window is being scrolled back, not closed'); assert.equal(pullIntent({dy: 130, dt: 1500}), '');
console.log('PASS: phone gestures — sideways opens channels / people and closes them, edges left to the system, pull down on a window top closes it');

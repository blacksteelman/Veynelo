// 13.0 part Б: the pace of decorative drawing (frame-pace.js) — pure rules.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {paceFps, shouldRest, IDLE_REST_MS, frameGap} from '../public/frame-pace.js';
assert.equal(paceFps(), 30, 'in focus: 30 frames a second, whatever the monitor');
assert.equal(paceFps({fx: 'balanced'}), 24); assert.equal(paceFps({fx: 'eco'}), 15);
assert.equal(paceFps({focused: false}), 10, 'not in focus: 10');
assert.equal(paceFps({focused: false, fx: 'eco'}), 10);
assert.equal(paceFps({hidden: true}), 0, 'hidden or minimised: nothing is drawn');
assert.equal(shouldRest(), false); assert.equal(shouldRest({focused: false}), true, 'endless animations rest when the window is not in focus');
assert.equal(shouldRest({hidden: true}), true); assert.equal(shouldRest({idleMs: IDLE_REST_MS}), true, '…and after a quarter of a minute without the mouse or keyboard'); assert.equal(shouldRest({idleMs: IDLE_REST_MS - 1}), false);
const gap = frameGap(performance.now()); assert.ok(gap > 20 && gap <= 34, 'about 33 ms between frames at 30 a second: ' + gap);
assert.ok(frameGap(performance.now() - 100) === 0, 'a late frame is not delayed further');
// the loops that used to run at the rate of the monitor go through the pace
const field = fs.readFileSync(new URL('../public/room15.js', import.meta.url), 'utf8'), appSrc = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8'), olive = fs.readFileSync(new URL('../public/olive-world.js', import.meta.url), 'utf8');
assert.ok(/now - dotLast < 32/.test(field) && /!document\.hidden/.test(field), 'the new room: voice dots are capped at 30 a second and rest when hidden'); assert.ok(/const gap = frameGap\(now\)/.test(appSrc) && /installFramePace\(\)/.test(appSrc), 'the voice levels; the pace is installed');
assert.ok(/wake = setTimeout/.test(olive), 'the Olive backdrop');
console.log('PASS: frame pace — 30 / 24 / 15 a second by mode, 10 out of focus, 0 hidden; endless animations rest out of focus and after a minute idle; field, voice levels and backdrop use it');

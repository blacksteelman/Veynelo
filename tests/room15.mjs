import assert from 'node:assert/strict';
import {panFromPlace, arrangement, circlePlaces, pickFocus, duration, volumeFromScale, scaleFromVolume, dotRate, dotSpeed, DOT_LIMIT} from '../public/room15.js';
assert.equal(arrangement(1), 'duo'); assert.equal(arrangement(2), 'duo'); assert.equal(arrangement(6), 'circle'); assert.equal(arrangement(8), 'circle'); assert.equal(arrangement(12), 'circle'); assert.equal(arrangement(13), 'grid'); assert.equal(arrangement(6, true), 'strip');
// the circle: everybody inside the stage, nobody at the bottom centre (the call bar is there), nobody on top of another
for (const n of [1, 2, 3, 5, 7, 11]) { const at = circlePlaces(n); assert.equal(at.length, n);
  for (const p of at) { assert.ok(p.x >= 8 && p.x <= 92 && p.y >= 10 && p.y <= 90, `inside: ${JSON.stringify(p)}`); assert.ok(!(p.y > 75 && Math.abs(p.x - 50) < 18), `bottom centre is free: ${JSON.stringify(p)}`); }
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) assert.ok(Math.hypot(at[i].x - at[j].x, (at[i].y - at[j].y) * .6) > 9, `apart at ${n}`); }
// the middle: the loudest speaker; stays for a while after falling silent; then the owner
const ppl = [{id: 'a'}, {id: 'b', owner: true}, {id: 'c'}];
assert.equal(pickFocus([{id: 'a', speaking: true, level: .2}, {id: 'c', speaking: true, level: .7}], null, 1000).id, 'c');
assert.equal(pickFocus(ppl, {id: 'c', at: 1000}, 2000).id, 'c'); assert.equal(pickFocus(ppl, {id: 'gone', at: 1000}, 9000).id, 'b'); assert.equal(pickFocus([], null, 1).id, '');
assert.equal(duration(0), '00:00:00'); assert.equal(duration(3723000), '01:02:03');
// dragging a portrait: the usual place is 100 %, nearer is louder up to 200 %, farther is quieter down to silence; and back again
assert.equal(volumeFromScale(1), 100); assert.equal(volumeFromScale(.72), 200); assert.equal(volumeFromScale(.1), 200); assert.equal(volumeFromScale(1.4), 0); assert.equal(volumeFromScale(9), 0); assert.equal(volumeFromScale(.86), 150); assert.equal(volumeFromScale(1.2), 50);
for (const v of [0, 25, 50, 100, 140, 200]) assert.ok(Math.abs(volumeFromScale(scaleFromVolume(v)) - v) <= 1, 'round trip ' + v);
// dots from a voice: none for silence, more and faster for a louder voice, never without a limit
assert.equal(dotRate(0), 0); assert.equal(dotRate(.01), 0); assert.ok(dotRate(.2) < dotRate(.9)); assert.ok(dotRate(1) <= 60); assert.ok(dotSpeed(.2) < dotSpeed(.9)); assert.ok(DOT_LIMIT <= 300);
console.log('PASS: room15 (with loudness by distance and voice dots) — arrangement by head count, circle places, who stands in the middle, timer');

// 15.0: the place across the circle is where the voice comes from
{ const a = (await import('node:assert/strict')).default;
  a.equal(panFromPlace(50), 0, 'the middle is the middle'); a.ok(panFromPlace(11) <= -.9 && panFromPlace(89) >= .9, 'the edges of the circle are far left and far right');
  a.equal(panFromPlace(0), -1); a.equal(panFromPlace(100), 1); a.equal(panFromPlace('x'), 0, 'garbage is silence in the middle');
  const at = circlePlaces(6).map(p => panFromPlace(p.x)); a.ok(at.some(v => v < -.3) && at.some(v => v > .3), 'six people are spread to both sides');
  console.log('PASS: room15 — voices are placed across the circle'); }

// 15.0: a talk of two — the other voice is half-way to the side where that portrait stands
{ const {duoPan} = await import('../public/room15.js'); const a = (await import('node:assert/strict')).default;
  a.equal(duoPan(1, 0), .5); a.equal(duoPan(0, 1), -.5); a.equal(duoPan(0, 0), 0); console.log('PASS: room15 — in a talk of two the voice has a side'); }

// 15.0: only the frames that exist reach the portrait
{ const {frameOf, FRAMES} = await import('../public/room15.js'); const a = (await import('node:assert/strict')).default;
  a.deepEqual(FRAMES, ['line', 'soft', 'gold', 'crystal', 'cyber', 'royal']); a.equal(frameOf('gold'), 'gold'); a.equal(frameOf('none'), ''); a.equal(frameOf('x" onload="1'), ''); a.equal(frameOf(undefined), '');
  console.log('PASS: room15 — avatar frames'); }

// 15.0: voice styles of the ring
{ const {voiceOf, VOICE_LOOKS} = await import('../public/room15.js'); const a = (await import('node:assert/strict')).default;
  a.deepEqual(VOICE_LOOKS, ['quiet', 'off', 'wave', 'scan', 'particles']); a.equal(voiceOf('wave'), 'wave'); a.equal(voiceOf('reactive'), '', 'the lively ring is the default'); a.equal(voiceOf('nope'), '');
  console.log('PASS: room15 — voice styles of the ring'); }

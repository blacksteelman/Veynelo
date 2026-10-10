// 14.0 Г3: the view remembered per room — rules (public/room-views.js).
import assert from 'node:assert/strict';
import {readViews, rememberView, viewFor} from '../public/room-views.js';
const A = ['field', 'grid', 'stage', 'compact'];
assert.deepEqual(readViews('nonsense'), {}); assert.deepEqual(readViews('[1]'), {}); assert.deepEqual(readViews('{"a":"grid"}'), {a: 'grid'});
let m = rememberView({}, 'games', 'stage', A); assert.equal(viewFor(m, 'games', A, 'field'), 'stage');
assert.equal(viewFor(m, 'other', A, 'field'), 'field', 'a room never seen takes the common view');
assert.deepEqual(rememberView(m, 'games', 'bogus', A), m, 'an unknown view is not saved'); assert.deepEqual(rememberView(m, '', 'grid', A), m);
m = rememberView({old: 'nope', games: 'stage'}, 'x', 'grid', A); assert.deepEqual(m, {games: 'stage', x: 'grid'}, 'a spoiled entry is dropped');
let big = {}; for (let i = 0; i < 70; i++) big = rememberView(big, 'r' + i, 'grid', A);
assert.equal(Object.keys(big).length, 60); assert.equal(big.r0, undefined); assert.equal(big.r69, 'grid', 'the oldest rooms are forgotten first');
big = rememberView(big, 'r10', 'field', A); assert.equal(Object.keys(big).at(-1), 'r10', 'a room used again moves to the end');
console.log('PASS: room views — remembered per room, unknown values refused, 60 rooms at most (oldest dropped)');

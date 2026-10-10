// 14.0 Л1: one bar for the state of the connection — rules (public/link-bar.js).
import assert from 'node:assert/strict';
import {linkState} from '../public/link-bar.js';
assert.equal(linkState({}).kind, 'ok');
assert.equal(linkState({online: false, phase: 'room'}).kind, 'offline'); assert.match(linkState({online: false, phase: 'room'}).advice, /вернётся сам/);
assert.match(linkState({online: false, phase: 'lobby'}).advice, /Проверь сеть/);
assert.equal(linkState({phase: 'room', signaling: false}).kind, 'reconnecting'); assert.match(linkState({phase: 'room', signaling: false}).advice, /Голос между вами продолжает/);
assert.equal(linkState({phase: 'lobby', healthOk: false}).kind, 'server');
assert.equal(linkState({phase: 'room', healthOk: false, signaling: true}).kind, 'ok', 'in a room the live channel decides, not the health check');
assert.equal(linkState({phase: 'lobby', signaling: false}).kind, 'ok', 'no live channel is expected in the lobby');
assert.equal(linkState({phase: 'joining', healthOk: false, signaling: false}).kind, 'ok', 'joining has its own steps');
assert.equal(linkState({online: false, phase: 'joining'}).kind, 'offline', 'no internet is said in any state');
for (const s of [linkState({online: false}), linkState({phase: 'room', signaling: false}), linkState({healthOk: false})]) assert.ok(s.text.length > 5 && s.advice.length > 10, 'every trouble has words and advice');
console.log('PASS: connection bar — no internet / reconnecting / server unavailable / fine, each with advice; one state at a time');

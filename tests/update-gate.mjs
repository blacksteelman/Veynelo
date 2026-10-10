// 13.0 part В2: the obligatory update — rules (desktop/update-gate.mjs, public/app-update.js).
import assert from 'node:assert/strict';
import {gateDecision, nextAttempt, keepAttempt, gateText, GATE_TRIES, INSTALL_TRIES} from '../desktop/update-gate.mjs';
import {readyAction} from '../public/app-update.js';
const m = {version: '13.1.0'}, at = {origin: 'https://5.16.20.122', manifest: m};
assert.equal(gateDecision(at).gate, true, 'a newer version on the server: the app updates before it opens');
assert.equal(gateDecision({...at, manifest: null}).gate, false, 'nothing newer (or the server did not answer): let in');
assert.equal(gateDecision({...at, offline: true}).gate, false, 'no server: let in');
assert.equal(gateDecision({...at, local: true}).gate, false, 'the built-in server has nothing to update from');
assert.equal(gateDecision({...at, platform: 'linux'}).gate, false);
assert.equal(gateDecision({...at, attempt: {version: '13.1.0', count: 1}}).gate, true, 'one failed install: tried once more');
const gaveUp = gateDecision({...at, attempt: {version: '13.1.0', count: INSTALL_TRIES}});
assert.equal(gaveUp.gate, false, 'the installer did not manage twice: the person is let in'); assert.match(gaveUp.why, /13\.1\.0 не удалось установить/);
assert.equal(gateDecision({...at, attempt: {version: '13.0.5', count: 9}}).gate, true, 'attempts of another version do not count');
assert.deepEqual(nextAttempt(null, '13.1.0'), {version: '13.1.0', count: 1}); assert.deepEqual(nextAttempt({version: '13.1.0', count: 1}, '13.1.0'), {version: '13.1.0', count: 2}); assert.deepEqual(nextAttempt({version: '13.0.0', count: 5}, '13.1.0'), {version: '13.1.0', count: 1});
const now = 1e12;
assert.equal(keepAttempt({version: '13.1.0', count: 2, at: now}, {isNewer: () => false, now}), null, 'the app is up to date now: the record is dropped');
assert.deepEqual(keepAttempt({version: '13.1.0', count: 2, at: now}, {isNewer: () => true, now}), {version: '13.1.0', count: 2, at: now});
assert.equal(keepAttempt({version: '13.1.0', count: 2, at: now - 25 * 3600e3}, {isNewer: () => true, now}), null, 'a day later the update gets another chance');
assert.match(gateText({status: 'downloading', version: '13.1.0', progress: .42}).line, /42%/); assert.equal(gateText({status: 'downloading', progress: .42}).progress, .42);
assert.match(gateText({status: 'installing', version: '13.1.0'}).line, /перезапустится/);
assert.match(gateText({status: 'error', error: 'нет сети'}, {tries: 1}).line, new RegExp(`нет сети.*2 из ${GATE_TRIES}`));
assert.match(gateText({status: 'gate-failed', error: 'нет сети'}).line, /Открываю VEYNELO как есть/);
// inside a running app: never during a call
assert.equal(readyAction({inRoom: true, waitedMs: 1e9}), 'wait', 'in a room the update waits, however long');
assert.equal(readyAction({inRoom: false, waitedMs: 1000}), 'countdown'); assert.equal(readyAction({inRoom: false, waitedMs: 5000}), 'install');
console.log('PASS: obligatory update — gate at start when the server has a newer version; let in without a server, on the built-in server, after two failed installs (with the reason); three download tries; inside the app the update waits for the end of the call, no «позже»');

// 13.0: room chat drafts and plain error messages — pure rules.
import assert from 'node:assert/strict';
import {loadRoomDraft, saveRoomDraft} from '../public/room-drafts.js';
import {plainMessage, looksTechnical, FALLBACK} from '../public/plain-error.js';
const mem = () => { const m = new Map(); return {getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), size: () => m.size}; };
const s = mem();
assert.equal(loadRoomDraft('games', s), '');
saveRoomDraft('games', 'привет, я допишу', s); saveRoomDraft('work', 'второй', s);
assert.equal(loadRoomDraft('games', s), 'привет, я допишу', 'kept for the room'); assert.equal(loadRoomDraft('work', s), 'второй', 'each room has its own');
saveRoomDraft('games', '   ', s); assert.equal(loadRoomDraft('games', s), '', 'an empty text removes the draft');
saveRoomDraft('work', '', s); assert.equal(s.size(), 0, 'nothing is kept when there is nothing to keep');
for (let i = 0; i < 30; i++) saveRoomDraft('r' + i, 'x' + i, s);
assert.equal(loadRoomDraft('r0', s), '', 'twenty rooms at most: the oldest goes'); assert.equal(loadRoomDraft('r29', s), 'x29');
saveRoomDraft('long', 'я'.repeat(5000), s); assert.equal(loadRoomDraft('long', s).length, 1000);
s.setItem('voxora-room-drafts', '{broken'); assert.equal(loadRoomDraft('games', s), '', 'a damaged store is read as empty'); saveRoomDraft('games', 'ok', s); assert.equal(loadRoomDraft('games', s), 'ok');
saveRoomDraft('', 'x', s); assert.equal(loadRoomDraft('', s), '');

for (const own of ['Микрофон восстановлен', 'Комната games создана', 'Профиль «Наушники» применён', 'Push-to-Talk включён', 'OK', 'games-42', 'VEYNELO 13.0.0 готова']) assert.equal(plainMessage(own), own, 'the app\'s own words pass: ' + own);
assert.match(plainMessage('TypeError: Failed to fetch'), /Нет связи/); assert.match(plainMessage('NotAllowedError: Permission denied'), /Нет разрешения/);
assert.match(plainMessage('NotFoundError: Requested device not found'), /Устройство не найдено/); assert.match(plainMessage('NotReadableError: Could not start audio source'), /занято/);
assert.equal(plainMessage("TypeError: Cannot read properties of undefined (reading 'id')"), FALLBACK); assert.equal(plainMessage('x is not a function'), FALLBACK);
assert.equal(plainMessage('The play() request was interrupted by a call to pause().'), FALLBACK, 'a whole English sentence is not for the person');
assert.equal(looksTechnical('Сервер ответил 502'), false); assert.equal(plainMessage(undefined), undefined); assert.equal(plainMessage(''), '');
console.log('PASS: room chat drafts (per room, survive, capped, damaged store) and plain errors (the app\'s own words untouched, engine messages replaced by what to do)');

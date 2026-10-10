// 14.0 Б2: tray states — rules and pictures (desktop/tray-icons.mjs).
import assert from 'node:assert/strict';
import {trayState, trayTip, trayBitmap, TRAY_STATES} from '../desktop/tray-icons.mjs';
assert.equal(trayState({}), 'idle');
assert.equal(trayState({joined: true}), 'room');
assert.equal(trayState({joined: true, muted: true}), 'muted');
assert.equal(trayState({joined: true, muted: true, deafened: true}), 'deaf', 'sound off wins over microphone off');
assert.equal(trayState({joined: true, offline: true}), 'offline', 'no connection wins over everything');
assert.match(trayTip({state: 'muted', title: 'games'}), /games.*микрофон выключен/);
assert.match(trayTip({state: 'offline', unread: 3}), /нет связи.*новых сообщений: 3/);
const px = (buf, size, ux, uy) => { const i = (Math.floor(uy * size / 128) * size + Math.floor(ux * size / 128)) * 4; return [buf[i + 2], buf[i + 1], buf[i], buf[i + 3]]; };   // → RGBA
const seen = new Set();
for (const size of [16, 20, 24, 32, 48]) for (const state of TRAY_STATES) {
  const b = trayBitmap(state, size); assert.equal(b.length, size * size * 4);
  assert.equal(px(b, size, 2, 2)[3], 0, `${state}/${size}: the corner outside the tile is clear`);
  assert.equal(px(b, size, 64, 110)[3], 255, `${state}/${size}: the tile is solid`);
  const bar = px(b, size, size <= 20 ? 53 : 56, 60); if (state !== 'offline') assert.ok(bar[0] > (state === 'deaf' ? 60 : 100) && bar[0] > bar[2], `${state}/${size}: warm bars in the middle ${bar}`);
  const corner = px(b, size, 100, 100);
  if (state === 'room') assert.ok(corner[1] > 150 && corner[0] < 120, `room/${size}: green dot ${corner}`);
  if (state === 'muted' || state === 'deaf') assert.ok(corner[0] > 180 && corner[1] < 130, `${state}/${size}: red dot ${corner}`);
  if (state === 'idle') assert.ok(corner[0] < 60, `idle/${size}: no dot`);
  if (size === 32) seen.add(b.toString('base64'));
}
assert.equal(seen.size, TRAY_STATES.length, 'every state has its own picture');
assert.notDeepEqual(trayBitmap('idle', 32, {unread: true}), trayBitmap('idle', 32), 'unread adds a dot');
console.log('PASS: tray — state rules (offline > sound off > microphone off > room > idle), tooltips, pictures at 16–48 px differ by state');

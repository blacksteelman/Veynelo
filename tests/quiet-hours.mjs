// 14.0 Ж3: quiet hours — rules (public/quiet-hours.js).
import assert from 'node:assert/strict';
import {inQuietHours, quietHoursNow} from '../public/quiet-hours.js';
const at = (h, m = 0) => new Date(2026, 9, 7, h, m), night = {on: true, from: '23:00', to: '08:00'}, day = {on: true, from: '13:00', to: '14:30'};
assert.equal(inQuietHours(at(23), night), true); assert.equal(inQuietHours(at(3), night), true, 'across midnight');
assert.equal(inQuietHours(at(7, 59), night), true); assert.equal(inQuietHours(at(8), night), false, 'the end minute is already loud'); assert.equal(inQuietHours(at(15), night), false);
assert.equal(inQuietHours(at(13), day), true); assert.equal(inQuietHours(at(14, 29), day), true); assert.equal(inQuietHours(at(14, 30), day), false); assert.equal(inQuietHours(at(12, 59), day), false);
assert.equal(inQuietHours(at(3), {...night, on: false}), false, 'switched off');
assert.equal(inQuietHours(at(3), {on: true, from: 'x', to: '08:00'}), false); assert.equal(inQuietHours(at(3), {on: true, from: '08:00', to: '08:00'}), false, 'an empty range is never quiet');
const store = v => ({getItem: k => v[k] ?? null});
assert.equal(quietHoursNow(store({'voxora-quiet-on': '1'}), at(2)), true, 'defaults 23:00–08:00'); assert.equal(quietHoursNow(store({}), at(2)), false);
assert.equal(quietHoursNow({getItem() { throw Error('x'); }}, at(2)), false);
console.log('PASS: quiet hours — inside / outside, across midnight, switched off, bad values');

// 12.0 block 10, pure parts: animated-file detection, crop maths, frame / voice-style ids, entrances.
import assert from 'node:assert/strict';
import {animatedKind, cropTransform, CROP_OUT, CROP_MAX_ZOOM} from '../public/avatar-crop.js';
import {AVATAR_FRAMES, VOICE_STYLES, avatarFrame, voiceStyle} from '../public/avatar-visuals.js';
import {entranceFor} from '../public/entry-motion.js';
import fs from 'node:fs';

// ---- animated or not ----
const gif = frames => { const out = [...Buffer.from('GIF89a'), 1, 0, 1, 0, 0x80, 0, 0, 0, 0, 0, 255, 255, 255];
  for (let i = 0; i < frames; i++) out.push(0x21, 0xF9, 4, 0, 10, 0, 0, 0, 0x2C, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, i ? 0x4C : 0x44, 1, 0);
  out.push(0x3B); return new Uint8Array(out); };
assert.equal(animatedKind(gif(1)), '', 'a one-frame GIF is a still picture');
assert.equal(animatedKind(gif(2)), 'gif'); assert.equal(animatedKind(gif(12)), 'gif');
const webp = flags => new Uint8Array([...Buffer.from('RIFF'), 0, 0, 0, 0, ...Buffer.from('WEBPVP8X'), 10, 0, 0, 0, flags, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
assert.equal(animatedKind(webp(0x02)), 'webp', 'the animation flag of an extended WebP');
assert.equal(animatedKind(webp(0x10)), '', 'alpha only: still');
assert.equal(animatedKind(new Uint8Array([...Buffer.from('RIFF'), 0, 0, 0, 0, ...Buffer.from('WEBPVP8 ')])), '');
assert.equal(animatedKind(new Uint8Array([0x89, 0x50, 0x4E, 0x47])), '', 'PNG');
assert.equal(animatedKind(new Uint8Array(0)), ''); assert.equal(animatedKind(null), '');

// ---- crop maths ----
let t = cropTransform({w: 400, h: 200});
assert.deepEqual([t.turns, t.scale, t.cx, t.cy, t.freeX, t.freeY], [0, CROP_OUT / 200, 256, 256, 256, 0], 'a wide picture covers the square by height and can move sideways only');
t = cropTransform({w: 400, h: 200, dx: 1}); assert.equal(t.cx, 512, 'fully to one side: the picture edge meets the square edge');
t = cropTransform({w: 400, h: 200, dx: -9}); assert.equal(t.cx, 0, 'movement is clamped');
t = cropTransform({w: 400, h: 200, rot: 90}); assert.deepEqual([t.turns, t.freeX, t.freeY], [1, 0, 256], 'turned: now it moves up and down');
assert.equal(cropTransform({w: 400, h: 200, rot: -90}).turns, 3); assert.equal(cropTransform({w: 400, h: 200, rot: 450}).turns, 1);
t = cropTransform({w: 300, h: 300, zoom: 2}); assert.deepEqual([t.scale, t.freeX, t.freeY], [CROP_OUT / 300 * 2, 256, 256], 'zoom gives room to move a square picture');
assert.equal(cropTransform({w: 300, h: 300, zoom: 99}).scale, CROP_OUT / 300 * CROP_MAX_ZOOM); assert.equal(cropTransform({w: 300, h: 300, zoom: .1}).scale, CROP_OUT / 300, 'zoom never shows empty space');
t = cropTransform({w: 300, h: 300, size: 288}); assert.equal(t.scale, .96, 'the preview uses the same rules at its own size');

// ---- frames and voice styles ----
assert.deepEqual(AVATAR_FRAMES, ['none', 'line', 'soft', 'gold', 'crystal', 'cyber', 'royal']);
assert.deepEqual(VOICE_STYLES, ['reactive', 'quiet', 'off', 'wave', 'scan', 'particles']);
for (const f of AVATAR_FRAMES) assert.equal(avatarFrame(f), f); for (const v of VOICE_STYLES) assert.equal(voiceStyle(v), v);
assert.equal(avatarFrame('neon'), 'line', "the server's default for people who never chose stays a plain line");
assert.equal(voiceStyle('pulse'), 'reactive', "the server's default voice style stays the live ring");
assert.equal(avatarFrame('nonsense'), 'line'); assert.equal(voiceStyle(''), 'reactive');
const server = fs.readFileSync(new URL('../server.mjs', import.meta.url), 'utf8');
for (const id of [...AVATAR_FRAMES, ...VOICE_STYLES]) assert.ok(server.includes(`'${id}'`), `the server accepts «${id}» (old servers too: the id is an old one)`);

// ---- entrances ----
assert.equal(entranceFor({first: true}), 'first');
assert.equal(entranceFor({first: true, fx: 'eco'}), ''); assert.equal(entranceFor({first: true, motion: 'off'}), ''); assert.equal(entranceFor({first: true, reduced: true}), '');
assert.equal(entranceFor({design: 'glass', inRoom: true}), 'room'); assert.equal(entranceFor({design: 'olive', inRoom: true}), 'room');
assert.equal(entranceFor({design: 'terminal', inRoom: true}), '', 'Terminal has its own door'); assert.equal(entranceFor({design: 'zone', inRoom: true}), '');
assert.equal(entranceFor({design: 'glass', inRoom: true, wasInRoom: true}), '', 'only on entering'); assert.equal(entranceFor({design: 'glass', inRoom: false, wasInRoom: true}), '');
console.log('PASS: animated GIF / WebP detection, crop maths (cover, clamp, rotation, zoom), 7 frames and 6 voice styles with server-safe ids, entrances by theme and settings');

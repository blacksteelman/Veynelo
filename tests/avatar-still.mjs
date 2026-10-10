// 13.0 part Е: animated avatars move only under the pointer (public/avatar-still.js) — the pure part.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {isAnimatedDataUrl} from '../public/avatar-still.js';
const b64 = bytes => Buffer.from(bytes).toString('base64');
const webp = (animated) => { const b = Buffer.alloc(40); b.write('RIFF', 0); b.writeUInt32LE(32, 4); b.write('WEBP', 8); b.write('VP8X', 12); b.writeUInt32LE(10, 16); b[20] = animated ? 0x02 : 0x00; return b; };
assert.equal(isAnimatedDataUrl('data:image/gif;base64,' + b64(Buffer.concat([Buffer.from('GIF89a'), Buffer.alloc(30)]))), true, 'a GIF avatar');
assert.equal(isAnimatedDataUrl('data:image/webp;base64,' + b64(webp(true))), true, 'an animated WebP');
assert.equal(isAnimatedDataUrl('data:image/webp;base64,' + b64(webp(false))), false, 'a still WebP is left alone');
assert.equal(isAnimatedDataUrl('data:image/png;base64,' + b64(Buffer.alloc(40))), false);
assert.equal(isAnimatedDataUrl('data:image/jpeg;base64,' + b64(Buffer.alloc(40))), false);
assert.equal(isAnimatedDataUrl('data:image/gif;base64,' + 'R0lGODlh' + 'A'.repeat(28 * 1024 * 1024)), true, 'a 20 MB GIF is recognised without choking');
for (const no of ['', null, 'https://example.org/a.gif', 'data:image/gif;base64,@@@']) assert.equal(isAnimatedDataUrl(no), false);
const css = fs.readFileSync(new URL('../public/system.css', import.meta.url), 'utf8'), app = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
assert.ok(/img\[data-animated\]\{[^}]*display:none/.test(css) && /:hover[^{]*img\[data-animated\]/.test(css), 'the moving picture is hidden until the pointer is over the person');
assert.ok(/installAvatarStill\(/.test(app), 'installed');
console.log('PASS: animated avatars — GIF and animated WebP are recognised, still pictures left alone; the moving picture shows only under the pointer');

// Screen share rules that do not need a browser: SDP start bitrate, codec order, stepping down on a weak computer.
import assert from 'node:assert/strict';
import {tuneVideoSdp, autoScreenCodecs, screenAdaptStep, screenAdaptNext, screenStartBitrate, screenCodecReason, screenQualityProfile, SCREEN_CODEC_ORDER, SCREEN_CODECS} from '../public/collaboration.js';

// --- start bitrate is added to every video codec, with or without an fmtp line; audio is untouched ---
const sdp = ['v=0', 'm=audio 9 UDP/TLS/RTP/SAVPF 111', 'a=rtpmap:111 opus/48000/2', 'a=fmtp:111 minptime=10;useinbandfec=1',
  'm=video 9 UDP/TLS/RTP/SAVPF 96 97 98 99 100', 'a=rtpmap:96 VP8/90000', 'a=rtpmap:97 rtx/90000', 'a=fmtp:97 apt=96',
  'a=rtpmap:98 H264/90000', 'a=fmtp:98 level-asymmetry-allowed=1;packetization-mode=1;profile-level-id=42e01f',
  'a=rtpmap:99 H265/90000', 'a=fmtp:99 level-id=93', 'a=rtpmap:100 AV1/90000', ''].join('\r\n');
const tuned = tuneVideoSdp(sdp);
assert.match(tuned, /a=fmtp:96 x-google-start-bitrate=3000;x-google-min-bitrate=300;x-google-max-bitrate=60000/, 'VP8 gets a new fmtp line');
assert.match(tuned, /a=fmtp:98 level-asymmetry-allowed=1;packetization-mode=1;profile-level-id=42e01f;x-google-start-bitrate=3000/, 'H264 keeps its parameters');
assert.match(tuned, /a=fmtp:99 level-id=93;x-google-start-bitrate=3000/, 'H265 is tuned too');
assert.match(tuned, /a=fmtp:100 x-google-start-bitrate=3000/, 'AV1 is tuned');
assert.match(tuned, /a=fmtp:97 apt=96\r\n/, 'rtx is left alone');
assert.match(tuned, /a=fmtp:111 minptime=10;useinbandfec=1\r\n/, 'audio is left alone');
assert.equal(tuneVideoSdp(tuned), tuned, 'tuning twice changes nothing');
assert.equal(tuneVideoSdp('v=0\r\nm=audio 9 X 111\r\n'), 'v=0\r\nm=audio 9 X 111\r\n', 'no video — untouched');
assert.equal(tuneVideoSdp(undefined), undefined);
assert.ok(tuned.split('\r\n').indexOf('a=fmtp:96 x-google-start-bitrate=3000;x-google-min-bitrate=300;x-google-max-bitrate=60000') === tuned.split('\r\n').indexOf('a=rtpmap:96 VP8/90000') + 1, 'new fmtp sits right after its rtpmap');

// --- codec order ---
assert.deepEqual(SCREEN_CODEC_ORDER.slice(0, 2), ['H265', 'H264'], 'negotiated default: hardware codecs first (an older client encodes with H.264, not software AV1)');
assert.deepEqual(autoScreenCodecs('motion').slice(0, 3), ['H265', 'H264', 'AV1']);
assert.deepEqual(autoScreenCodecs('detail').slice(0, 3), ['H265', 'AV1', 'H264']);
for (const id of ['auto', 'H265', 'AV1', 'H264']) assert.ok(SCREEN_CODECS.some(([x]) => x === id), `${id} can be chosen`);

// --- stepping down ---
const p = o => screenQualityProfile(o);
assert.equal(screenAdaptStep(p({quality: 1080, fps: 60}), {cpuSeconds: 4}), null, 'a short CPU spike changes nothing');
assert.deepEqual(screenAdaptStep(p({quality: 1080, fps: 60, priority: 'motion'}), {cpuSeconds: 6}), {quality: 1080, fps: 30, priority: 'motion', reason: 'cpu'}, 'frames first');
assert.equal(screenAdaptStep(p({quality: 1080, fps: 120}), {cpuSeconds: 8}).fps, 60);
assert.equal(screenAdaptStep(p({quality: 1080, fps: 30}), {cpuSeconds: 6}).quality, 720, 'then resolution');
assert.equal(screenAdaptStep(p({quality: 720, fps: 30}), {cpuSeconds: 6}).quality, 480);
assert.equal(screenAdaptStep(p({quality: 480, fps: 30}), {cpuSeconds: 60}), null, 'nothing below 480p / 30');
assert.equal(screenAdaptStep(p({quality: 1080, fps: 60}), {stalledSeconds: 4, codec: 'H265'}).codec, 'H264', 'a codec that produces no frames falls back to H.264');
assert.equal(screenAdaptStep(p({quality: 1080, fps: 60}), {stalledSeconds: 2, codec: 'AV1'}), null);
assert.equal(screenAdaptStep(p({quality: 1080, fps: 60}), {stalledSeconds: 10, codec: 'H264'}), null, 'H.264 has nowhere to fall back');
// --- start bitrate by quality ---
assert.deepEqual(screenStartBitrate(p({quality: 1080, fps: 60})), {start: 3000, min: 300, max: 30000});
assert.equal(screenStartBitrate(p({quality: 720, fps: 30})).start, 2000, '«Экономия» starts lower');
assert.equal(screenStartBitrate(p({quality: 480, fps: 30})).start, 800);
assert.match(tuneVideoSdp(sdp, screenStartBitrate(p({quality: 480, fps: 30}))), /x-google-start-bitrate=800;x-google-min-bitrate=300/);
// --- no hardware encoder → not picked automatically ---
assert.deepEqual(autoScreenCodecs('motion', {H265: false, AV1: false}).slice(0, 2), ['H264', 'VP9']);
assert.deepEqual(autoScreenCodecs('detail', {H265: false, AV1: true}).slice(0, 2), ['AV1', 'H264']);
assert.deepEqual(autoScreenCodecs('motion', {}).slice(0, 2), ['H265', 'H264'], 'unknown hardware changes nothing');
// --- reason shown under the player ---
assert.equal(screenCodecReason('H265', 'auto', 'motion', {H265: true}), 'авто, видеокарта');
assert.equal(screenCodecReason('H264', 'auto', 'motion', {H265: false, AV1: false}), 'авто');
assert.equal(screenCodecReason('H264', 'auto', 'motion', {H265: true}), 'авто: у зрителя нет HEVC');
assert.equal(screenCodecReason('H264', 'AV1', 'detail', {}), 'у зрителя нет AV1');
assert.equal(screenCodecReason('AV1', 'AV1', 'detail', {}), 'выбран вручную');
// --- down and back up, without a saw-tooth ---
const want = p({quality: 1080, fps: 60, priority: 'motion'});
assert.equal(screenAdaptNext(want, want, {cpuSeconds: 8, sinceStep: 5}), null, 'no step within 15 s of the last one');
assert.equal(screenAdaptNext(want, want, {cpuSeconds: 8, sinceStep: 20}).dir, 'down');
const low = p({quality: 720, fps: 30, priority: 'motion'});
assert.equal(screenAdaptNext(low, want, {clearSeconds: 10, sinceStep: 60}), null, 'not before 20 calm seconds');
assert.deepEqual(screenAdaptNext(low, want, {clearSeconds: 20, sinceStep: 60}), {quality: 1080, fps: 30, priority: 'motion', reason: 'recovered', dir: 'up'}, 'resolution comes back first');
assert.equal(screenAdaptNext(p({quality: 1080, fps: 30, priority: 'motion'}), want, {clearSeconds: 20, sinceStep: 60}).fps, 60, 'then frames');
assert.equal(screenAdaptNext(want, want, {clearSeconds: 300, sinceStep: 300}), null, 'never above what was chosen');
assert.equal(screenAdaptNext(p({quality: 480, fps: 30}), p({quality: 720, fps: 30}), {clearSeconds: 20, sinceStep: 60}).quality, 720);
console.log('PASS: SDP start bitrate (all video codecs, idempotent, audio untouched); codec order for auto / motion / detail; step-down on CPU and codec stall');

// --- 12.0: 1440p and 4K ---
{
  const {SCREEN_HEIGHTS, blackFrame} = await import('../public/collaboration.js');
  assert.deepEqual(SCREEN_HEIGHTS, [480, 720, 1080, 1440, 2160]);
  assert.deepEqual([p({quality: 1440, fps: 60}).width, p({quality: 1440, fps: 60}).height, p({quality: 1440, fps: 60}).bitrate], [2560, 1440, 25_600_000]);
  assert.deepEqual([p({quality: 2160, fps: 30}).width, p({quality: 2160, fps: 30}).bitrate], [3840, 28_000_000]);
  assert.equal(p({quality: 2160, fps: 120}).bitrate, 50_000_000, 'never above 50 Mbit/s');
  assert.equal(p({quality: 999, fps: 60}).height, 720, 'an unknown size falls back to 720p');
  assert.deepEqual(screenStartBitrate(p({quality: 2160, fps: 60})), {start: 6000, min: 300, max: 53760}, '4K opens at 6 Mbit/s and may go above the old 30 Mbit/s ceiling');
  // the ladder down, one rung at a time, frames first
  let cur = p({quality: 2160, fps: 60}); const seen = [];
  for (let i = 0; i < 8; i++) { const step = screenAdaptStep(cur, {cpuSeconds: 10}); if (!step) break; seen.push(step.quality + '/' + step.fps); cur = p(step); }
  assert.deepEqual(seen, ['2160/30', '1440/30', '1080/30', '720/30', '480/30']);
  // …and back up, one rung at a time, never above what was chosen
  const wanted = p({quality: 2160, fps: 60}); cur = p({quality: 720, fps: 30}); const up = [];
  for (let i = 0; i < 8; i++) { const step = screenAdaptNext(cur, wanted, {clearSeconds: 30}); if (!step) break; up.push(step.quality + '/' + step.fps); cur = p(step); }
  assert.deepEqual(up, ['1080/30', '1440/30', '2160/30', '2160/60']);
  assert.equal(screenAdaptNext(p({quality: 1440, fps: 60}), p({quality: 1440, fps: 60}), {clearSeconds: 60}), null);
  // black picture
  const px = (r, g, b, n = 16) => { const a = new Uint8ClampedArray(n * 4); for (let i = 0; i < n; i++) { a[i * 4] = r; a[i * 4 + 1] = g; a[i * 4 + 2] = b; a[i * 4 + 3] = 255; } return a; };
  assert.equal(blackFrame(px(0, 0, 0)), true); assert.equal(blackFrame(px(6, 4, 9)), true, 'almost black is black'); assert.equal(blackFrame(px(40, 0, 0)), false);
  const one = px(0, 0, 0); one[4 * 7 + 1] = 200; assert.equal(blackFrame(one), false, 'one bright pixel is a picture'); assert.equal(blackFrame(null), false);
  console.log('PASS (12.0): 1440p and 4K profiles, start bitrate, ladder down and up one rung at a time, black-frame detection');
}
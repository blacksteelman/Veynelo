// 12.0 block 11, pure parts: Opus FEC/DTX in the voice section, evening out other people's loudness, left/right on
// the field, «плохая связь», the click guard of the noise gate.
import assert from 'node:assert/strict';
import {tuneVoiceSdp, createAutoLevel, effectiveVolume, panFor, createLinkWatch, linkLine, LEVEL_MIN, LEVEL_MAX} from '../public/voice-tune.js';
import {createNoiseGate} from '../public/noise-gate.js';

// ---- SDP ----
const sdp = ['v=0', 'm=audio 9 UDP/TLS/RTP/SAVPF 111 63', 'a=rtpmap:111 opus/48000/2', 'a=fmtp:111 minptime=10;useinbandfec=1', 'a=rtpmap:63 red/48000/2',
  'm=video 9 UDP/TLS/RTP/SAVPF 96', 'a=rtpmap:96 VP8/90000', 'm=audio 9 UDP/TLS/RTP/SAVPF 111', 'a=rtpmap:111 opus/48000/2', 'a=fmtp:111 minptime=10;useinbandfec=1;stereo=1', ''].join('\r\n');
let out = tuneVoiceSdp(sdp, {fec: true, dtx: true}).split('\r\n');
assert.equal(out[3], 'a=fmtp:111 minptime=10;useinbandfec=1;usedtx=1', 'voice: FEC kept, DTX added, other parameters kept');
assert.equal(out[9], 'a=fmtp:111 minptime=10;useinbandfec=1;stereo=1', 'the second audio section (screen sound) is not touched');
out = tuneVoiceSdp(tuneVoiceSdp(sdp, {fec: true, dtx: true}), {fec: false, dtx: false}).split('\r\n');
assert.equal(out[3], 'a=fmtp:111 minptime=10;useinbandfec=0', 'FEC can be switched off and DTX removed again');
assert.equal(tuneVoiceSdp(sdp, {fec: true, dtx: false}), sdp, 'the default leaves a normal Chrome offer byte for byte the same');
const bare = ['v=0', 'm=audio 9 RTP 96', 'a=rtpmap:96 opus/48000/2', 'a=sendrecv'].join('\n');
assert.deepEqual(tuneVoiceSdp(bare, {fec: true}).split('\n'), ['v=0', 'm=audio 9 RTP 96', 'a=rtpmap:96 opus/48000/2', 'a=fmtp:96 useinbandfec=1', 'a=sendrecv'], 'a missing fmtp line is added right after the codec');
assert.equal(tuneVoiceSdp('v=0\r\nm=video 9 RTP 96\r\n'), 'v=0\r\nm=video 9 RTP 96\r\n'); assert.equal(tuneVoiceSdp(undefined), undefined);
assert.equal(tuneVoiceSdp('v=0\nm=audio 9 RTP 0\na=rtpmap:0 PCMU/8000\n'), 'v=0\nm=audio 9 RTP 0\na=rtpmap:0 PCMU/8000\n', 'no Opus — nothing to tune');

// ---- loudness of other people ----
const speak = (level, rms, seconds, id = 'a', from = 0) => { let g = 1; for (let t = 0; t <= seconds * 1000; t += 33) g = level.sample(id, {rms, speaking: true, now: from + t}); return g; };
let level = createAutoLevel();
assert.equal(level.gain('nobody'), 1);
assert.equal(speak(level, .03, .5), 1, 'half a second of speech is not enough to judge');
const quiet = speak(createAutoLevel(), .03, 12); assert.ok(quiet > 1.6 && quiet <= LEVEL_MAX, 'a quiet person is turned up: ' + quiet);
const loud = speak(createAutoLevel(), .3, 6); assert.ok(loud < .75 && loud >= LEVEL_MIN, 'a loud person is turned down: ' + loud);
const normal = speak(createAutoLevel(), .09, 10); assert.ok(Math.abs(normal - 1) < .05, 'a normal voice is left alone: ' + normal);
assert.ok(speak(createAutoLevel(), .001, 20) === 1, 'near-silence teaches nothing');
level = createAutoLevel(); const before = speak(level, .03, 12);
for (let t = 12000; t < 40000; t += 33) level.sample('a', {rms: .0005, speaking: false, now: t});
assert.equal(level.gain('a'), before, 'pauses do not move the gain');
const down = createAutoLevel(), up = createAutoLevel(); assert.ok((1 - speak(down, .3, 2)) / (1 - LEVEL_MIN) > (speak(up, .03, 2) - 1) / (LEVEL_MAX - 1) * 2, 'turning down goes at least twice as fast (as a share of the way) as turning up');
level.forget('a'); assert.equal(level.gain('a'), 1);
assert.deepEqual([effectiveVolume(100, 1.5), effectiveVolume(100, 3), effectiveVolume(150, 2), effectiveVolume(0, 2), effectiveVolume(80, .5), effectiveVolume(100, 1.5, false), effectiveVolume(2, .1)], [150, 200, 200, 0, 40, 100, 1],
  'your slider times the automatic gain, capped at 200 %, a muted person stays muted, never silent by automation');

// ---- left / right ----
assert.deepEqual([panFor(0, 400), panFor(400, 400), panFor(-200, 400), panFor(9000, 400), panFor(NaN, 400), panFor(10, 0)], [0, .7, -.35, .7, 0, 0]);

// ---- «плохая связь» ----
let watch = createLinkWatch();
assert.deepEqual(watch.update(0, [{id: 'a', quality: 'poor'}, {id: 'b', quality: 'good'}, {id: 'c', quality: 'good'}]), []);
assert.deepEqual(watch.update(5000, [{id: 'a', quality: 'poor'}, {id: 'b', quality: 'good'}, {id: 'c', quality: 'good'}]), []);
assert.deepEqual(watch.update(10000, [{id: 'a', quality: 'poor'}, {id: 'b', quality: 'good'}, {id: 'c', quality: 'good'}]), [{kind: 'peer', id: 'a'}], 'three poor checks in a row: say whose link it is');
assert.deepEqual(watch.update(15000, [{id: 'a', quality: 'poor'}, {id: 'b', quality: 'good'}, {id: 'c', quality: 'good'}]), [], 'not again for two minutes');
assert.deepEqual(watch.update(131000, [{id: 'a', quality: 'poor'}, {id: 'b', quality: 'good'}, {id: 'c', quality: 'good'}]), [{kind: 'peer', id: 'a'}]);
watch = createLinkWatch(); const allBad = [{id: 'a', quality: 'poor'}, {id: 'b', quality: 'poor'}, {id: 'c', quality: 'good'}];
watch.update(0, allBad); watch.update(1, allBad);
assert.deepEqual(watch.update(2, allBad), [{kind: 'self'}], 'most people bad at once: it is your own connection, said once and not per person');
assert.deepEqual(watch.update(3, allBad), []);
watch = createLinkWatch(); watch.update(0, [{id: 'a', quality: 'poor'}]); watch.update(1, [{id: 'a', quality: 'fair'}]); watch.update(2, [{id: 'a', quality: 'poor'}]);
assert.deepEqual(watch.update(3, [{id: 'a', quality: 'poor'}]), [], 'a good check in between resets the count');
assert.deepEqual(watch.update(4, [{id: 'a', quality: 'poor'}]), [{kind: 'peer', id: 'a'}], 'with one other person there is no way to tell whose side it is — name the person');
assert.equal(linkLine({rttMs: 48, lossPct: .5, quality: 'good', route: 'direct'}), 'задержка 48 мс · потери 0,5 % · связь хорошая');
assert.equal(linkLine({rttMs: 310, remoteRttMs: 280, lossPct: 2, remoteLossPct: 7.25, quality: 'poor', route: 'turn'}), 'задержка 310 мс · потери 7,3 % · связь плохая · через резервный сервер');
assert.equal(linkLine({}), 'связь проверяется'); assert.equal(linkLine(null), '');

// ---- the click guard ----
const RATE = 48000, BLOCK = 128;
function run(gate, samples) { const outAll = new Float32Array(samples.length); for (let i = 0; i + BLOCK <= samples.length; i += BLOCK) { const o = new Float32Array(BLOCK); gate.process(samples.subarray(i, i + BLOCK), o); outAll.set(o, i); } return outAll; }
const energy = (a, from = 0, to = a.length) => { let s = 0; for (let i = from; i < to; i++) s += a[i] * a[i]; return s; };
const closed = mode => { const g = createNoiseGate(RATE); g.setMode('balanced'); g.setMode(mode); run(g, new Float32Array(RATE)); return g; };   // one second of silence closes the gate
const click = new Float32Array(RATE / 2); for (let i = 0; i < RATE * .015; i++) click[i] = (Math.random() * 2 - 1) * .5 * Math.exp(-i / (RATE * .004));   // a 15 ms decaying burst
const voice = new Float32Array(RATE / 2); for (let i = 0; i < voice.length; i++) voice[i] = Math.sin(i / RATE * 2 * Math.PI * 180) * .12;
const plainClick = energy(run(closed({clicks: false}), click)) / energy(click), guardedClick = energy(run(closed({clicks: true}), click)) / energy(click);
assert.ok(plainClick > .04, 'without the guard a click opens the gate (its first milliseconds are softened by the attack): ' + plainClick.toFixed(3));
assert.ok(guardedClick < .002 && guardedClick < plainClick / 20, 'with the guard a click stays behind the closed gate (−27 dB or more, 13 dB better than without): ' + guardedClick.toFixed(5));console.log('click energy passed: plain ' + (10 * Math.log10(plainClick)).toFixed(1) + ' dB, guarded ' + (10 * Math.log10(guardedClick)).toFixed(1) + ' dB');
const guardedVoice = run(closed({clicks: true}), voice);
assert.ok(energy(guardedVoice, RATE * .1) / energy(voice, RATE * .1) > .95, 'speech passes untouched after its first tenth of a second');
assert.ok(energy(guardedVoice, 0, RATE * .1) / energy(voice, 0, RATE * .1) > .3, 'only the very beginning is softer');
const speakingGate = closed({clicks: true}); run(speakingGate, voice); const during = run(speakingGate, click);
assert.ok(energy(during) / energy(click) > .5, 'while you speak the guard does nothing');
const offGate = closed({clicks: true}); offGate.setMode('off'); run(offGate, new Float32Array(RATE / 10)); assert.ok(energy(run(offGate, click)) / energy(click) > .99, 'gate switched off: nothing is held back');
{ const {allowedPercent} = await import('../public/voice-tune.js'); assert.equal(allowedPercent(100, {canSpeak: false}), 0, 'a person without the word is not played'); assert.equal(allowedPercent(100, {canSpeak: false, owner: true}), 100, 'the owner always has the word'); assert.equal(allowedPercent(80, {canSpeak: true}), 80); assert.equal(allowedPercent(80, {}), 80, 'old servers that say nothing: as before'); }
console.log('PASS: Opus FEC/DTX only in the voice section; auto level (quiet up, loud down, pauses ignored, limits); effective volume; pan; «плохая связь» (person / own link, cooldown); link line; click guard (click −20 dB, speech kept)');

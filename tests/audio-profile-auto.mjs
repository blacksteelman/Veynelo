// 15.0: the sound profile suggested from the devices and the noise around
import assert from 'node:assert/strict';
import {suggestAudioProfile, noiseFloorDb, AUDIO_PROFILES, NOISE_LOUD, NOISE_QUIET} from '../public/settings-extra.js';
const s = o => suggestAudioProfile(o).id;
assert.equal(s({output: 'Наушники (HyperX Cloud II)', input: 'Микрофон (HyperX Cloud II)', noiseDb: -50}), 'headphones');
assert.equal(s({output: 'Headphones (WH-1000XM4)', input: 'Headset', noiseDb: -30}), 'noisy', 'headphones in a loud place');
assert.equal(s({output: 'Наушники (Arctis 7)', input: 'Microphone (Blue Yeti)', noiseDb: -70}), 'studio', 'a good microphone, quiet, headphones');
assert.equal(s({output: 'Наушники (Arctis 7)', input: 'Microphone (Blue Yeti)', noiseDb: -50}), 'headphones', 'not quiet enough for no processing');
assert.equal(s({output: 'Динамики (Realtek Audio)', input: 'Микрофон (Realtek)', noiseDb: -55}), 'speakers');
assert.equal(s({output: 'LG TV (HDMI)', input: 'USB Mic', noiseDb: -70}), 'speakers', 'speakers never get the profile without echo control');
assert.equal(s({output: '', input: '', noiseDb: -55}), 'home', 'nothing known: the ordinary profile');
assert.equal(s({output: '', input: '', noiseDb: -20}), 'speakers', 'nothing known and loud: the careful one');
assert.equal(s({}), 'home'); assert.ok(suggestAudioProfile({}).why.includes('не удалось'), 'says when the noise was not measured');
assert.equal(s({output: 'Динамики', input: 'Headset Microphone (Jabra)', noiseDb: -50}), 'speakers', 'the output decides when it says speakers');
for (const o of [{output: 'Headphones', noiseDb: NOISE_LOUD + 1}, {output: 'Speakers', noiseDb: NOISE_QUIET - 1}, {}]) assert.ok(AUDIO_PROFILES[s(o)], 'always an existing profile');
// only profiles that keep the echo under control may be suggested for speakers or the unknown
for (const o of [{output: 'Speakers'}, {output: ''}, {output: 'Монитор', noiseDb: -80}]) assert.equal(AUDIO_PROFILES[s(o)].keys['voxora-echo'], '1');
assert.equal(noiseFloorDb([]), null); assert.equal(noiseFloorDb([.1, .1, .1]), null, 'too little heard');
assert.equal(noiseFloorDb(Array(20).fill(.001)), -60); assert.equal(noiseFloorDb([...Array(8).fill(.001), ...Array(32).fill(.3)]), -60, 'speech does not count: the quiet fifth does');
assert.equal(noiseFloorDb(Array(10).fill(0)), -100);
console.log('PASS: audio-profile-auto — headphones, speakers, noise, a good microphone; never without echo control on speakers');

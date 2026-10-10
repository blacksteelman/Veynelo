// 15.0: a person's own sounds — only small audio files are taken, and they live in the local storage only
import assert from 'node:assert/strict';
import {readOwnSounds, ownSoundProblem, createOwnSounds, OWN_SOUND_LIMIT, OWN_SOUND_KEY} from '../public/own-sounds.js';
const wav = 'data:audio/wav;base64,UklGRiQAAABXQVZF';
assert.deepEqual(readOwnSounds(JSON.stringify({'theme-hover': wav})), {'theme-hover': wav});
assert.deepEqual(readOwnSounds('{broken'), {}); assert.deepEqual(readOwnSounds(null), {}); assert.deepEqual(readOwnSounds('[1,2]'), {});
assert.deepEqual(readOwnSounds({'theme-hover': 'data:text/html;base64,PGI+'}), {}, 'not audio — dropped');
assert.deepEqual(readOwnSounds({'theme-hover': 'https://example.org/a.wav'}), {}, 'nothing is ever fetched from the network');
assert.deepEqual(readOwnSounds({'BAD KIND': wav, '__proto__': wav}), {}, 'odd names are dropped');
assert.deepEqual(readOwnSounds({'theme-select': 'data:audio/wav;base64,' + 'A'.repeat(OWN_SOUND_LIMIT * 2)}), {}, 'too big — dropped');
assert.equal(ownSoundProblem({type: 'audio/wav', size: 2000, name: 'a.wav'}), ''); assert.equal(ownSoundProblem({type: '', size: 2000, name: 'a.WAV'}), '', 'the extension is enough');
assert.ok(ownSoundProblem({type: 'image/png', size: 10, name: 'a.png'})); assert.ok(ownSoundProblem({type: 'audio/wav', size: OWN_SOUND_LIMIT + 1, name: 'a.wav'})); assert.ok(ownSoundProblem({type: 'audio/wav', size: 0, name: 'a.wav'}));
const mem = new Map(), storage = {getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v)};
mem.set(OWN_SOUND_KEY, JSON.stringify({'theme-hover': wav, 'x': 'junk'}));
const own = createOwnSounds({storage}); assert.ok(own.has('theme-hover')); assert.ok(!own.has('x')); assert.deepEqual(own.kinds(), ['theme-hover']);
own.remove('theme-hover'); assert.ok(!own.has('theme-hover')); assert.equal(mem.get(OWN_SOUND_KEY), '{}');
assert.equal(await own.play(null, null, 'theme-hover'), 0, 'nothing of one\'s own — the built-in sound plays');
console.log('PASS: own-sounds — only small audio files, kept locally, never fetched');

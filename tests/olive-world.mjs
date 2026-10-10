// «Олива» backdrop rules (olive-world.js) and its extra cues (theme-sounds.js): pure parts only.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {oliveFps, ember, ribs, RIBS} from '../public/olive-world.js';
import {hasThemeCue} from '../public/theme-sounds.js';

assert.equal(oliveFps({fx: 'full'}), 30, 'full effects: 30 frames');
assert.equal(oliveFps({fx: 'balanced'}), 15, 'balanced: half the rate');
assert.equal(oliveFps({fx: 'eco'}), 0, 'economy mode: one still frame');
assert.equal(oliveFps({fx: 'full', motion: 'off'}), 0, 'animations switched off: still');
assert.equal(oliveFps({fx: 'full', reduced: true}), 0, 'the system asks for less motion: still');
assert.equal(oliveFps({fx: 'full', hidden: true}), 0, 'hidden window: nothing is drawn');
assert.equal(oliveFps(), 30);
assert.equal(oliveFps({fx: 'full', blurred: true}), 0, 'the window is not in focus: the picture rests');
assert.equal(oliveFps({fx: 'full', still: true}), 0, '«Движение фона» switched off: still');
for (const t of [0, 1.3, 7.69, 500]) { const r = ribs(t); assert.equal(r.length, RIBS);
  for (let i = 1; i < r.length; i++) assert.ok(r[i].scale > r[i - 1].scale, 'ribs are drawn far to near');
  for (const x of r) assert.ok(x.fade >= 0 && x.fade <= 1 && x.depth > 0 && x.depth <= 1, 'sane rib'); assert.ok(r[0].fade < .45 && r[r.length - 1].fade <= 1, 'the farthest rib fades in instead of popping'); }
assert.ok(ribs(2)[4].scale > ribs(0)[4].scale, 'the hall comes towards the viewer');

for (let seed = 1; seed <= 70; seed++) for (const t of [0, 3.7, 42, 600, 86400]) {
  const e = ember(seed, t, 900, 500);
  assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y), 'finite position');
  assert.ok(e.x > -60 && e.x < 960 && e.y > -80 && e.y < 540, `ember stays near the picture: ${JSON.stringify(e)}`);
  assert.ok(e.alpha >= 0 && e.alpha <= 1 && e.size > 0 && e.size < 4, 'sane brightness and size');
  assert.deepEqual(ember(seed, t, 900, 500), e, 'the same seed and time give the same ember (no hidden state)');
}
const a = ember(5, 10, 900, 500), b = ember(5, 11, 900, 500);
assert.ok(b.y < a.y || b.y > 400, 'embers rise (or have just been born again at the bottom)');

for (const cue of ['theme-boot', 'theme-deny', 'theme-confirm', 'theme-hover', 'theme-select', 'theme-menu-up', 'theme-menu-down']) assert.ok(hasThemeCue(cue, 'olive'), cue + ' exists for Olive');

// Original work only: no game files, names or marks in the module, nothing loaded from outside.
const src = fs.readFileSync(new URL('../public/olive-world.js', import.meta.url), 'utf8');
assert.ok(!/half[- ]?life|valve|lambda|\.wav|\.mp3|\.ogg|fetch\(|new Audio|new Image/i.test(src), 'the backdrop is drawn in code and the sounds are synthesized');
{ const { OLIVE_SCENES } = await import('../public/olive-world.js'); assert.deepEqual(OLIVE_SCENES, ['menu', 'hall', 'skyline', 'haze'], 'four backdrops; a stored «wall» falls back to «menu»'); assert.ok(/ArrowDown/.test(src) && /'Профиль'/.test(src), 'the menu is walked with arrows; the profile line is called «Профиль»'); }
console.log('PASS: Olive backdrop — frame rate by settings (30 / 15 / still), embers deterministic and inside the picture, extra cues present, nothing loaded from files');

// 14.0.1: the drag strip is built in the gaps between pressable things (public/frame-drag.js) — rules.
import assert from 'node:assert/strict';
import {dragSegments} from '../public/frame-drag.js';
assert.deepEqual(dragSegments(1280, []), [{left: 0, width: 1280}], 'nothing pressable: the whole band drags');
// the header from the owner's screenshot: brand on the left, five buttons in the middle, window buttons on the right
const header = [{left: 18, right: 174}, {left: 626, right: 662}, {left: 670, right: 706}, {left: 714, right: 752}, {left: 758, right: 794}, {left: 802, right: 838}, {left: 846, right: 968}, {left: 1142, right: 1280}];
const segs = dragSegments(1280, header);
for (const b of header) for (const s of segs) assert.ok(s.left + s.width <= b.left || s.left >= b.right, `no drag piece over the button ${b.left}–${b.right}: ${JSON.stringify(s)}`);
assert.ok(segs.some(s => s.width > 300), 'the empty stretch of the header still drags the window');
assert.ok(segs.reduce((n, s) => n + s.width, 0) > 600, 'most of the free band drags');
assert.deepEqual(dragSegments(400, [{left: 0, right: 400}]), [], 'a band full of buttons has no drag piece');
assert.deepEqual(dragSegments(300, [{left: 100, right: 110}, {left: 112, right: 130}], {pad: 0, min: 16}), [{left: 0, width: 100}, {left: 130, width: 170}], 'a 2 px slit between buttons is not a drag piece');
assert.deepEqual(dragSegments(300, [{left: 250, right: 500}, {left: -40, right: 20}], {pad: 0}), [{left: 20, width: 230}], 'things that stick out of the window are clipped');
console.log('PASS: frame drag — pieces only in the gaps, never over a button; empty header still drags; tiny slits skipped');

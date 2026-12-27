import test from 'node:test';
import assert from 'node:assert/strict';
import {SCHEMES,DESIGN_PRESETS,accentTextColor,normalizeDesign} from '../public/design.js';
import {semanticPalette,contrast} from '../public/next/color.js';
import {escapeText} from '../public/next/controls.js';
import {emojiArt} from '../public/next/emoji.js';
test('all original surfaces have a selectable preset',()=>{
  assert.equal(Object.keys(SCHEMES).length,13);
  assert.deepEqual(new Set(Object.keys(SCHEMES)),new Set(Object.values(DESIGN_PRESETS).map(p=>p.surface)));
});
test('ink and status contrast, even on extreme custom accents',()=>{
  for(const [theme,modes] of Object.entries(SCHEMES)) for(const [mode,scheme] of Object.entries(modes)) {
    for(const color of ['#001030','#474797','#ffffee','#ff9c62','#00ff00','#000000','#ffffff','#808080']){
      const p=semanticPalette(scheme,color,theme==='glass'&&mode==='dark');
      for(const role of ['ink','muted','detail','action','danger','success','caution','highlight','focus']) {
        for(const bg of ['panel','raised','canvas']) {
          assert.ok(contrast(p[role],p[bg])>=(role==='focus'?3:4.5),[theme,mode,role,bg,color].join(' '));
        }
      }
      assert.ok(contrast(color,accentTextColor(color))>=4.5);
    }
  }
});
test('theme tokens and unknown emoji never become markup',()=>{
  assert.equal(normalizeDesign({accent:'url(https://example.org/)'}).accent,'#ff9c62');
  assert.equal(emojiArt('<i>',escapeText),'&lt;i&gt;');
  assert.match(emojiArt('👋',escapeText),/^<img.*\/vendor\/fluent\/waving_hand\.svg.*alt="👋"/);
});

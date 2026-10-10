import assert from 'node:assert/strict';
import {selectorIsDead, splitSelectors, prune} from '../tools/prune-themes.mjs';
assert.equal(selectorIsDead('html[data-design=terminal] .a'), true);
assert.equal(selectorIsDead('html[data-design="zone"]:not(#v) .a'), true);
assert.equal(selectorIsDead('html[data-design=olive] .a'), false);
assert.equal(selectorIsDead('.a'), false);
assert.equal(selectorIsDead('html:not([data-design=terminal]) .a'), false, 'a rule for everything except a removed look stays');
assert.equal(selectorIsDead('html:is([data-design=zone],[data-design=terminal]) .a'), true);
assert.equal(selectorIsDead('html:is([data-design=zone],[data-design=olive]) .a'), false, 'shared with a kept look');
assert.equal(selectorIsDead('html[data-design=neon]:not([data-color-scheme=light]) .a'), true);
assert.deepEqual(splitSelectors('a:is(b,c),d[x="1,2"],e'), ['a:is(b,c)', 'd[x="1,2"]', 'e']);
const src = `.keep{color:red}
html[data-design=terminal] .x{color:lime}
html[data-design=zone] .y,html[data-design=olive] .y{color:tan}
@media (max-width:700px){html[data-design=neon] .z{top:0}.keep2{left:0}}
@media (min-width:9px){html[data-design=hearth] .q{top:0}}
@keyframes spin{from{rotate:0}to{rotate:1turn}}
/* html[data-design=terminal] in a comment */
.s::after{content:"}{[data-design=zone]"}`;
const r = prune(src);
assert.equal(r.removedRules, 3); assert.equal(r.trimmedSelectors, 1);
assert.ok(r.css.includes('.keep{color:red}') && r.css.includes('html[data-design=olive] .y{color:tan}') && r.css.includes('.keep2{left:0}') && r.css.includes('@keyframes spin{from{rotate:0}to{rotate:1turn}}') && r.css.includes('content:"}{[data-design=zone]"') && r.css.includes('in a comment'));
assert.ok(!r.css.includes('.x{') && !r.css.includes('.z{') && !r.css.includes('min-width:9px') && !r.css.includes('data-design=zone] .y'));
assert.equal(prune(r.css).css, r.css, 'a second pass changes nothing');
console.log('PASS: prune-themes — only rules that need a removed look go; shared, negated, commented and quoted ones stay; empty @media goes; idempotent');

// 15.0: which style rules the cleaner may remove
import assert from 'node:assert/strict';
import {prune, hiddenSelector, deadSelector, HIDDEN} from '../tools/prune-dead-css.mjs';
const live = n => !/^gone/.test(n), run = css => prune(css, live).css.replace(/\s+/g, ' ').trim();
assert.equal(run('.a{color:red}.gone-x{color:blue}'), '.a{color:red}');
assert.equal(run('.a,.gone-x{color:red}'), '.a{color:red}', 'only the dead alternative goes');
assert.equal(run('.a:not(.gone-x){color:red}'), '.a:not(.gone-x){color:red}', 'a negated dead class keeps the rule');
assert.equal(run('.room-shell .chat{color:red}.chat{color:blue}'), '.chat{color:blue}', 'a rule under a hidden container goes');
assert.equal(run(':is(.room-shell,.modal) .x{color:red}'), ':is(.room-shell,.modal) .x{color:red}', 'a list with a living alternative stays');
assert.equal(run('.x:not(.room-shell){color:red}'), '.x:not(.room-shell){color:red}');
assert.equal(run('@media (max-width:700px){.control-dock{left:0}}'), '', 'a media block left empty goes too');
assert.equal(run('@media (max-width:700px){.control-dock{left:0}.a{top:0}}'), '@media (max-width:700px){.a{top:0}}');
assert.equal(run('@keyframes spin{to{transform:rotate(1turn)}}.a{animation:spin 1s}'), '@keyframes spin{to{transform:rotate(1turn)}}.a{animation:spin 1s}', 'keyframes are never touched');
assert.equal(run('.a{content:"}.room-shell{"}'), '.a{content:"}.room-shell{"}', 'braces inside a string are text');
assert.equal(run('/* .room-shell */.a{color:red}'), '/* .room-shell */.a{color:red}');
assert.equal(prune('.room-shell .chat{color:red}', live, false).css, '.room-shell .chat{color:red}', 'hidden containers can be switched off');
assert.ok(hiddenSelector('.voxora-v5 .x') && !hiddenSelector('.voxora-v55 .x'), 'a class is matched whole'); assert.ok(!hiddenSelector('.person-card'), 'the profile window shares this name — it stays');
assert.ok(!HIDDEN.has('workspace-v6') && !HIDDEN.has('lobby-v55') && !HIDDEN.has('product-v7'), 'the entry form and the catalogue still live under these');
assert.ok(deadSelector('.gone-a .b', live) && !deadSelector('.b', live));
// 15.0, the mistake that cost the title strip: a dead class inside a list of alternatives must not take the rule with it
assert.equal(run('html.own :is(button,a,.gone-person,.gone-knob){-webkit-app-region:no-drag}'), 'html.own :is(button,a,.gone-person,.gone-knob){-webkit-app-region:no-drag}');
assert.equal(run('.a:where(.gone-x,.b){top:0}'), '.a:where(.gone-x,.b){top:0}'); assert.equal(run('.a:has(.gone-x){top:0}'), '.a:has(.gone-x){top:0}');
assert.equal(run(':is(.gone-x) .gone-y{top:0}'), '', 'a dead requirement outside the list still removes the rule');
// 15.0, the second mistake: a list must be cut only at commas outside every bracket, and nothing unbalanced may be written
{ const {splitSelectors, balanced} = await import('../tools/prune-dead-css.mjs');
  assert.deepEqual(splitSelectors(':is(.a, .b:not(.c)) .d, .e'), [':is(.a, .b:not(.c)) .d', ' .e']); assert.deepEqual(splitSelectors('a[title="x,y"], b'), ['a[title="x,y"]', ' b']);
  assert.ok(balanced(':is(.a,.b:not(.c)) .d') && !balanced(':is(.a') && !balanced('.b:not(.c)) .d'));
  for (const css of [':is(.a, .gone-b:not(.c)) .d{top:0}', ':is(.gone-a, .b:not(.c)) .d,.gone-z{top:0}', '.x:not(:is(.gone-a,.b)) .y,.gone-q{top:0}', ':where(.a,:is(.gone-b,.c:not(.gone-d))) i{top:0}.k{left:0}']) {
    const out = prune(css, live).css; let d = 0; for (const c of out) { if (c === '(') d++; if (c === ')') d--; assert.ok(d >= 0, 'never a stray bracket: ' + out); } assert.equal(d, 0, 'brackets balance: ' + out); }
  assert.equal(run(':is(.a, .b:not(.c)) .d,.gone-z{top:0}'), ':is(.a, .b:not(.c)) .d{top:0}'); assert.equal(run('.x:not(:is(.gone-a,.b)) .y{top:0}'), '.x:not(:is(.gone-a,.b)) .y{top:0}', 'nested groups never kill a rule'); }
console.log('PASS: prune-dead-css — dead classes and hidden containers go; lists, negations, strings, comments and keyframes stay');

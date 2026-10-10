// 15.0: which menu sound an element asks for in «Олива»
import assert from 'node:assert/strict';
import {cueFor, PRESSABLE} from '../public/olive-sounds.js';
import {hasThemeCue} from '../public/theme-sounds.js';
const el = (o = {}) => ({disabled: false, getAttribute: k => o[k] ?? null, matches: sel => Boolean(o.tab) && sel.includes('[role=tab]'), ...o});
assert.equal(cueFor('over', el()), 'theme-hover'); assert.equal(cueFor('press', el()), 'theme-select'); assert.equal(cueFor('press', el({tab: true})), 'theme-tab'); assert.equal(cueFor('slide', el()), 'theme-hover');
assert.equal(cueFor('press', el({disabled: true})), '', 'a disabled thing is silent'); assert.equal(cueFor('press', el({'aria-disabled': 'true'})), ''); assert.equal(cueFor('over', null), ''); assert.equal(cueFor('what', el()), '');
for (const k of ['theme-hover', 'theme-select', 'theme-tab', 'theme-menu-up', 'theme-menu-down', 'theme-confirm', 'theme-deny', 'theme-boot', 'start', 'join', 'leave', 'message', 'mention', 'mute', 'unmute', 'deafen', 'undeafen', 'ptt-on', 'ptt-off', 'hand', 'reaction', 'greet', 'status', 'connected', 'disconnected', 'game-win'])
  assert.ok(hasThemeCue(k, 'olive'), 'Olive has its own «' + k + '»');
assert.ok(!hasThemeCue('theme-hover', 'glass'), 'the main theme keeps its own quiet interface');
assert.ok(PRESSABLE.includes('button') && PRESSABLE.includes('[role=tab]'));
console.log('PASS: olive-sounds — every interface event has its own Olive sound; disabled things are silent');

// 14.0 В3: the left panel's width — rules (public/nav-width.js).
import assert from 'node:assert/strict';
import {clampNav, nearEdge, NAV_DEFAULT, NAV_MIN, NAV_MAX, NAV_FOLDED} from '../public/nav-width.js';
assert.equal(clampNav(208, 1280), 208); assert.equal(clampNav(90, 1280), NAV_FOLDED, 'dragged past the half: folded to icons'); assert.equal(clampNav(150, 1280), NAV_MIN); assert.equal(clampNav(64, 1280), NAV_FOLDED, 'the folded width is remembered as it is'); assert.equal(clampNav(900, 1920), NAV_MAX);
assert.equal(clampNav(340, 1000), 300, 'never more than 30 % of the window'); assert.equal(clampNav(340, 500), NAV_MIN, 'a narrow window keeps the minimum');
assert.equal(clampNav('abc', 1280), NAV_DEFAULT); assert.equal(clampNav('260', 1280), 260, 'a saved string is read');
assert.equal(nearEdge(210, {right: 208, width: 208}), true); assert.equal(nearEdge(220, {right: 208, width: 208}), false);
assert.equal(nearEdge(66, {right: 64, width: 64}), true, 'the folded panel can be dragged back'); assert.equal(nearEdge(2, {right: 0, width: 0}), false, 'a hidden panel has no edge'); assert.equal(nearEdge(10, null), false);
console.log('PASS: left panel width — limits (176–360 px, at most 30 % of the window), bad values, the edge is caught within 5 px');

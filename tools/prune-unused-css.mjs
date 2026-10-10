// Removes style rules of things that never appeared on screen, from what the pages really used
// (tests/css-coverage-run.mjs writes that while the desktop tests walk through every screen and window).
//
// A rule goes only when BOTH are true:
//   1. it matched nothing during the whole walk;
//   2. none of its selectors ends in something that was seen — the "subject" of a selector is its last compound
//      («.a .b:hover» → b); if any rule with the same subject was used anywhere, this rule is kept: it is another
//      state, size or theme of a thing that does exist (a hover, a phone width, an error) and the walk merely did not
//      catch it in that state.
// So only whole families that were never drawn leave — the old lobby and the old room under the new screens.
// At-rules other than @media/@supports/@container/@layer (keyframes, fonts) are never touched.
// Run: node tools/prune-unused-css.mjs <coverage folder> [--write]
import fs from 'node:fs';import path from 'node:path';
import {splitSelectors, balanced} from './prune-dead-css.mjs';
const pub = new URL('../public/', import.meta.url);
export const OLD_FILES = ['base.css', 'system.css', 'ui.css', 'themes.css', 'features.css', 'motion.css', 'glass.css'];
// the last compound of a selector, reduced to what names the thing: its classes and id, or its tag when it has neither
export function subjectKeys(selector) {
  let s = selector.trim(), prev; do { prev = s; s = s.replace(/\((?:[^()])*\)/g, ''); } while (s !== prev);   // functional groups say how, not what
  s = s.replace(/::?[\w-]+/g, '').replace(/\[[^\]]*\]/g, '');
  const last = s.split(/[\s>+~]+/).filter(Boolean).pop() || '';
  const keys = [...last.matchAll(/[.#][A-Za-z_][\w-]*/g)].map(m => m[0]);
  if (keys.length) return keys;
  const tag = (/^[A-Za-z][\w-]*/.exec(last) || ['*'])[0].toLowerCase(); return ['<' + tag + '>'];
}
// every style rule of a sheet with the offset it starts at (the same offset the browser reports), also inside @media & co.
export function rulesOf(css) { const out = [];
  const walk = (text, base) => { let depth = 0, from = 0, inC = false, q = '';
    for (let i = 0; i < text.length; i++) { const c = text[i];
      if (inC) { if (c === '*' && text[i + 1] === '/') { inC = false; i++; } continue; }
      if (q) { if (c === '\\') i++; else if (c === q) q = ''; continue; }
      if (c === '/' && text[i + 1] === '*') { inC = true; i++; continue; }
      if (c === '"' || c === "'") { q = c; continue; }
      if (c === '{') depth++; else if (c === '}') { depth--; if (depth === 0) {
        const raw = text.slice(from, i + 1), lead = raw.length - raw.replace(/^(?:\s|\/\*[\s\S]*?\*\/)*/, '').length, open = raw.indexOf('{', lead), sel = raw.slice(lead, open).trim();
        const start = base + from + lead, end = base + i + 1;
        if (sel.startsWith('@')) { if (/^@(media|supports|layer|container)\b/.test(sel)) walk(raw.slice(open + 1, -1), base + from + open + 1); }
        else out.push({start, end, selector: sel});
        from = i + 1; } } } };
  walk(css, 0); return out; }
export function plan(css, usedStarts) {
  const rules = rulesOf(css), used = new Set(usedStarts), seen = new Set();
  // the browser reports the start of the selector text; a rule is "used" when a reported offset falls on its selector
  const isUsed = r => { for (let o = r.start; o < r.start + Math.min(r.selector.length + 1, 4); o++) if (used.has(o)) return true; return false; };
  for (const r of rules) { r.used = isUsed(r); if (r.used && balanced(r.selector)) for (const part of splitSelectors(r.selector)) for (const k of subjectKeys(part)) seen.add(k); }
  return {rules, seen};
}
export function pruneUnused(css, rules, seen) {
  const cut = rules.filter(r => !r.used && balanced(r.selector) && !splitSelectors(r.selector).some(part => subjectKeys(part).some(k => seen.has(k)))).sort((a, b) => b.start - a.start);
  let out = css; for (const r of cut) out = out.slice(0, r.start) + out.slice(r.end);
  // a @media (or the like) block that lost every rule
  let prev; do { prev = out; out = out.replace(/@(?:media|supports|container|layer)[^{}]*\{\s*\}/g, ''); } while (out !== prev);
  return {css: out, removed: cut.length};
}
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  const dir = process.argv[2], write = process.argv.includes('--write'); if (!dir || !fs.existsSync(dir)) { console.error('usage: node tools/prune-unused-css.mjs <coverage folder> [--write]'); process.exit(2); }
  const used = {}; let pages = 0; for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json'))) { let d; try { d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch { continue; } pages++; for (const [k, v] of Object.entries(d)) { const s = used[k] ||= new Set(); for (const o of v) s.add(o); } }
  // what was seen anywhere counts for every file: a thing styled in two files is one thing
  const plans = {}, seen = new Set(); let usedRules = 0, allRules = 0;
  for (const f of OLD_FILES) { const css = fs.readFileSync(new URL(f, pub), 'utf8'), p = plan(css, used[f] || []); plans[f] = {css, ...p}; for (const k of p.seen) seen.add(k); usedRules += p.rules.filter(r => r.used).length; allRules += p.rules.length; }
  if (pages < 20 || usedRules < 800) { console.error(`prune-unused-css: too little was seen (${pages} pages, ${usedRules} rules used of ${allRules}) — the walk is not complete, nothing is removed`); process.exit(1); }
  let was = 0, now = 0, gone = 0;
  for (const f of OLD_FILES) { const p = plans[f], r = pruneUnused(p.css, p.rules, seen); was += p.css.length; now += r.css.length; gone += r.removed;
    console.log(`${f}: ${(p.css.length / 1024).toFixed(0)}K → ${(r.css.length / 1024).toFixed(0)}K (rules ${p.rules.length}, used ${p.rules.filter(x => x.used).length}, removed ${r.removed})`);
    if (write && r.css.length !== p.css.length) fs.writeFileSync(new URL(f, pub), r.css); }
  console.log(`${write ? 'written' : 'report only'}: ${(was / 1024).toFixed(0)}K → ${(now / 1024).toFixed(0)}K (−${((was - now) / 1024).toFixed(0)}K), ${gone} rules of things never drawn; walk: ${pages} pages, ${usedRules} of ${allRules} rules used, ${seen.size} things seen`);
}

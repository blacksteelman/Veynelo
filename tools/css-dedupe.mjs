// Drops declarations that can never win: when a later rule (in index.html load order) has the very same selector
// in the same @media/@supports context and sets the same property with equal or higher importance, the earlier
// declaration is dead. Rules left empty are removed. Selector lists are compared as a whole (normalized).
// Usage: node tools/css-dedupe.mjs [--write]
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), pub = path.join(root, 'public');
const write = process.argv.includes('--write');
const order = [...fs.readFileSync(path.join(pub, 'index.html'), 'utf8').matchAll(/href="\/([\w.-]+\.css)"/g)].map(m => m[1]);
const norm = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').replace(/\s*([>+~,(){}])\s*/g, '$1').trim();

// Parse into a flat list of style rules with positions, keeping @keyframes/@font-face untouched.
function parse(css, file) {
  const rules = [];
  function block(from, to, ctx) {
    let k = from;
    while (k < to) {
      if (css.startsWith('/*', k)) { k = css.indexOf('*/', k + 2) + 2; continue; }
      if (/\s/.test(css[k])) { k++; continue; }
      let brace = -1, q = '';
      for (let j = k; j < to; j++) { const c = css[j]; if (q) { if (c === q) q = ''; continue; } if (c === '"' || c === "'") q = c; else if (c === '{') { brace = j; break; } else if (c === ';' && css[k] === '@') { brace = -2 - j; break; } }
      if (brace === -1) break;
      if (brace <= -2) { k = -brace - 2 + 1; continue; }
      let d = 0, end = brace; q = '';
      for (let j = brace; j < to; j++) { const c = css[j]; if (q) { if (c === '\\') { j++; continue; } if (c === q) q = ''; continue; } if (c === '"' || c === "'") q = c; else if (css.startsWith('/*', j)) { j = css.indexOf('*/', j + 2) + 1; } else if (c === '{') d++; else if (c === '}') { d--; if (!d) { end = j; break; } } }
      const head = css.slice(k, brace).trim();
      if (head.startsWith('@')) {
        const name = head.slice(1).split(/[\s(]/)[0];
        if (['media', 'supports', 'layer', 'container'].includes(name)) block(brace + 1, end, ctx + '|' + norm(head));
      } else rules.push({file, ctx, sel: norm(head), bodyStart: brace + 1, bodyEnd: end, start: k, end: end + 1});
      k = end + 1;
    }
  }
  block(0, css.length, '');
  return rules;
}
// Declarations of a rule body: [{prop, important, start, end}] (skips custom-property values with braces safely).
function decls(css, r) {
  const out = []; let k = r.bodyStart, depth = 0, q = '', startDecl = k;
  for (; k <= r.bodyEnd; k++) {
    const c = css[k];
    if (q) { if (c === '\\') { k++; continue; } if (c === q) q = ''; continue; }
    if (c === '"' || c === "'") { q = c; continue; }
    if (css.startsWith('/*', k)) { k = css.indexOf('*/', k + 2) + 1; continue; }
    if (c === '(') depth++; else if (c === ')') depth--;
    if ((c === ';' && !depth) || k === r.bodyEnd) {
      const text = css.slice(startDecl, k), colon = text.indexOf(':');
      if (colon > 0 && text.trim()) {
        const prop = text.slice(0, colon).replace(/\/\*[\s\S]*?\*\//g, '').trim().toLowerCase();
        if (prop && !prop.includes('{')) out.push({prop, important: /!\s*important\s*$/i.test(text.trim()), start: startDecl, end: k === r.bodyEnd ? k : k + 1});
      }
      startDecl = k + 1;
    }
  }
  return out;
}
const texts = Object.fromEntries(order.map(f => [f, fs.readFileSync(path.join(pub, f), 'utf8')]));
const all = order.flatMap(f => parse(texts[f], f));
// Walk from the end: remember, per (ctx, selector, property), the strongest later declaration.
const later = new Map(), cuts = Object.fromEntries(order.map(f => [f, []]));
let removedDecls = 0, removedRules = 0;
for (let i = all.length - 1; i >= 0; i--) {
  const r = all[i], css = texts[r.file], ds = decls(css, r); let kept = 0;
  for (let j = ds.length - 1; j >= 0; j--) {
    const d = ds[j], key = `${r.ctx}\u0000${r.sel}\u0000${d.prop}`, seen = later.get(key);
    // Shorthands/longhands interplay (margin vs margin-top) is ignored on purpose: only exact property names.
    // A repeat inside the same rule is a fallback for older browsers (web version) — keep it.
    if (seen && seen.rule !== i && (seen.imp || !d.important)) { cuts[r.file].push([d.start, d.end]); removedDecls++; continue; }
    later.set(key, {imp: Boolean(seen?.imp || d.important), rule: seen && seen.rule !== i ? seen.rule : i});
    kept++;
  }
  if (ds.length && !kept) { cuts[r.file].push([r.start, r.end]); removedRules++; }
}
let saved = 0;
for (const f of order) {
  const list = cuts[f].sort((a, b) => b[0] - a[0]); if (!list.length) continue;
  let css = texts[f];
  // Whole-rule cuts contain their declaration cuts; drop nested ones.
  const merged = []; for (const c of list.sort((a, b) => a[0] - b[0])) { const last = merged[merged.length - 1]; if (last && c[0] >= last[0] && c[1] <= last[1]) continue; merged.push(c); }
  for (const [s, e] of merged.reverse()) css = css.slice(0, s) + css.slice(e);
  css = css.replace(/;\s*;/g, ';').replace(/\{\s*;/g, '{');
  saved += texts[f].length - css.length;
  console.log(`${f.padEnd(22)} ${texts[f].length} → ${css.length} B`);
  if (write) fs.writeFileSync(path.join(pub, f), css);
}
console.log(`TOTAL −${removedDecls} overridden declarations, −${removedRules} empty rules, −${Math.round(saved / 1024)} KB${write ? ' (written)' : ' (report only)'}`);

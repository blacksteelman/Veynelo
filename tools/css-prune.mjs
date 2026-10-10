// Removes CSS rules that can never match: a selector is dead when it needs a class or id that no source file
// (public/*.js, *.html, desktop/*, server.mjs) ever writes. Dynamic names built as `prefix-${x}` / 'prefix-'+x are kept.
// Usage: node tools/css-prune.mjs            — report only
//        node tools/css-prune.mjs --write    — rewrite public/*.css in place (keeps comments of kept rules)
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pub = path.join(root, 'public');
const write = process.argv.includes('--write');
const walk = dir => fs.readdirSync(dir, {withFileTypes: true}).flatMap(e => e.isDirectory() ? (e.name === 'vendor' ? [] : walk(path.join(dir, e.name))) : [path.join(dir, e.name)]);
const sources = [...walk(pub).filter(f => /\.(js|html)$/.test(f)), ...fs.readdirSync(path.join(root, 'desktop')).filter(f => /\.(mjs|cjs|html)$/.test(f)).map(f => path.join(root, 'desktop', f)), path.join(root, 'server.mjs')];
const corpus = sources.map(f => fs.readFileSync(f, 'utf8')).join('\n');
const aliveCache = new Map();
function alive(token) {
  if (aliveCache.has(token)) return aliveCache.get(token);
  let ok = new RegExp(`(^|[^\\w-])${token.replace(/[-]/g, '\\-')}(?![\\w-])`).test(corpus);
  if (!ok) for (let i = token.indexOf('-'); i > 0 && !ok; i = token.indexOf('-', i + 1)) {
    const p = token.slice(0, i + 1);
    ok = corpus.includes(p + '${') || corpus.includes(p + "'+") || corpus.includes(p + '"+') || corpus.includes(p + "' +") || corpus.includes(p + '" +') || corpus.includes(p + '`+');
  }
  aliveCache.set(token, ok); return ok;
}
// Tokens a selector requires: classes/ids outside :not(...) and outside [attr=...].
function requiredTokens(sel) {
  let s = '', depth = 0, notDepth = -1, bracket = 0;
  for (let i = 0; i < sel.length; i++) {
    const c = sel[i];
    if (c === '[') bracket++; else if (c === ']') bracket--;
    if (!bracket && sel.startsWith(':not(', i)) { if (notDepth < 0) notDepth = depth; }
    if (c === '(') depth++;
    if (c === ')') { depth--; if (notDepth >= 0 && depth === notDepth) { notDepth = -1; s += ' '; continue; } }
    s += (notDepth >= 0 || bracket) ? ' ' : c;
  }
  // :is()/:where() with alternatives: each alternative is optional, so tokens inside them are not required.
  s = s.replace(/:(is|where|has)\([^()]*(\([^()]*\)[^()]*)*\)/g, ' ');
  return [...s.matchAll(/([.#])(-?[_a-zA-Z][\w-]*)/g)].map(m => m[1] + m[2]);
}
const deadList = [];
const deadSelector = sel => { const miss = requiredTokens(sel).filter(t => !alive(t.slice(1))); if (miss.length) deadList.push(miss[0]); return miss.length > 0; };
function splitSelectors(text) {
  const out = []; let depth = 0, cur = '';
  for (const c of text) { if (c === '(' || c === '[') depth++; if (c === ')' || c === ']') depth--; if (c === ',' && !depth) { out.push(cur); cur = ''; } else cur += c; }
  out.push(cur); return out.map(x => x.trim()).filter(Boolean);
}
// Minimal CSS walker: returns the file with dead rules removed and stats.
function prune(css, stats) {
  let i = 0, out = '';
  const readUntilBlockEnd = start => { let d = 0, j = start, q = ''; for (; j < css.length; j++) { const c = css[j];
    if (q) { if (c === '\\') { j++; continue; } if (c === q) q = ''; continue; }
    if (c === '"' || c === "'") { q = c; continue; }
    if (c === '/' && css[j + 1] === '*') { j = css.indexOf('*/', j + 2) + 1; continue; }
    if (c === '{') d++; else if (c === '}') { d--; if (d === 0) return j; } } return css.length - 1; };
  function block(from, to) {
    let res = '', k = from;
    while (k < to) {
      if (css.startsWith('/*', k)) { const e = css.indexOf('*/', k + 2) + 2; res += css.slice(k, e); k = e; continue; }
      if (/\s/.test(css[k])) { res += css[k++]; continue; }
      const brace = (() => { let q = ''; for (let j = k; j < to; j++) { const c = css[j]; if (q) { if (c === q) q = ''; continue; } if (c === '"' || c === "'") q = c; else if (c === '{') return j; else if (c === ';' && css.startsWith('@', k)) return -j; } return -1; })();
      if (brace < 0) { const e = brace === -1 ? to : -brace + 1; res += css.slice(k, e); k = e; continue; }
      const head = css.slice(k, brace), end = readUntilBlockEnd(brace);
      if (head.trim().startsWith('@')) {
        const name = head.trim().slice(1).split(/[\s(]/)[0];
        if (['media', 'supports', 'layer', 'container', 'document'].includes(name)) {
          const inner = block(brace + 1, end);
          if (inner.replace(/\/\*[\s\S]*?\*\//g, '').trim()) res += head + '{' + inner + '}';
          else stats.rules++;
        } else res += css.slice(k, end + 1);
      } else {
        const sels = splitSelectors(head), keep = sels.filter(sel => !deadSelector(sel));
        stats.selectors += sels.length - keep.length;
        if (!keep.length) { stats.rules++; stats.bytes += end + 1 - k; }
        else res += (keep.length === sels.length ? head : keep.join(',')) + css.slice(brace, end + 1);
      }
      k = end + 1;
    }
    return res;
  }
  out = block(0, css.length);
  return out.replace(/\n{3,}/g, '\n\n');
}
let total = {rules: 0, selectors: 0, bytes: 0};
const files = fs.readdirSync(pub).filter(f => f.endsWith('.css'));
for (const f of files) {
  const css = fs.readFileSync(path.join(pub, f), 'utf8'), stats = {rules: 0, selectors: 0, bytes: 0};
  const next = prune(css, stats);
  if (stats.rules || stats.selectors) console.log(`${f.padEnd(22)} −${stats.rules} rules, −${stats.selectors} selectors, ${css.length} → ${next.length} B`);
  total.rules += stats.rules; total.selectors += stats.selectors; total.bytes += css.length - next.length;
  if (write && next !== css) fs.writeFileSync(path.join(pub, f), next);
}
console.log(`TOTAL −${total.rules} rules, −${total.selectors} selectors, −${Math.round(total.bytes / 1024)} KB${write ? ' (written)' : ' (report only)'}`);
if (process.argv.includes('--list')) { const counts = {}; for (const t of deadList) counts[t] = (counts[t] || 0) + 1; console.log(Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([t, n]) => `${t}×${n}`).join(' ')); }

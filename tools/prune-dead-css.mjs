// Removes style rules that can match nothing: every selector of the rule names a class or an id that no script,
// page or desktop file can produce. Run: node tools/prune-dead-css.mjs [--write]. Without --write it only reports.
// A class built from pieces (`is-${x}`, 'm-' + mode) keeps every class that starts with that piece.
import fs from 'node:fs';
const root = new URL('../', import.meta.url), pub = new URL('public/', root), write = process.argv.includes('--write');
const read = (dir, test) => fs.readdirSync(new URL(dir, root)).filter(test).map(f => fs.readFileSync(new URL(dir + f, root), 'utf8')).join('\n');
const sources = read('public/', f => /\.(js|html)$/.test(f)) + read('desktop/', f => /\.(mjs|js|cjs|html)$/.test(f)) + fs.readFileSync(new URL('server.mjs', root), 'utf8');
const words = new Set(sources.match(/[A-Za-z_][\w-]*/g)), prefixes = [...new Set([...sources.matchAll(/([A-Za-z][\w]*-)(?:\$\{|['"`]\s*\+)/g)].map(m => m[1]))];
// Containers that are never displayed in 15.0: the old room (drawn by room15 now) and the parts of the old lobby that «Дом» replaced.
// What the new screens still use from them (chat, screen stage, navigation lists, banners, the entry form, the catalogue) is moved out
// of these containers or is not inside them, so a rule that needs one of them matches nothing a person can see.
export const HIDDEN = new Set(['room-shell', 'andu-shell', 'voxora-v5', 'room-app', 'room-header', 'room-content', 'control-dock', 'andu-channels', 'andu-members', 'people-grid', 'stage-invite',
  'v6-stage-heading', 'main-controls', 'round-control', 'leave-button', 'room-title-wrap', 'room-actions', 'andu-channel', 'andu-category', 'andu-voice-list', 'v6-call-label', 'room-kicker', 'room-heading-line',
  'v55-sidebar', 'v55-connect-copy', 'lobby-intro', 'lobby-primary-actions', 'lobby-hero-mark', 'lobby-return', 'lobby-quick-setup']);
// outside :not(), :is() and :where() (their lists may hold a living alternative) the selector names a hidden container
// the selector without its functional groups — :not(), :is(), :where(), :has() — whose lists are alternatives or negations, not requirements
export const bare = sel => { let s = sel, prev; do { prev = s; s = s.replace(/\((?:[^()])*\)/g, m => '\u0001' + m.length); s = s.replace(/:(?:not|is|where|has)\u0001\d+/g, ''); s = s.replace(/\u0001\d+/g, ''); } while (s !== prev); return s; };
export const hiddenSelector = sel => { const s = bare(sel); return [...s.matchAll(/\.([A-Za-z_][\w-]*)/g)].some(m => HIDDEN.has(m[1])); };
// a selector list cut at the commas that stand outside every bracket and string
export function splitSelectors(sel) { const out = []; let depth = 0, from = 0, q = '';
  for (let i = 0; i < sel.length; i++) { const c = sel[i]; if (q) { if (c === '\\') i++; else if (c === q) q = ''; continue; }
    if (c === '"' || c === "'") q = c; else if (c === '(' || c === '[') depth++; else if (c === ')' || c === ']') depth--; else if (c === ',' && depth === 0) { out.push(sel.slice(from, i)); from = i + 1; } }
  out.push(sel.slice(from)); return out; }
export const balanced = sel => { let d = 0, q = ''; for (let i = 0; i < sel.length; i++) { const c = sel[i]; if (q) { if (c === '\\') i++; else if (c === q) q = ''; continue; } if (c === '"' || c === "'") q = c; else if (c === '(' || c === '[') d++; else if (c === ')' || c === ']') { d--; if (d < 0) return false; } } return d === 0 && !q; };
export const alive = name => words.has(name) || prefixes.some(p => name.startsWith(p));
// a selector is dead when, outside :not(), it needs a class or an id nobody can produce
export const deadSelector = (sel, isAlive = alive) => [...bare(sel).matchAll(/[.#]([A-Za-z_][\w-]*)/g)].some(m => !isAlive(m[1]));
export function prune(css, isAlive = alive, hidden = true) {
  let removed = 0, rules = 0;
  const walk = text => { let out = '', depth = 0, from = 0, inComment = false, quote = '';
    for (let i = 0; i < text.length; i++) { const c = text[i];
      if (inComment) { if (c === '*' && text[i + 1] === '/') { inComment = false; i++; } continue; }
      if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; continue; }
      if (c === '/' && text[i + 1] === '*') { inComment = true; i++; continue; }
      if (c === '"' || c === "'") { quote = c; continue; }
      if (c === '{') depth++; else if (c === '}') { depth--; if (depth === 0) {
        const rule = text.slice(from, i + 1), open = rule.indexOf('{'), head = rule.slice(0, open), sel = head.replace(/\/\*[\s\S]*?\*\//g, '').trim(), body = rule.slice(open + 1, -1); from = i + 1;
        if (sel.startsWith('@')) { if (/^@(media|supports|layer|container)\b/.test(sel)) { const inner = walk(body); if (inner.trim()) out += head + '{' + inner + '}'; else removed += rule.length; } else out += rule; continue; }
        rules++; const parts = splitSelectors(sel), keep = parts.filter(p => !deadSelector(p, isAlive) && !(hidden && hiddenSelector(p)));
        // a list this tool cannot read safely is left exactly as it is
        if (!balanced(sel) || parts.some(p => !balanced(p))) { out += rule; continue; }
        if (!keep.length) { removed += rule.length; const lead = head.match(/^\s*(?:\/\*[\s\S]*?\*\/\s*)*/)[0]; out += lead.includes('/*') ? '' : lead.replace(/[^\n]/g, ''); continue; }
        out += keep.length === parts.length ? rule : head.slice(0, head.length - head.trimStart().length) + keep.map(p => p.trim()).join(',') + '{' + body + '}';
        if (keep.length !== parts.length) removed += rule.length - (keep.join(',').length + body.length + 2);
      } } }
    return out + text.slice(from); };
  return {css: walk(css), removed, rules};
}
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  let was = 0, now = 0;
  for (const f of fs.readdirSync(pub).filter(f => f.endsWith('.css') && f !== 'v15.css')) {
    const url = new URL(f, pub), css = fs.readFileSync(url, 'utf8'), r = prune(css); was += css.length; now += r.css.length;
    console.log(`${f}: ${(css.length / 1024).toFixed(0)}K → ${(r.css.length / 1024).toFixed(0)}K`);
    if (write && r.css.length !== css.length) fs.writeFileSync(url, r.css);
  }
  console.log(`${write ? 'written' : 'report only'}: ${(was / 1024).toFixed(0)}K → ${(now / 1024).toFixed(0)}K (−${((was - now) / 1024).toFixed(0)}K)`);
}

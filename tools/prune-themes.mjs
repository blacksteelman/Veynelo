// 15.0: removes from the style files every rule that can only apply to a look that no longer exists
// («Терминал», «Зона», «Неон», «Очаг», «Графит», «Сланец», «Чернильная», «Тёплая»).
//   node tools/prune-themes.mjs          — report only
//   node tools/prune-themes.mjs --write  — rewrite the files
// A selector goes only when, outside of :not(…), every look it names is a removed one. Anything else is left alone.
import fs from 'node:fs'; import path from 'node:path'; import {fileURLToPath} from 'node:url';
export const REMOVED = ['terminal', 'zone', 'neon', 'hearth', 'graphite', 'slate', 'ink', 'warm'];
const strip = (sel, name) => { let out = '', i = 0; while (i < sel.length) { if (sel.startsWith(':' + name + '(', i)) { let d = 0; for (; i < sel.length; i++) { if (sel[i] === '(') d++; else if (sel[i] === ')' && --d === 0) { i++; break; } } } else out += sel[i++]; } return out; };
// Pure, unit-tested.
export function selectorIsDead(selector) {
  const named = [...strip(selector.replace(/\/\*[\s\S]*?\*\//g, ''), 'not').matchAll(/\[data-design\s*[~|^$*]?=\s*["']?([\w-]+)["']?\s*\]/g)].map(m => m[1]);
  return named.length > 0 && named.every(n => REMOVED.includes(n));
}
export function splitSelectors(text) { const out = []; let d = 0, cur = ''; for (const ch of text) { if (ch === '(' || ch === '[') d++; else if (ch === ')' || ch === ']') d--; if (ch === ',' && d === 0) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; }
// Pure, unit-tested: returns {css, removedRules, trimmedSelectors}.
export function prune(css) {
  let removedRules = 0, trimmedSelectors = 0;
  function block(text) {
    let out = '', i = 0;
    while (i < text.length) {
      // white space and comments are copied as they are (a comment must never be read as part of a selector)
      { const ws = /^\s+/.exec(text.slice(i, i + 4096)); if (ws) { out += ws[0]; i += ws[0].length; continue; } }
      if (text.startsWith('/*', i)) { const e = text.indexOf('*/', i + 2); const end = e < 0 ? text.length : e + 2; out += text.slice(i, end); i = end; continue; }
      // find the end of the prelude: '{' or ';' (outside strings and brackets)
      let j = i, d = 0, q = '';
      for (; j < text.length; j++) { const c = text[j]; if (!q && c === '/' && text[j + 1] === '*') { const e = text.indexOf('*/', j + 2); j = e < 0 ? text.length : e + 1; continue; } if (q) { if (c === '\\') j++; else if (c === q) q = ''; continue; } if (c === '"' || c === "'") { q = c; continue; } if (c === '(' || c === '[') d++; else if (c === ')' || c === ']') d--; else if (d === 0 && (c === '{' || c === ';' || c === '}')) break; }
      if (j >= text.length) { out += text.slice(i); break; }
      if (text[j] !== '{') { out += text.slice(i, j + 1); i = j + 1; continue; }
      // the body up to the matching brace
      let k = j + 1, depth = 1; q = '';
      for (; k < text.length && depth; k++) { const c = text[k]; if (q) { if (c === '\\') k++; else if (c === q) q = ''; continue; } if (c === '"' || c === "'") q = c; else if (c === '{') depth++; else if (c === '}') depth--; }
      const prelude = text.slice(i, j), body = text.slice(j + 1, k - 1), head = prelude.trim();
      if (/^@(media|supports|layer|container|scope|starting-style)\b/i.test(head)) { const inner = block(body); out += inner.trim() ? prelude + '{' + inner + '}' : ''; }
      else if (head.startsWith('@')) out += text.slice(i, k);
      else {
        const list = splitSelectors(prelude), kept = list.filter(s => !selectorIsDead(s));
        if (!kept.length) removedRules++;
        else { if (kept.length !== list.length) trimmedSelectors += list.length - kept.length; out += (kept.length === list.length ? prelude : (prelude.match(/^\s*/)[0] + kept.map(s => s.trim()).join(','))) + '{' + body + '}'; }
      }
      i = k;
    }
    return out;
  }
  return {css: block(css).replace(/\n{3,}/g, '\n\n'), removedRules, trimmedSelectors};
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public'), write = process.argv.includes('--write'); let before = 0, after = 0;
  for (const f of fs.readdirSync(dir).filter(n => n.endsWith('.css'))) {
    const raw = fs.readFileSync(path.join(dir, f), 'utf8'), r = prune(raw); before += raw.length; after += r.css.length;
    console.log(`${f.padEnd(14)} ${String(raw.length).padStart(7)} -> ${String(r.css.length).padStart(7)}  rules removed ${String(r.removedRules).padStart(4)}, selectors trimmed ${r.trimmedSelectors}`);
    if (write && r.css !== raw) fs.writeFileSync(path.join(dir, f), r.css);
  }
  console.log(`total ${before} -> ${after} (${Math.round((1 - after / before) * 100)}% less)${write ? ' — written' : ' — report only'}`);
}

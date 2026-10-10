// Keeps index.html's <link rel="modulepreload"> list equal to the modules app.js loads at start (its static import graph),
// so the browser fetches them side by side instead of discovering them one after another.
// Run: node tools/module-preload.mjs [--check]. With --check nothing is written; exit code 1 when the list is stale.
import fs from 'node:fs';
const pub = new URL('../public/', import.meta.url), check = process.argv.includes('--check');
export function staticGraph(read, entry = 'app.js') {
  const seen = [], walk = file => { if (seen.includes(file)) return; let src; try { src = read(file); } catch { return; } seen.push(file);
    // static imports only: «import … from './x.js'» and «import './x.js'» at the start of a statement; a dynamic import() is loaded when it is needed
    for (const m of src.matchAll(/(?:^|[;\n])\s*import\s*(?:[^'"()]*?\sfrom\s*)?['"]\.\/([\w.-]+\.js)['"]/g)) walk(m[1]); };
  walk(entry); return seen.filter(f => f !== entry).sort();
}
export function withPreloads(html, files) {
  const block = files.map(f => `<link rel="modulepreload" href="/${f}">`).join('\n'), start = '<!-- modulepreload:start -->', end = '<!-- modulepreload:end -->';
  const body = `${start}\n${block}\n${end}`;
  if (html.includes(start) && html.includes(end)) return html.slice(0, html.indexOf(start)) + body + html.slice(html.indexOf(end) + end.length);
  const at = html.indexOf('<script type="module" src="/app.js">'); if (at < 0) throw Error('index.html: the app.js script tag was not found');
  return html.slice(0, at) + body + '\n' + html.slice(at);
}
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  const files = staticGraph(f => fs.readFileSync(new URL(f, pub), 'utf8')), url = new URL('index.html', pub), html = fs.readFileSync(url, 'utf8'), next = withPreloads(html, files);
  if (next === html) console.log(`module-preload: up to date (${files.length} modules)`);
  else if (check) { console.log(`module-preload: STALE — run node tools/module-preload.mjs (${files.length} modules)`); process.exit(1); }
  else { fs.writeFileSync(url, next); console.log(`module-preload: index.html now preloads ${files.length} modules`); }
}

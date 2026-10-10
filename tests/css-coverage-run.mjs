// Runs a desktop test while recording which style rules the pages really use (Chromium's own rule-usage tracking).
// Not a test itself and not part of the application: tools/run-all.ps1 starts it instead of the test when
// VOXORA_CSS_COVERAGE=<folder> is set; the test to run comes in VOXORA_COVERAGE_TEST. Each page writes
// <folder>/<pid>-<n>.json: {"<file>.css": [startOffset, …]} — the starts of the rules that matched something.
// tools/prune-unused-css.mjs reads these files.
import {app} from 'electron';
import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';
const dir = process.env.VOXORA_CSS_COVERAGE, test = process.env.VOXORA_COVERAGE_TEST;
if (!dir || !test) { console.error('css-coverage-run: VOXORA_CSS_COVERAGE and VOXORA_COVERAGE_TEST are required'); process.exit(2); }
fs.mkdirSync(dir, {recursive: true});
let pages = 0;
app.on('web-contents-created', (_event, wc) => {
  const n = ++pages, sheets = new Map(), used = {}, file = path.join(dir, `${process.pid}-${n}.json`); let timer = 0, busy = false, dead = false;
  const dbg = wc.debugger;
  const take = async () => { if (busy || dead || !dbg.isAttached()) return; busy = true;
    try { const {coverage = []} = await dbg.sendCommand('CSS.takeCoverageDelta');
      let changed = false; for (const c of coverage) { if (!c.used) continue; const name = sheets.get(c.styleSheetId); if (!name) continue; (used[name] ||= new Set()).add(c.startOffset); changed = true; }
      if (changed) fs.writeFileSync(file, JSON.stringify(Object.fromEntries(Object.entries(used).map(([k, v]) => [k, [...v].sort((a, b) => a - b)]))));
    } catch {} busy = false; };
  const start = async () => { if (dead) return; try {
      if (!dbg.isAttached()) dbg.attach('1.3');
      await dbg.sendCommand('DOM.enable'); await dbg.sendCommand('CSS.enable'); await dbg.sendCommand('CSS.startRuleUsageTracking');
      if (!timer) timer = setInterval(take, 700);
    } catch {} };
  dbg.on('message', (_e, method, params) => { if (method !== 'CSS.styleSheetAdded') return; const h = params.header || {}, m = /\/([\w.-]+\.css)(?:\?|$)/.exec(String(h.sourceURL || '')); if (m && !h.isInline) sheets.set(h.styleSheetId, m[1]); });
  dbg.on('detach', () => { clearInterval(timer); timer = 0; });
  wc.once('did-start-loading', start); wc.on('did-finish-load', start);
  wc.once('destroyed', () => { dead = true; clearInterval(timer); });
  app.on('before-quit', () => { take(); });
});
await import(pathToFileURL(path.resolve(test)).href);

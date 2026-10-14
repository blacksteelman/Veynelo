// Moves the project from one release to the next: node tools/set-version.mjs 7.6.0 "Короткое название выпуска"
// Updates code/test version markers, creates UPDATE_x_y_RU.txt and QA_Vx_y_RU.md from the previous ones,
// points docs at the new files and adds a changelog heading (fill in the bullets by hand).
import fs from 'node:fs'; import path from 'node:path'; import {fileURLToPath} from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url)); const P = f => path.join(root, f);
const next = process.argv[2], title = process.argv[3] || 'обновление';
if (!/^\d+\.\d+\.\d+$/.test(next || '')) throw Error('Usage: node tools/set-version.mjs X.Y.Z "title"');
const prev = fs.readFileSync(P('VERSION'), 'utf8').trim();
const [ps, ns] = [prev, next].map(v => v.split('.').slice(0, 2).join('.'));
const [pu, nu] = [ps, ns].map(v => v.replace('.', '_'));
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// A patch release (8.3.0 → 8.3.1) keeps the same minor: markers that only mention the minor stay as they are.
const swap = (file, pairs) => { pairs = pairs.filter(([a, z]) => a !== z); if (!pairs.length) return; let c = fs.readFileSync(P(file), 'utf8'); const b = c; for (const [a, z] of pairs) c = c.split(a).join(z); if (c === b) throw Error('No version marker in ' + file); fs.writeFileSync(P(file), c); console.log('updated', file); };
swap('VERSION', [[prev, next]]);
swap('server.mjs', [[`const VERSION = '${prev}'`, `const VERSION = '${next}'`]]);
swap('public/app.js', [[`const CLIENT_VERSION = '${prev}'`, `const CLIENT_VERSION = '${next}'`]]);
{ let c = fs.readFileSync(P('public/sw.js'), 'utf8'); c = c.replace(new RegExp(`'voxora-v${esc(prev)}-\\d+'`), `'voxora-v${next}-1'`); fs.writeFileSync(P('public/sw.js'), c); }
swap('package.json', [[`"version": "${prev}"`, `"version": "${next}"`]]);
swap('package-lock.json', [[`"version": "${prev}"`, `"version": "${next}"`]]);
swap('desktop/main.mjs', [[`version:'${prev}'`, `version:'${next}'`]]);
swap('windows/start-voxora.ps1', [[`-eq '${prev}'`, `-eq '${next}'`]]);
swap('linux/update-systemd.sh', [[`need ${ps}.x installed`, `need ${ns}.x installed`]]);
swap('self-test.mjs', [[`!=='${prev}'`, `!=='${next}'`], [`const CLIENT_VERSION = '${prev}'`, `const CLIENT_VERSION = '${next}'`], [`voxora-v${prev}`, `voxora-v${next}`], [`cache v${prev}`, `cache v${next}`]]);
swap('tests/server-connection.mjs', [[`'${prev}'`, `'${next}'`]]);
swap('tests/verify-package.mjs', [[`'${prev}'`, `'${next}'`], [`v${ps}\``, `v${ns}\``], [`QA_V${pu}_RU`, `QA_V${nu}_RU`]]);
// Desktop accepts servers from 7.3 up to this release.
{ const f = 'desktop/server-connection.mjs'; let c = fs.readFileSync(P(f), 'utf8'); const minor = Number(next.split('.')[1]);
  // Accept every 7.x from 7.3 on (same rule as linux/update-systemd.sh); valid for two-digit minors too.
  // The version rule itself is generic (7.3+ and any later major); only the human-readable range moves.
  c = c.replace(/7\.3\.x–\d+\.\d+\.x/, `7.3.x–${next.split('.').slice(0, 2).join('.')}.x`); void minor; fs.writeFileSync(P(f), c); }
for (const f of ['DESKTOP_RU.md', 'INSTALL_LINUX_RU.md', 'README_START_HERE_RU.md', 'START_HERE_RU.txt', 'VOXORA_HANDOFF.md']) {
  let c = fs.readFileSync(P(f), 'utf8');
  c = c.split(`QA_V${pu}_RU`).join(`QA_V${nu}_RU`).split(`UPDATE_${pu}_RU`).join(`UPDATE_${nu}_RU`).split(`-v${ps}`).join(`-v${ns}`).split(`Setup-${prev}`).join(`Setup-${next}`).split(`версии ${prev}`).join(`версии ${next}`).split(`voxora-v${prev}`).join(`voxora-v${next}`).split(`актуально на ${prev}`).join(`актуально на ${next}`).split(`файлы ${ps} со`).join(`файлы ${ns} со`);
  fs.writeFileSync(P(f), c);
}
let u = fs.readFileSync(P(`UPDATE_${pu}_RU.txt`), 'utf8').split(`VEYNELO ${ps} —`).join(`VEYNELO ${ns} —`).split(`v${ps}`).join(`v${ns}`).split(`version:${prev}`).join(`version:${next}`).split(`Setup-${prev}`).join(`Setup-${next}`);
fs.writeFileSync(P(`UPDATE_${nu}_RU.txt`), u);
if (ps !== ns) fs.writeFileSync(P(`QA_V${nu}_RU.md`), `# VEYNELO ${ns} — что проверено и что нет\n\n(заполнить)\n\n` + fs.readFileSync(P(`QA_V${pu}_RU.md`), 'utf8').replace(/^# VEYNELO [\d.]+ — что проверено и что нет/, `# VEYNELO ${ps}`));
fs.writeFileSync(P('CHANGELOG_RU.md'), `# VEYNELO ${ns} — ${title}\n\n- Обновление: UPDATE_${nu}_RU.txt. Проверки: QA_V${nu}_RU.md.\n\n` + fs.readFileSync(P('CHANGELOG_RU.md'), 'utf8'));
console.log(`${prev} → ${next}. Fill in CHANGELOG_RU.md, QA_V${nu}_RU.md and the "ЧТО ПОПРОБОВАТЬ" part of UPDATE_${nu}_RU.txt.`);

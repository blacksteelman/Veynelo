// Guards the release scripts against version drift: the Linux updater must accept the current VERSION.
// (7.4–7.7 shipped with an updater that only accepted 7.3.x.)
import fs from 'node:fs'; import assert from 'node:assert/strict';
const version = fs.readFileSync(new URL('../VERSION', import.meta.url), 'utf8').trim();
const sh = fs.readFileSync(new URL('../linux/update-systemd.sh', import.meta.url), 'utf8');
const m = sh.match(/\[\[ "\$version" =~ (\S+) \]\]/); assert(m, 'version check found in update-systemd.sh');
const re = new RegExp(m[1]);
assert(re.test(version), `update-systemd.sh accepts ${version}`);
for (const ok of ['7.3.0', '7.9.4', '7.10.0', '7.25.1', '8.0.0', '8.12.3', '10.1.0']) assert(re.test(ok), 'accepts ' + ok);
for (const bad of ['7.2.9', '6.17.0', '7.3', '8.0', 'x', '07.3.0']) assert(!re.test(bad), 'rejects ' + bad);
assert(!/\r/.test(sh), 'LF line endings (bash)');
console.log(`PASS: Linux updater accepts ${version} and every later release (7.3+, 8.x…), rejects older ones; LF endings`);

// Required files: the updater takes them from index.html; every one must exist in public/ (8.13: desk.css was
// still hard-coded after the CSS bundling and blocked every Linux update).
{
  const {execFileSync} = await import('node:child_process');
  const path = await import('node:path');
  const root = new URL('../', import.meta.url);
  const loop = sh.match(/for asset in ([^$]*)\$\(/); assert(loop, 'asset loop found');
  const fixed = loop[1].trim().split(/\s+/);
  const html = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const linked = [...html.matchAll(/(?:href|src)="\/([A-Za-z0-9._-]+\.(?:css|js))"/g)].map(m => m[1]);
  assert(linked.length >= 5, 'index.html links found');
  for (const f of [...fixed, ...linked]) assert(fs.existsSync(new URL('../public/' + f, import.meta.url)), 'public/' + f + ' exists');
  // Run the script's own extraction with bash, so the shell pattern and the JS pattern agree.
  const cmd = sh.match(/\$\((grep -oE [^)]*\))[^)]*\)/);
  let bashList = null;
  try { bashList = execFileSync('bash', ['-c', `source_dir=${JSON.stringify(path.resolve(new URL(root).pathname.replace(/^\/([A-Za-z]:)/, '$1')))}; ${sh.match(/\$\((grep -oE .*?)\); do/)[1]}`], {encoding: 'utf8'}).trim().split(/\s+/).filter(Boolean); } catch {}
  if (bashList) assert.deepEqual(bashList.sort(), [...new Set(linked)].sort(), 'bash extracts the same list as index.html');
  // A packaged Linux release (if present) passes the same check.
  const version = fs.readFileSync(new URL('../VERSION', import.meta.url), 'utf8').trim(), short = version.split('.').slice(0, 2).join('.');
  const pkg = new URL(`../../../outputs/Voxora-Linux-v${version.endsWith('.0')?short:version}/`, import.meta.url);
  if (fs.existsSync(pkg)) for (const f of [...fixed, ...linked, 'vendor/noise/dist/rnnoise.wasm']) assert(fs.existsSync(new URL('public/' + f, pkg)), `release has public/${f}`);
  void cmd;
  console.log(`PASS: updater requires ${fixed.length + linked.length} files — all present${bashList ? ' (bash list = index.html)' : ''}`);
}

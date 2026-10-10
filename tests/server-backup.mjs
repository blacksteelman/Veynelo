// linux/backup.sh + linux/restore.sh on a throw-away data folder: the archive holds everything, restore brings back
// the exact files (also after the data was damaged), the previous data is kept, a foreign archive is refused.
// Runs the real scripts with bash (Git Bash on Windows); paths are redirected with VOXORA_* variables.
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import {execFileSync, spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const bash = spawnSync('bash', ['--version']).status === 0 ? 'bash' : null;
if (!bash) { console.log('PASS: skipped — bash is not available on this machine'); process.exit(0); }
for (const f of ['backup.sh', 'restore.sh']) {
  const text = fs.readFileSync(path.join(root, 'linux', f), 'utf8');
  assert.ok(!text.includes('\r'), `${f} has LF line endings`);
  execFileSync(bash, ['-n', path.join(root, 'linux', f)]);
}
const posix = p => p.replace(/\\/g, '/').replace(/^([A-Za-z]):/, (_, d) => '/' + d.toLowerCase());
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'voxora-backup-test-'));
const data = path.join(tmp, 'data'), conf = path.join(tmp, 'etc'), out = path.join(tmp, 'out');
fs.mkdirSync(path.join(data, 'channels', 'files'), {recursive: true}); fs.mkdirSync(path.join(data, 'sounds')); fs.mkdirSync(conf);
const files = {'rooms.json': '{"rooms":[{"id":"кино","title":"Кино"}]}', 'channels/channels.json': '{"channels":[{"id":"general"}]}', 'channels/files/pic.bin': Buffer.from([0, 255, 1, 254, 2]), 'sounds/meow.ogg': Buffer.from('OggS-fake'), 'accounts.json': '{"accounts":[{"name":"Пегма","hash":"scrypt$…"}]}'};
for (const [name, body] of Object.entries(files)) fs.writeFileSync(path.join(data, name), body);
fs.writeFileSync(path.join(conf, 'voxora.env'), 'DATA_DIR=/var/lib/voxora\nPORT=8080\n');
const env = {...process.env, VOXORA_DATA_DIR: posix(data), VOXORA_CONF_DIR: posix(conf), VOXORA_UNIT_FILE: posix(path.join(tmp, 'none.service')), VOXORA_RESTORE_YES: '1'};
const run = (script, ...args) => execFileSync(bash, [posix(path.join(root, 'linux', script)), ...args], {env, encoding: 'utf8'});
const log = run('backup.sh', posix(out));
const archive = fs.readdirSync(out).find(n => /^voxora-backup-\d{8}-\d{6}\.tar\.gz$/.test(n));
assert.ok(archive, 'archive created: ' + log);
assert.match(log, /keep it private/);
// Damage the data, then restore.
fs.writeFileSync(path.join(data, 'rooms.json'), '{"rooms":[]}'); fs.rmSync(path.join(data, 'sounds'), {recursive: true}); fs.writeFileSync(path.join(data, 'extra.txt'), 'new');
const restored = run('restore.sh', posix(path.join(out, archive)));
for (const [name, body] of Object.entries(files)) assert.deepEqual(fs.readFileSync(path.join(data, name)), Buffer.from(body), `${name} restored exactly`);
assert.ok(!fs.existsSync(path.join(data, 'extra.txt')), 'restore replaces the folder, not merges into it');
const kept = fs.readdirSync(tmp).find(n => n.startsWith('data.before-restore-'));
assert.ok(kept && fs.readFileSync(path.join(tmp, kept, 'rooms.json'), 'utf8') === '{"rooms":[]}', 'previous data is kept aside');
assert.match(restored, /Previous data:/);
assert.equal(fs.readFileSync(path.join(conf, 'voxora.env'), 'utf8').includes('PORT=8080'), true, 'existing settings are not overwritten');
// Settings come back on a machine that has none.
fs.rmSync(conf, {recursive: true}); run('restore.sh', posix(path.join(out, archive)));
assert.ok(fs.readFileSync(path.join(conf, 'voxora.env'), 'utf8').includes('PORT=8080'), 'settings restored on a fresh machine');
// A foreign archive is refused and nothing is touched.
const foreign = path.join(tmp, 'foreign'); fs.mkdirSync(foreign); fs.writeFileSync(path.join(foreign, 'a.txt'), 'x');
execFileSync(bash, ['-c', `tar -czf '${posix(path.join(tmp, 'foreign.tar.gz'))}' -C '${posix(tmp)}' foreign`]);
const refused = spawnSync(bash, [posix(path.join(root, 'linux', 'restore.sh')), posix(path.join(tmp, 'foreign.tar.gz'))], {env, encoding: 'utf8'});
assert.notEqual(refused.status, 0); assert.match(refused.stdout, /Not a VEYNELO backup/);
assert.deepEqual(fs.readFileSync(path.join(data, 'rooms.json'), 'utf8'), files['rooms.json'], 'data untouched after a refused archive');
fs.rmSync(tmp, {recursive: true, force: true});
console.log('PASS: backup archive holds data and settings; restore is exact, keeps the previous data, restores settings only when missing, refuses foreign archives');

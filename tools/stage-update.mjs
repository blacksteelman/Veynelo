// After electron-builder: publish the installer for desktop auto-update inside both server packages.
// Writes outputs/Voxora-<Platform>-v<short>/updates/{latest.json, Voxora-Setup-X-x64.exe}.
// Usage: node tools/stage-update.mjs ["короткое описание для «Что нового»"]
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = fileURLToPath(new URL('../../../outputs/', import.meta.url));
const version = fs.readFileSync(path.join(root, 'VERSION'), 'utf8').trim();
const short = version.endsWith('.0') ? version.split('.').slice(0, 2).join('.') : version;
const file = `Voxora-Setup-${version}-x64.exe`;
const installer = path.join(root, 'desktop-dist', file);
if (!fs.existsSync(installer)) { console.error(`Build the installer first: ${installer}`); process.exit(1); }
const hash = crypto.createHash('sha512').update(fs.readFileSync(installer)).digest('base64');
const size = fs.statSync(installer).size;
const notes = String(process.argv[2] || '').slice(0, 600);
const manifest = JSON.stringify({version, file, size, sha512: hash, notes, published: new Date().toISOString()}, null, 2);
for (const platform of ['Windows', 'Linux']) {
  const dir = path.join(output, `Voxora-${platform}-v${short}`, 'updates');
  if (!fs.existsSync(path.dirname(dir))) { console.error(`Run tests/package-release.mjs first: ${path.dirname(dir)}`); process.exit(1); }
  fs.mkdirSync(dir, {recursive: true});
  for (const old of fs.readdirSync(dir)) fs.rmSync(path.join(dir, old), {force: true});
  fs.copyFileSync(installer, path.join(dir, file));
  fs.writeFileSync(path.join(dir, 'latest.json'), manifest + '\n');
  console.log(`${platform}: updates/${file} (${(size / 1048576).toFixed(1)} MB) + latest.json`);
}

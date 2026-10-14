import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import assert from 'node:assert/strict';
import {extractFile} from '@electron/asar';
const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const runtime='desktop-dist/win-unpacked/resources/app-runtime',asar='desktop-dist/win-unpacked/resources/app.asar';
for(const file of ['desktop/main.mjs','desktop/tray-icons.mjs','desktop/preload.cjs','desktop/activity.mjs','desktop/steam-library.mjs','desktop/epic-library.mjs','desktop/process-audio.mjs','desktop/updater.mjs','desktop/notify-window.mjs','desktop/window-state.mjs','desktop/default-server.mjs','desktop/offline.html','desktop/crashed.html','desktop/update-gate.mjs','desktop/updating.html','desktop/overlay.mjs','desktop/overlay.html','desktop/overlay-preload.cjs'])assert.ok(extractFile(asar,file).equals(fs.readFileSync(file)),file);
assert.equal(JSON.parse(extractFile(asar,'package.json')).version,'15.1.2');
assert.ok(extractFile(asar,'desktop/installed-library.mjs').equals(fs.readFileSync('desktop/installed-library.mjs')),'installed-library.mjs');
function files(root){return fs.readdirSync(root,{withFileTypes:true}).flatMap(item=>item.isDirectory()?files(path.join(root,item.name)):[path.join(root,item.name)]);}
for(const file of ['server.mjs','VERSION',...files('public')])assert.equal(hash(file),hash(path.join(runtime,file)),file);
assert.equal(hash('desktop/native/Voxora.ProcessAudio.exe'),hash('desktop-dist/win-unpacked/resources/native/Voxora.ProcessAudio.exe'));
for(const platform of ['Windows','Linux']){
  const releaseVersion=fs.readFileSync('VERSION','utf8').trim();
  const base=path.resolve('../../outputs',`Voxora-${platform}-v${releaseVersion.endsWith('.0')?releaseVersion.split('.').slice(0,2).join('.'):releaseVersion}`);
  for(const file of ['server.mjs','VERSION',...files('public'),'QA_V15_1_RU.md'])assert.equal(hash(file),hash(path.join(base,file)),platform+':'+file);
  assert.equal(fs.readdirSync(path.join(base,'data')).join(','),'sounds');
  assert.equal(fs.readdirSync(path.join(base,'data/sounds')).length,0);
  // Auto-update payload (tools/stage-update.mjs): manifest matches the built installer byte for byte.
  const version=fs.readFileSync('VERSION','utf8').trim(),setup=`Voxora-Setup-${version}-x64.exe`,manifest=JSON.parse(fs.readFileSync(path.join(base,'updates','latest.json'),'utf8'));
  assert.equal(manifest.version,version);assert.equal(manifest.file,setup);
  assert.equal(manifest.sha512,crypto.createHash('sha512').update(fs.readFileSync(path.join('desktop-dist',setup))).digest('base64'),platform+': update hash');
  assert.equal(hash(path.join(base,'updates',setup)),hash(path.join('desktop-dist',setup)),platform+': update installer');
}
console.log(`PASS: ASAR, runtime assets, native helper and both server packages (with the auto-update installer) match ${fs.readFileSync('VERSION','utf8').trim()} sources; no user data.`);

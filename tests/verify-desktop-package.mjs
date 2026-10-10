import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {extractFile} from '@electron/asar';
const base='desktop-dist/win-unpacked/resources';
const asar=path.join(base,'app.asar');
const walk=root=>fs.readdirSync(root,{withFileTypes:true}).flatMap(item=>item.isDirectory()?walk(path.join(root,item.name)):[path.join(root,item.name)]);
for(const file of walk('desktop').filter(file=>/\.(mjs|cjs)$/.test(file)&&!file.endsWith('build-native.mjs'))){
  assert(extractFile(asar,file.replaceAll('\\','/')).equals(fs.readFileSync(file)),file);
}
assert.equal(JSON.parse(extractFile(asar,'package.json')).version,JSON.parse(fs.readFileSync('package.json')).version);
assert(fs.readFileSync('desktop/native/Voxora.ProcessAudio.exe').equals(fs.readFileSync(path.join(base,'native/Voxora.ProcessAudio.exe'))),'Native game/audio helper matches source build');
for(const file of ['server.mjs','VERSION',...walk('public')])assert(fs.readFileSync(file).equals(fs.readFileSync(path.join(base,'app-runtime',file))),file);
console.log('PASS: packaged Desktop modules, version and all runtime assets match sources');

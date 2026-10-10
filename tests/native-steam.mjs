import {spawn,spawnSync,execFile} from 'node:child_process';
import {once} from 'node:events';
import {promisify} from 'node:util';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createSteamLibrary} from '../desktop/steam-library.mjs';
import {createActivityMonitor} from '../desktop/activity.mjs';
const base=await fs.mkdtemp(path.join(os.tmpdir(),'voxora-steam-native-'));
const folder=path.join(base,'steamapps/common/Unlisted QA Game');
await fs.mkdir(path.join(folder,'bin'),{recursive:true});
await fs.writeFile(path.join(base,'steamapps/appmanifest_991234.acf'),'"AppState" {"appid" "991234" "name" "Unlisted Steam QA" "installdir" "Unlisted QA Game"}');
const exe=path.join(folder,'bin/UnknownRenderer.exe');
const compiler=path.join(process.env.WINDIR||'C:/Windows','Microsoft.NET/Framework64/v4.0.30319/csc.exe');
assert.equal(spawnSync(compiler,['/nologo','/platform:x64','/out:'+exe,path.resolve('tests/GameFixture.cs')],{stdio:'inherit',windowsHide:true}).status,0);
const library=createSteamLibrary({findRoots:async()=>[base]});const run=promisify(execFile);
const scan=async names=>{const data=await library.load();const pending=run(path.resolve('desktop/native/Voxora.ProcessAudio.exe'),['games-v2',...names],{windowsHide:true,timeout:8000});pending.child.stdin.end(data.input);const out=await pending;if(out.stderr)console.log(out.stderr);return {...data,output:out.stdout};};
const fixture=spawn(exe,[],{windowsHide:true,stdio:['pipe','pipe','pipe']});
try{
  await once(fixture.stdout,'data');
  const monitor=createActivityMonitor(scan);monitor.configure({enabled:true,joined:true});
  const result=await monitor.poll();assert.equal(result.name,'Unlisted Steam QA',JSON.stringify(result));assert.equal(result.steamGames,1);
  const output=(await scan(['unused'])).output;assert.match(output,/@steam:991234\|/);assert(!output.toLowerCase().includes('unknownrenderer')&&!output.includes(base),'Native output includes app ID only');
  const ended=once(fixture,'exit');fixture.stdin.end('\n');await ended;
  assert.equal((await monitor.poll(true)).name,'');
  // A sibling folder with a similar prefix must not match the approved game root.
  const sibling=folder+' Extra';await fs.mkdir(sibling);await fs.copyFile(exe,path.join(sibling,'UnknownRenderer.exe'));
  const other=spawn(path.join(sibling,'UnknownRenderer.exe'),[],{windowsHide:true,stdio:['pipe','pipe','pipe']});
  try{await once(other.stdout,'data');assert.equal((await scan(['unused'])).output.trim(),'','Sibling path does not match');}
  finally{const end=once(other,'exit');other.stdin.end('\n');await end;}
  console.log('PASS: unknown real EXE → installed Steam folder → native app ID → named activity → exit clears; sibling excluded; paths private');
}finally{if(fixture.exitCode===null)fixture.kill();}

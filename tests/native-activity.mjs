import {spawn,spawnSync,execFile} from 'node:child_process';
import {once} from 'node:events';
import {promisify} from 'node:util';
import assert from 'node:assert/strict';
import path from 'node:path';
import {createActivityMonitor} from '../desktop/activity.mjs';
const compiler=path.join(process.env.WINDIR||'C:/Windows','Microsoft.NET/Framework64/v4.0.30319/csc.exe');
const exe=path.resolve('tests/Voxora-Game-Fixture.exe');
assert.equal(spawnSync(compiler,['/nologo','/platform:x64','/out:'+exe,path.resolve('tests/GameFixture.cs')],{stdio:'inherit',windowsHide:true}).status,0);
const fixture=spawn(exe,[],{windowsHide:true,stdio:['pipe','pipe','pipe']});
try{
  await Promise.race([once(fixture.stdout,'data'),new Promise((_,reject)=>setTimeout(()=>reject(Error('Fixture timeout')),6000).unref())]);
  const run=promisify(execFile),monitor=createActivityMonitor(async names=>{const probe=run(path.resolve('desktop/native/Voxora.ProcessAudio.exe'),['games-v4',...names],{windowsHide:true,timeout:8000,maxBuffer:1048576});probe.child.stdin.end();return (await probe).stdout;});
  monitor.configure({enabled:true,joined:true,rules:{'voxora-game-fixture':'VEYNELO QA game'}});
  const detection=await monitor.poll();assert.equal(detection.name,'VEYNELO QA game','Actual native helper detects custom executable');assert(detection.startedAt>0&&detection.startedAt<=Date.now());assert.match(detection.icon,/^data:image\/png;base64,iVBOR/);
  const done=once(fixture,'exit');fixture.stdin.end('\n');await done;
  assert.equal((await monitor.poll(true)).name,'','Closing the actual process clears activity');
  console.log('PASS: actual Windows helper → custom executable match → process exit → cleared activity');
}finally{if(fixture.exitCode===null)fixture.kill();}

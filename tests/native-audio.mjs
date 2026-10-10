import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import path from 'node:path';
const compiler=path.join(process.env.WINDIR||'C:\\Windows','Microsoft.NET/Framework64/v4.0.30319/csc.exe');
assert.equal(spawnSync(compiler,['/nologo','/platform:x64','/out:'+path.resolve('tests/NativeTone.exe'),path.resolve('tests/NativeTone.cs')],{stdio:'inherit',windowsHide:true}).status,0);
const children=[];
function child(file,args){const p=spawn(file,args,{windowsHide:true,stdio:['pipe','pipe','pipe']});children.push(p);return p;}
async function line(p){return Promise.race([once(p.stdout,'data').then(([b])=>String(b).trim()),once(p,'exit').then(([code])=>{throw Error('Fixture exited '+code);}),new Promise((_,reject)=>setTimeout(()=>reject(Error('Fixture timeout')),6000).unref())]);}
function amplitude(bytes,hz){const n=Math.min(48000,bytes.length/4|0),start=(bytes.length/4|0)-n;let re=0,im=0;for(let i=0;i<n;i++){const v=bytes.readInt16LE((start+i)*4)/32768;re+=v*Math.cos(2*Math.PI*hz*i/48000);im+=v*Math.sin(2*Math.PI*hz*i/48000);}return 2*Math.hypot(re,im)/n;}
try {
  const target=child('./tests/NativeTone.exe',['440']),other=child('./tests/NativeTone.exe',['880']);
  const [window]=await Promise.all([line(target),line(other)]);
  const capture=child('./desktop/native/Voxora.ProcessAudio.exe',['capture',window,String(target.pid)]);
  let diagnostic='',chunks=[];capture.stderr.on('data',b=>diagnostic+=b);capture.stdout.on('data',b=>chunks.push(b));
  await new Promise(resolve=>setTimeout(resolve,5000));
  assert.equal(capture.exitCode,null,diagnostic);
  assert.match(diagnostic,/READY 48000 2 16/);
  const pcm=Buffer.concat(chunks),wanted=amplitude(pcm,440),unrelated=amplitude(pcm,880);
  assert.ok(pcm.length>48000*4,`PCM bytes ${pcm.length}`);
  assert.ok(wanted>.002,`Selected application was not captured (${wanted})`);
  assert.ok(unrelated<wanted*.03,`Other application leaked (${unrelated}/${wanted})`);
  console.log(JSON.stringify({pass:true,pcmBytes:pcm.length,selected440Hz:wanted,excluded880Hz:unrelated,isolationDb:20*Math.log10(wanted/Math.max(1e-12,unrelated))}));
} finally {for(const p of children){p.stdin.end('\n');setTimeout(()=>p.kill(),1000).unref();}}

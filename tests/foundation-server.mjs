import assert from 'node:assert/strict';
import fs from 'node:fs/promises';import os from 'node:os';import path from 'node:path';import {spawn} from 'node:child_process';import {once} from 'node:events';
const dataDir=await fs.mkdtemp(path.join(os.tmpdir(),'voxora-foundation-server-'));
const port=31000+process.pid%4000,base=`http://127.0.0.1:${port}`;let child,log='';
async function start(){child=spawn(process.execPath,['server.mjs'],{cwd:new URL('../',import.meta.url),env:{...process.env,HOST:'127.0.0.1',PORT:String(port),BUILTIN_STUN:'0',DATA_DIR:dataDir,MAX_AVATAR_STORAGE_MB:'20'},windowsHide:true,stdio:['ignore','pipe','pipe']});child.stdout.on('data',d=>log+=d);child.stderr.on('data',d=>log+=d);for(let i=0;i<80;i++){try{if((await fetch(base+'/api/health')).ok)return;}catch{}await new Promise(r=>setTimeout(r,75));}throw Error(log);}
async function stop(){if(child?.exitCode===null){const ended=once(child,'exit');child.kill();await ended;}}
async function post(route,body,status=200){const response=await fetch(base+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await response.json();assert.equal(response.status,status,`${route}: ${response.status}: ${data.error||''}`);return data;}
const auth=x=>({peerId:x.peer.id,token:x.token});
const wav='data:audio/wav;base64,UklGRiQAAABXQVZF';
try{
  await start();
  const host=await post('/api/join',{roomId:'media',name:'Owner'}),member=await post('/api/join',{roomId:'media',name:'Member'}),other=await post('/api/join',{roomId:'other',name:'Other'});
  assert.equal((await post('/api/sounds/list',auth(host))).maxBytes,10*1024*1024);
  const sound=await post('/api/sounds/custom',{...auth(member),name:'Member upload',dataUrl:wav,duration:12});
  assert((await post('/api/sounds/list',auth(host))).sounds.some(s=>s.id===sound.sound.id));
  assert.equal((await post('/api/sounds/list',auth(other))).sounds.length,0);
  await post('/api/sounds/delete',{...auth(member),id:sound.sound.id},403);
  await post('/api/sounds/delete',{...auth(other),id:sound.sound.id},404);
  await post('/api/room/options',{...auth(host),soundboardPolicy:'owner'});
  await post('/api/sounds/custom',{...auth(member),dataUrl:wav},403);
  await post('/api/sounds/custom',{...auth(host),name:'Owner upload',dataUrl:wav});
  await post('/api/sounds/delete',{...auth(host),id:sound.sound.id});
  const bytes=Buffer.alloc(20*1024*1024);bytes.write('GIF89a');const avatarData='data:image/gif;base64,'+bytes.toString('base64');
  const joined=await post('/api/join',{roomId:'avatar',name:'Large GIF',profile:{avatarData}});
  const asset=joined.peer.profile.avatarData;assert.match(asset,/^\/api\/avatars\/[a-f0-9]{64}\.gif$/);assert(JSON.stringify(joined).length<10000);
  const head=await fetch(base+asset,{method:'HEAD'});assert.equal(head.status,200);assert.equal(head.headers.get('content-type'),'image/gif');assert.equal(Number(head.headers.get('content-length')),bytes.length);assert.equal((await head.arrayBuffer()).byteLength,0);
  assert(Buffer.from(await (await fetch(base+asset)).arrayBuffer()).equals(bytes));
  await post('/api/join',{roomId:'avatar',name:'Same GIF',profile:{avatarData}});assert.equal((await fs.readdir(path.join(dataDir,'avatars'))).length,1,'Content-addressed dedup');
  const invalid=await post('/api/join',{roomId:'avatar',name:'Invalid reference',profile:{avatarData:'/api/avatars/'+'0'.repeat(64)+'.gif'}});assert.equal(invalid.peer.profile.avatarData,'');
  const distinct=Buffer.from(bytes);distinct[30]=1;
  const quotaResponse=await fetch(base+'/api/profile',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...auth(joined),profile:{avatarData:'data:image/gif;base64,'+distinct.toString('base64')}})});
  assert(quotaResponse.status>=400,'Storage quota enforced');assert.equal((await fs.readdir(path.join(dataDir,'avatars'))).length,1);
  assert.equal((await post('/api/resume',auth(joined))).peer.profile.avatarData,asset,'Failed avatar replacement preserves old profile');
  const wasm=await fetch(base+'/vendor/noise/dist/rnnoise.wasm');assert.equal(wasm.headers.get('content-type'),'application/wasm');assert((await wasm.arrayBuffer()).byteLength>100000);
  await stop();await start();assert.equal((await fetch(base+asset,{method:'HEAD'})).status,200,'Avatar survives restart');
  console.log('PASS: member sound upload/permissions/delete/isolation, 20MiB GIF asset/dedup/HEAD/restart/quota rollback, local WASM MIME');
}finally{await stop();}

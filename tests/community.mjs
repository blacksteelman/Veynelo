import assert from 'node:assert/strict';
import fs from 'node:fs/promises';import os from 'node:os';import path from 'node:path';import {spawn} from 'node:child_process';import {once} from 'node:events';
import {createNoiseGate} from '../public/noise-gate.js';
import {volumePreference,filterRoomDirectory} from '../public/collaboration.js';
import {detectedGameDetails} from '../desktop/activity.mjs';
const input=new Float32Array(128),output=new Float32Array(128),gate=createNoiseGate();
function signal(value,seconds){input.fill(value);for(let i=0;i<seconds*48000/128;i++)gate.process(input,output);return output[127];}
assert(signal(.001,2)<.00004,'Quiet residual noise attenuated');assert(signal(.1,.1)>.099,'Speech opens promptly');assert(signal(.001,.1)>.0009,'Hold preserves short speech pauses');assert(signal(.001,1)<.00004);
gate.setMode('off');assert(signal(.001,.2)>.00099);gate.setMode('strong');assert(signal(.003,2)<.0001);assert(signal(.1,.1)>.099);
assert.equal(volumePreference(250),200);assert.equal(volumePreference(0),0);assert.equal(volumePreference(null),100);
assert.equal(filterRoomDirectory([{title:'Lobby',id:'main',people:[{name:'Пегма',activity:{name:'Dota 2'}}]}],'пегма').length,1);
assert.equal(filterRoomDirectory([{title:'Lobby',id:'main',people:[{name:'Пегма',activity:{name:'Dota 2'}}]}],'dota').length,1);
const startedAt=Date.now()-120000,icon='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9GQAAAAASUVORK5CYII=';
assert.deepEqual(detectedGameDetails(`cs2|1|${startedAt}|${icon.split(',')[1]}`),{key:'cs2',name:'Counter-Strike 2',startedAt,icon});
assert.equal(detectedGameDetails('cs2|1|Infinity|invalid').icon,'');
const dataDir=await fs.mkdtemp(path.join(os.tmpdir(),'voxora-community-')),port=35000+process.pid%4000,base=`http://127.0.0.1:${port}`;
const child=spawn(process.execPath,['server.mjs'],{cwd:new URL('../',import.meta.url),env:{...process.env,HOST:'127.0.0.1',PORT:String(port),BUILTIN_STUN:'0',DATA_DIR:dataDir},windowsHide:true,stdio:['ignore','pipe','pipe']});let log='';child.stdout.on('data',x=>log+=x);child.stderr.on('data',x=>log+=x);
async function post(route,body){const r=await fetch(base+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});assert.equal(r.status,200,route);return r.json();}
const auth=x=>({peerId:x.peer.id,token:x.token}),directory=async()=>(await(await fetch(base+'/api/rooms')).json()).rooms;
try{
 for(let i=0;i<100;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}if(i===99)throw Error(log);await new Promise(r=>setTimeout(r,50));}
 const owner=await post('/api/join',{roomId:'public',name:'Пегма'}),other=await post('/api/join',{roomId:'public',name:'Чаня'});
 const visitor=await post('/api/presence',{action:'create',name:'Outside voice'});await post('/api/presence',{...visitor,name:'Outside voice',away:true});let presence=(await(await fetch(base+'/api/presence')).json()).people;assert(presence.some(p=>p.name==='Outside voice'&&p.status==='away'&&!p.room));assert(!JSON.stringify(presence).includes(visitor.token));
 await post('/api/presence',{...visitor,name:'Пегма',voice:auth(owner)});presence=(await(await fetch(base+'/api/presence')).json()).people;assert.equal(presence.filter(p=>p.name==='Пегма').length,1);assert.equal(presence.find(p=>p.id===visitor.id).room.id,'public');
 await post('/api/presence',{...visitor,name:'Пегма',voice:{peerId:other.peer.id,token:'forged'}});presence=(await(await fetch(base+'/api/presence')).json()).people;assert.equal(presence.find(p=>p.id===visitor.id).room,null);await post('/api/presence',{...visitor,action:'hide'});
 await post('/api/join',{roomId:'private',name:'Hidden member',password:'secret'});await post('/api/join',{roomId:'hidden',name:'Invisible',listed:false});
 await post('/api/activity',{...auth(owner),activity:{enabled:true,name:'Counter-Strike 2',source:'automatic',startedAt,icon,processes:['private.exe'],path:'C:/private'}});
 const snapshot=await post('/api/resume',auth(owner));assert.equal(snapshot.peer.activity.icon,icon);assert.equal(snapshot.peer.activity.startedAt,startedAt);assert(!JSON.stringify(snapshot.peer.activity).includes('private'));
 let rooms=await directory();assert.deepEqual(rooms.find(r=>r.id==='public').people.map(p=>p.name),['Пегма','Чаня']);assert.deepEqual(rooms.find(r=>r.id==='private').people,[]);assert(!rooms.some(r=>r.id==='hidden'));assert(!JSON.stringify(rooms).includes(icon));assert(!JSON.stringify(rooms).includes(owner.token));
 await post('/api/activity',{...auth(owner),activity:{enabled:true,name:'Manual',source:'manual',startedAt,icon}});let activity=(await post('/api/resume',auth(owner))).peer.activity;assert.equal(activity.icon,'');assert.equal(activity.startedAt,0);
 await post('/api/activity',{...auth(owner),activity:{enabled:true,name:'Invalid',source:'automatic',startedAt:Date.now()+1e8,icon:'data:image/svg+xml,invalid'}});activity=(await post('/api/resume',auth(owner))).peer.activity;assert.equal(activity.icon,'');assert.equal(activity.startedAt,0);
 await post('/api/leave',auth(other));rooms=await directory();assert.equal(rooms.find(r=>r.id==='public').people.length,1);
 console.log('PASS: noise gate attenuation/hold/recovery/bypass; volume 0–200; presence name/game search; public/password/hidden privacy; game PNG/start-time validation; leave removes presence');
}finally{if(child.exitCode===null){const ended=once(child,'exit');child.kill();await ended;}}

import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {filterRoomDirectory} from '../public/collaboration.js';
const dataDir=await fs.mkdtemp(path.join(os.tmpdir(),'voxora-room-delete-'));
const port=26000+(process.pid%4000),base=`http://127.0.0.1:${port}`;
let child,logs='';
async function start(){
  child=spawn(process.execPath,['server.mjs'],{cwd:new URL('../',import.meta.url),env:{...process.env,PORT:String(port),HOST:'127.0.0.1',BUILTIN_STUN:'0',DATA_DIR:dataDir},stdio:['ignore','pipe','pipe'],windowsHide:true});
  child.stdout.on('data',d=>logs+=d);child.stderr.on('data',d=>logs+=d);
  for(let n=0;n<80;n++){try{if((await fetch(base+'/api/health')).ok)return;}catch{}await new Promise(r=>setTimeout(r,75));}
  throw Error(logs);
}
async function stop(){if(child?.exitCode===null){const ended=once(child,'exit');child.kill();await ended;}}
async function post(route,body,status=200){const response=await fetch(base+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await response.json();assert.equal(response.status,status,`${route}: ${JSON.stringify(data)}`);return data;}
const auth=peer=>({peerId:peer.peer.id,token:peer.token});
const directory=async()=>(await (await fetch(base+'/api/rooms')).json()).rooms;
try{
  await start();
  const host=await post('/api/join',{roomId:'remove-me',roomTitle:'Тест удаления',name:'Хозяин',password:'private'});
  const member=await post('/api/join',{roomId:'remove-me',name:'Участник',password:'private'});
  const outsider=await post('/api/join',{roomId:'keep-me',name:'Другой'});
  await post('/api/room/delete',{confirmRoomId:'remove-me'},401);
  await post('/api/room/delete',{...auth(member),confirmRoomId:'remove-me'},403);
  await post('/api/room/delete',{...auth(outsider),confirmRoomId:'remove-me'},400);
  await post('/api/room/delete',{...auth(host),confirmRoomId:' remove-me'},400);
  const sound=await post('/api/sounds/custom',{...auth(host),name:'Archive QA',dataUrl:'data:audio/wav;base64,UklGRiQAAABXQVZF'});
  const id=sound.sound.id;
  await post('/api/chat/send',{...auth(member),text:'Delete with members connected'});
  const events=await fetch(`${base}/api/events?peerId=${member.peer.id}&eventToken=${member.eventToken}`);
  const reader=events.body.getReader();await reader.read();
  // Force the atomic rename to fail: target directory occupies the temporary filename.
  await fs.mkdir(path.join(dataDir,'rooms.json.tmp'));
  await post('/api/room/delete',{...auth(host),confirmRoomId:'remove-me'},500);
  assert((await directory()).some(room=>room.id==='remove-me'));
  assert.equal((await post('/api/sounds/list',auth(host))).sounds.length,1);
  await post('/api/resume',auth(member));
  await fs.rmdir(path.join(dataDir,'rooms.json.tmp'));
  await post('/api/room/delete',{...auth(host),confirmRoomId:'remove-me'});
  let stream='';const timeout=setTimeout(()=>reader.cancel(),4000);
  try{for(;;){const {value,done}=await reader.read();if(done)break;stream+=new TextDecoder().decode(value);}}finally{clearTimeout(timeout);}
  assert.match(stream,/event: room-deleted/,'Connected participants receive deletion event');
  assert(!(await directory()).some(room=>room.id==='remove-me'));
  await post('/api/resume',auth(host),401);await post('/api/resume',auth(member),401);
  await post('/api/resume',auth(outsider));
  await post('/api/room/delete',{...auth(host),confirmRoomId:'remove-me'},401);
  await post('/api/join',{roomId:'remove-me',recover:true,expectedCreatedAt:host.room.createdAt,name:'Recovery'},410);
  assert.equal((await fetch(base+'/api/sounds/file/'+id)).status,404);
  const saved=JSON.parse(await fs.readFile(path.join(dataDir,'rooms.json'),'utf8'));
  assert.equal(saved.archives.length,1);assert.equal(saved.archives[0].room.title,'Тест удаления');assert.deepEqual(saved.archives[0].soundIds,[id]);
  assert(saved.archives[0].room.password.hash,'Protected room retains password record in private archive');
  assert(!JSON.stringify(await directory()).includes('archives'),'Archive is not public');
  const files=await fs.readdir(path.join(dataDir,'sounds'));assert(files.some(file=>file.startsWith(id)),'Audio file retained');
  await stop();await start();
  assert(!(await directory()).some(room=>room.id==='remove-me'),'Deletion survives restart');
  assert.equal((await fetch(base+'/api/sounds/file/'+id)).status,404,'Sound revocation survives restart');
  const recreated=await post('/api/join',{roomId:'remove-me',name:'New owner'});
  assert.equal((await post('/api/sounds/list',auth(recreated))).sounds.length,0,'Same address does not inherit archived audio');
  await post('/api/soundboard',{...auth(recreated),effect:'custom:'+id},400);
  await post('/api/sounds/delete',{...auth(recreated),id},404);
  await post('/api/join',{roomId:'remove-me',recover:true,expectedCreatedAt:host.room.createdAt,name:'Stale'},410);
  await post('/api/room/delete',{...auth(recreated),confirmRoomId:'remove-me'});
  assert.equal(JSON.parse(await fs.readFile(path.join(dataDir,'rooms.json'),'utf8')).archives.length,2);
  const idle=await post('/api/join',{roomId:'idle',name:'First'});await post('/api/leave',auth(idle));
  assert.equal((await directory()).find(room=>room.id==='idle').active,false);
  const manager=await post('/api/join',{roomId:'idle',name:'Manager'});await post('/api/room/delete',{...auth(manager),confirmRoomId:'idle'});
  const items=[{id:'a',title:'Вечер',active:true},{id:'b',title:'Работа',active:false}];
  assert.deepEqual(filterRoomDirectory(items,'ВЕЧЕР','active'),[items[0]]);
  assert.deepEqual(filterRoomDirectory(items,'','empty'),[items[1]]);
  assert.equal(filterRoomDirectory(items,'missing').length,0);
  console.log('PASS: owner-only deletion, typed confirmation, SSE, session revocation, recovery guard, disk rollback, archive, restart, recreated address sound isolation, idle-room management, directory search/filters');
}finally{await stop();}

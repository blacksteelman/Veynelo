// 12.0 rooms on the server: topic, a people limit below the server's one, «только слушать» (newcomers cannot unmute
// until the owner gives the word), all of it kept across a restart; server events (create, going, cancel only by the
// author, finished ones leave by themselves); the «Отошёл» rule is announced only when the server owner turns it on.
import {spawn} from 'node:child_process';import crypto from 'node:crypto';import {once} from 'node:events';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const data=fs.mkdtempSync(path.join(os.tmpdir(),'voxora-rooms12-'));
const wait=ms=>new Promise(r=>setTimeout(r,ms));const key=()=>crypto.randomBytes(32).toString('hex');
let child,base;
async function start(env={}){const port=24000+Math.floor(Math.random()*2500);base=`http://127.0.0.1:${port}`;
 child=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port),HOST:'127.0.0.1',BUILTIN_STUN:'0',DATA_DIR:data,...env},stdio:'ignore',windowsHide:true});
 for(let n=0;n<100;n++){try{if((await fetch(base+'/api/health')).ok)return;}catch{}await wait(80);}throw Error('server did not start');}
async function stop(){if(child&&child.exitCode===null&&child.signalCode===null){const ended=once(child,'exit');child.kill();await ended;}await wait(120);}
const post=async(p,body)=>{const r=await fetch(base+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:r.status,body:await r.json().catch(()=>({}))};};
const get=async p=>(await fetch(base+p)).json();
const auth=p=>({peerId:p.peer.id,token:p.token});
try{
 await start();
 const owner=(await post('/api/join',{roomId:'kino',roomTitle:'Кино',name:'Хозяин'})).body;
 assert.equal(owner.afk,null,'the «Отошёл» rule is off unless the server owner turns it on');
 assert.deepEqual([owner.room.topic,owner.room.limit,owner.room.listenOnly],['',12,false],'defaults (12.0: the server default is 12)');
 // ---- topic, limit, listen-only ----
 const guest=(await post('/api/join',{roomId:'kino',name:'Гость'})).body;
 assert.equal((await post('/api/room/options',{...auth(guest),topic:'взлом'})).status,403,'only the owner changes the room');
 const set=await post('/api/room/options',{...auth(owner),topic:'  Смотрим <b>Дюну</b>\nв 20:00  ',limit:3,listenOnly:true});
 assert.deepEqual([set.body.room.topic,set.body.room.limit,set.body.room.listenOnly],['Смотрим b Дюну /b в 20:00',3,true]);
 assert.equal((await post('/api/room/options',{...auth(owner),limit:99})).body.room.limit,12,'a limit above the server maximum means «as on the server»');
 await post('/api/room/options',{...auth(owner),limit:3});
 const dir=(await get('/api/rooms')).rooms.find(r=>r.id==='kino');assert.deepEqual([dir.topic,dir.maxParticipants,dir.listenOnly],['Смотрим b Дюну /b в 20:00',3,true],'the catalogue shows topic and limit');
 const third=(await post('/api/join',{roomId:'kino',name:'Третий'})).body;
 assert.equal(third.peer.canSpeak,false,'a newcomer of a «только слушать» room has no word');
 assert.equal(third.peers.find(p=>p.id===owner.peer.id).canSpeak,true,'the owner always has it');
 assert.equal(third.peers.find(p=>p.id===guest.peer.id).canSpeak,true,'people who were in the room before keep it');
 assert.equal((await post('/api/join',{roomId:'kino',name:'Четвёртый'})).status,409,'the room limit of three is enforced');
 // a listener cannot un-mute himself
 await post('/api/state',{...auth(third),muted:false,speaking:true,voiceLevel:.5});
 const seen=(await post('/api/resume',auth(owner))).body;const thirdSeen=(seen.peers||[]).find(p=>p.id===third.peer.id);
 if(thirdSeen)assert.equal(thirdSeen.muted,true,'the server keeps a listener muted whatever his app says');
 assert.equal((await post('/api/room/speak',{...auth(guest),targetId:third.peer.id,allow:true})).status,403,'only the owner gives the word');
 assert.equal((await post('/api/room/speak',{...auth(owner),targetId:third.peer.id,allow:true})).body.allow,true);
 assert.equal((await post('/api/room/speak',{...auth(owner),targetId:'nobody',allow:true})).status,404);
 assert.equal((await post('/api/room/speak',{...auth(owner),targetId:third.peer.id,allow:false})).body.allow,false,'the word can be taken back');
 for(const p of [third,guest,owner])await post('/api/leave',auth(p));
 await wait(700);await stop();await start({AFK_MINUTES:'15'});
 const again=(await post('/api/join',{roomId:'kino',name:'Хозяин'})).body;
 assert.deepEqual([again.room.topic,again.room.limit,again.room.listenOnly],['Смотрим b Дюну /b в 20:00',3,true],'topic, limit and listen-only survive a restart');
 assert.deepEqual(again.afk,{minutes:15,roomId:'afk',title:'Отошёл'},'the «Отошёл» rule is announced when it is on');
 assert.deepEqual((await get('/api/rooms')).afk,{minutes:15,roomId:'afk',title:'Отошёл'});
 // ---- events ----
 const A={memberKey:key(),name:'Пегма'},B={memberKey:key(),name:'Андуча'},at=Date.now()+3*3600000;
 assert.equal((await post('/api/schedule/create',{memberKey:'x',title:'t',at})).status,401);
 assert.equal((await post('/api/schedule/create',{...A,title:'Кино',at:Date.now()-3600000})).status,400,'an event in the past is refused');
 assert.equal((await post('/api/schedule/create',{...A,title:'К',at})).status,400);
 const made=await post('/api/schedule/create',{...A,title:'Кино по пятницам',at,roomId:'kino',note:'берите попкорн'});assert.equal(made.status,200);
 assert.deepEqual([made.body.event.roomTitle,made.body.event.going.map(g=>g.name).join(),made.body.event.note],['Кино','Пегма','берите попкорн'],'the author goes by default; the room title is filled in');
 const id=made.body.event.id;
 assert.deepEqual((await post('/api/schedule/going',{...B,id})).body.event.going.map(g=>g.name),['Пегма','Андуча']);
 assert.deepEqual((await post('/api/schedule/going',{...B,id,going:false})).body.event.going.map(g=>g.name),['Пегма'],'changed my mind');
 assert.equal((await post('/api/schedule/delete',{...B,id})).status,403,'only the author cancels');
 await post('/api/schedule/create',{...B,title:'Раньше',at:Date.now()+60000});
 assert.deepEqual((await get('/api/schedule')).events.map(e=>e.title),['Раньше','Кино по пятницам'],'soonest first');
 await wait(900);await stop();
 // a finished event is dropped at the next start
 const file=path.join(data,'schedule.json'),stored=JSON.parse(fs.readFileSync(file,'utf8'));assert.equal(stored.events.length,2,'events are stored on disk');
 stored.events.find(e=>e.title==='Раньше').at=Date.now()-7*3600000;fs.writeFileSync(file,JSON.stringify(stored));
 await start();
 assert.equal((await get('/api/schedule')).events.length,1,'an event that ended more than six hours ago leaves by itself');
 assert.equal((await post('/api/schedule/delete',{...A,id})).status,200);assert.equal((await get('/api/schedule')).events.length,0);
 console.log('PASS: room topic, people limit and «только слушать» (word given and taken by the owner, server keeps listeners muted) survive a restart; server events (going, author-only cancel, order, expiry); «Отошёл» rule announced only when on');
}finally{await stop();fs.rmSync(data,{recursive:true,force:true});}

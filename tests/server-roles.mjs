// 15.0: the owner of the server, helpers, who may create rooms, the journal and the notice. Plain node.
import {spawn} from 'node:child_process';import crypto from 'node:crypto';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const data=fs.mkdtempSync(path.join(os.tmpdir(),'voxora-roles-'));
const port=19900+Math.floor(Math.random()*300),base=`http://127.0.0.1:${port}`;
const wait=ms=>new Promise(r=>setTimeout(r,ms));let srv;
async function start(){srv=spawn(process.execPath,[path.join(root,'server.mjs')],{env:{...process.env,PORT:String(port),STUN_PORT:'3493',DATA_DIR:data,SERVER_NOTICE:'из файла'},stdio:'ignore'});
 for(let i=0;i<80;i++){try{if((await fetch(base+'/api/ready')).ok)return;}catch{}await wait(100);}throw Error('server did not start');}
async function stop(){srv.kill('SIGTERM');await new Promise(r=>srv.once('exit',r));}
const key=()=>crypto.randomBytes(32).toString('hex');
const post=async(p,body)=>{const r=await fetch(base+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:r.status,body:await r.json().catch(()=>({}))};};
try{
 await start();
 const O=key(),H=key(),M=key(),G=key();
 for(const [k,n] of [[O,'Хозяин'],[H,'Помощник'],[M,'Участник']])assert.equal((await post('/api/account/register',{memberKey:k,name:n,password:'secret-1'})).status,200,'register '+n);
 // nobody owns the server yet; the code appears in the data folder; a guest and a wrong code get nothing
 let r=await post('/api/server/role',{memberKey:O,name:'Хозяин'});assert.deepEqual([r.body.role,r.body.hasOwner,r.body.createRooms],['member',false,'all']);
 const code=fs.readFileSync(path.join(data,'owner-claim.txt'),'utf8').trim();assert.match(code,/^\d{8}$/);
 assert.equal((await post('/api/server/claim',{memberKey:G,name:'Гость',code})).status,403,'a guest cannot own the server');
 assert.equal((await post('/api/server/claim',{memberKey:O,name:'Хозяин',code:'00000000'})).status,403,'wrong code');
 assert.equal((await post('/api/server/panel',{memberKey:O,name:'Хозяин'})).status,403,'no panel before the claim');
 r=await post('/api/server/claim',{memberKey:O,name:'Хозяин',code});assert.equal(r.status,200);assert.equal(r.body.role,'owner');
 assert.equal(fs.existsSync(path.join(data,'owner-claim.txt')),false,'the code is used once');
 assert.equal((await post('/api/server/claim',{memberKey:M,name:'Участник',code})).status,409,'only one owner');
 assert.equal((await post('/api/account/me',{memberKey:O,name:'Хозяин'})).body.account.role,'owner');
 // the panel: people with roles; the notice comes from the settings file until it is set in the app
 r=await post('/api/server/panel',{memberKey:O,name:'Хозяин'});assert.equal(r.status,200);assert.equal(r.body.notice,'из файла');assert.equal(r.body.people.length,3);assert.equal(r.body.people[0].role,'owner');
 const helper=r.body.people.find(p=>p.name==='Помощник'),member=r.body.people.find(p=>p.name==='Участник');
 assert.equal((await post('/api/server/panel',{memberKey:M,name:'Участник'})).status,403,'a member has no panel');
 // the owner names a helper; a helper sees the panel but cannot change the server or name helpers
 assert.equal((await post('/api/server/set-role',{memberKey:O,name:'Хозяин',id:helper.id,role:'helper'})).status,200);
 assert.equal((await post('/api/server/panel',{memberKey:H,name:'Помощник'})).body.role,'helper');
 assert.equal((await post('/api/server/set',{memberKey:H,name:'Помощник',notice:'взлом'})).status,403);
 assert.equal((await post('/api/server/set-role',{memberKey:H,name:'Помощник',id:member.id,role:'helper'})).status,403);
 assert.equal((await post('/api/server/set-role',{memberKey:O,name:'Хозяин',id:(await post('/api/account/me',{memberKey:O,name:'Хозяин'})).body.account.id,role:'member'})).status,400,'the owner cannot drop the role by accident');
 // the notice set in the app reaches everybody through /api/health
 assert.equal((await post('/api/server/set',{memberKey:O,name:'Хозяин',notice:'Сегодня в 21:00 <b>рейд</b>'})).status,200);
 assert.equal((await (await fetch(base+'/api/health')).json()).notice,'Сегодня в 21:00 b рейд /b');
 // who may create rooms
 const join=(k,name,roomId)=>post('/api/join',{roomId,roomTitle:roomId,name,memberKey:k});
 assert.equal((await join(G,'Гость','open-room')).status,200,'by default anybody creates a room');
 // 15.0: the term of keeping channel messages — the owner only, a few sane values, remembered
 { let k=await post('/api/server/set',{memberKey:O,name:'Хозяин',retentionDays:90});assert.equal(k.status,200);assert.equal(k.body.retentionDays,90);
   assert.equal((await post('/api/server/set',{memberKey:O,name:'Хозяин',retentionDays:7})).status,400,'an odd term is refused');
   assert.equal((await post('/api/server/panel',{memberKey:O,name:'Хозяин'})).body.retentionDays,90,'the panel shows it');
   const ch=await (await fetch(base+'/api/channels')).json();assert.equal(ch.retentionDays,90,'the channels use it');assert.ok((ch.channels||[]).length>=1,'the list of channels is not lost by saving the term'); }
 assert.equal((await post('/api/server/set',{memberKey:O,name:'Хозяин',createRooms:'members'})).status,200);
 assert.equal((await join(G,'Гость','guest-room')).status,403,'a guest cannot create a room now');
 assert.equal((await join(key(),'Другой гость','open-room')).status,200,'…but another guest still enters an existing one');
 assert.equal((await join(M,'Участник','member-room')).status,200);
 assert.equal((await post('/api/server/set',{memberKey:O,name:'Хозяин',createRooms:'helpers'})).status,200);
 assert.equal((await join(M,'Участник','member-room-2')).status,403);
 assert.equal((await join(H,'Помощник','helper-room')).status,200);
 assert.equal((await post('/api/server/set',{memberKey:O,name:'Хозяин',createRooms:'whatever'})).status,400);
 // a helper removes somebody else's message in a common channel; a member cannot; it lands in the journal
 const channels=(await (await fetch(base+'/api/channels')).json()).channels,ch=channels[0].id;
 const sent=await post(`/api/channels/${ch}/send`,{memberKey:M,name:'Участник',text:'лишнее сообщение'});assert.equal(sent.status,200,JSON.stringify(sent.body));
 const mid=sent.body.message?.id||sent.body.id;assert.ok(mid,'message id');
 assert.equal((await post(`/api/channels/${ch}/delete`,{memberKey:G,name:'Гость',messageId:mid})).status,403);
 assert.equal((await post(`/api/channels/${ch}/delete`,{memberKey:H,name:'Помощник',messageId:mid})).status,200);
 r=await post('/api/server/panel',{memberKey:O,name:'Хозяин'});const actions=r.body.audit.map(a=>a.action);
 for(const a of ['owner','role','notice','create-rooms','delete-message'])assert.ok(actions.includes(a),'journal has '+a+': '+actions.join(','));
 assert.equal(r.body.audit.find(a=>a.action==='delete-message').by,'Помощник');
 // 15.0: a helper takes the word from a person in a room that is not theirs, and gives it back; a plain member cannot; it is in the journal
 { const oj=await join(O,'Хозяин','mod-room'),mj=await join(M,'Участник','mod-room'),hj=await join(H,'Помощник','mod-room');assert.ok(oj.body.peer&&mj.body.peer&&hj.body.peer,'three people in the room: '+JSON.stringify([oj.status,mj.status,hj.status]));
   const au=j=>({peerId:j.body.peer.id,token:j.body.token});
   let w=await post('/api/room/speak',{...au(hj),targetId:mj.body.peer.id,allow:false});assert.equal(w.status,200,JSON.stringify(w.body));assert.equal(w.body.allow,false,'the helper took the word');
   assert.equal((await post('/api/room/speak',{...au(mj),targetId:hj.body.peer.id,allow:false})).status,403,'a member cannot do it');
   w=await post('/api/room/speak',{...au(hj),targetId:mj.body.peer.id,allow:true});assert.equal(w.body.allow,true,'and gave it back');
   const log=(await post('/api/server/panel',{memberKey:O,name:'Хозяин'})).body.audit.map(a=>a.action);assert.ok(log.includes('take-word')&&log.includes('give-word'),'both are in the journal: '+log.join(','));
   for(const j of [oj,mj,hj])await post('/api/leave',au(j)); }
 // 15.0: a guest (no account) who is in a room is listed in the panel with that room; people with accounts are not among the guests
 { const gj=await join(G,'Гость Вася','guest-room-seed');let p=await post('/api/server/panel',{memberKey:O,name:'Хозяин'});
   if(!gj.body.peer){ /* guests may not create rooms under the «helpers» policy: the owner opens it first */ const oj=await join(O,'Хозяин','guest-room');const g2=await join(G,'Гость Вася','guest-room');assert.ok(g2.body.peer,'the guest enters a room that exists: '+JSON.stringify(g2.body));
     p=await post('/api/server/panel',{memberKey:O,name:'Хозяин'});assert.ok(p.body.guests.some(g=>g.name==='Гость Вася'&&g.room==='guest-room'),'the guest and the room: '+JSON.stringify(p.body.guests));assert.ok(!p.body.guests.some(g=>g.name==='Хозяин'),'a person with an account is not a guest');
     await post('/api/leave',{peerId:g2.body.peer.id,token:g2.body.token});p=await post('/api/server/panel',{memberKey:O,name:'Хозяин'});assert.ok(!p.body.guests.some(g=>g.name==='Гость Вася'),'gone from the list after leaving');await post('/api/leave',{peerId:oj.body.peer.id,token:oj.body.token}); }
   else { p=await post('/api/server/panel',{memberKey:O,name:'Хозяин'});assert.ok(p.body.guests.some(g=>g.name==='Гость Вася'),'the guest is listed');await post('/api/leave',{peerId:gj.body.peer.id,token:gj.body.token}); }
   assert.equal((await post('/api/server/panel',{memberKey:M,name:'Участник'})).status,403,'the panel with guests is for the owner and helpers only'); }
 // everything survives a restart
 await stop();await start();
 r=await post('/api/server/panel',{memberKey:O,name:'Хозяин'});assert.equal(r.body.role,'owner');assert.equal(r.body.createRooms,'helpers');assert.equal(r.body.people.find(p=>p.name==='Помощник').role,'helper');assert.ok(r.body.audit.length>=5);
 console.log('PASS: server roles — one owner by a one-time code, helpers, panel, notice from the app, who creates rooms, moderated delete, journal, kept after restart');
}finally{try{await stop();}catch{}fs.rmSync(data,{recursive:true,force:true});}

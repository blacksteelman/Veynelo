// 12.0 people on the server: profile card (about, banner, status that expires, time zone), a private note about a
// person, the block list (no requests, no messages, friendship ends), group conversations (2–10 people, only own
// friends, messages only for members, leave / add / rename), a presence event for friends, sign-in by a code.
import {spawn} from 'node:child_process';import crypto from 'node:crypto';import {once} from 'node:events';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const data=fs.mkdtempSync(path.join(os.tmpdir(),'voxora-people-'));
const port=26500+Math.floor(Math.random()*2500),base=`http://127.0.0.1:${port}`;
const wait=ms=>new Promise(r=>setTimeout(r,ms));const key=()=>crypto.randomBytes(32).toString('hex');
const child=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port),HOST:'127.0.0.1',BUILTIN_STUN:'0',DATA_DIR:data},stdio:'ignore',windowsHide:true});
const post=async(p,body)=>{const r=await fetch(base+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:r.status,body:await r.json().catch(()=>({}))};};
const get=async(p,k)=>{const r=await fetch(base+p,{headers:{'x-voxora-key':k}});return {status:r.status,body:await r.json().catch(()=>({}))};};
async function stream(memberKey){const {body}=await post('/api/channels/ticket',{memberKey});const ctrl=new AbortController();
 const r=await fetch(`${base}/api/channels/stream?ticket=${body.ticket}`,{signal:ctrl.signal});const reader=r.body.getReader(),dec=new TextDecoder();let text='';
 (async()=>{try{for(;;){const {value,done}=await reader.read();if(done)break;text+=dec.decode(value);}}catch{}})();return {text:()=>text,close:()=>ctrl.abort()};}
const streams=[];
try{
 for(let n=0;n<100;n++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await wait(80);}
 const P={memberKey:key(),name:'Пегма'},A={memberKey:key(),name:'Андуча'},S={memberKey:key(),name:'Сталкер'},K={memberKey:key(),name:'Кот'};
 const ids={};for(const [n,who] of Object.entries({P,A,S,K})){const r=await post('/api/account/register',{...who,password:'секрет123'});assert.equal(r.status,200,JSON.stringify(r.body));ids[n]=r.body.account.id;}
 const befriend=async(x,y)=>{await post('/api/friends/request',{...x,name:y.name});await post('/api/friends/request',{...y,name:x.name});};
 await befriend(P,A);await befriend(P,S);await befriend(P,K);
 // ---- card ----
 const pic=await (await fetch(base+'/api/files/upload',{method:'POST',headers:{'x-voxora-key':P.memberKey,'x-file-name':'banner.png','Content-Type':'image/png'},body:Buffer.from('89504e470d0a1a0a','hex')})).json();
 const zip=await (await fetch(base+'/api/files/upload',{method:'POST',headers:{'x-voxora-key':P.memberKey,'x-file-name':'x.zip','Content-Type':'application/zip'},body:Buffer.from('zip')})).json();
 assert.equal((await post('/api/account/card',{...P,banner:zip.file.id})).status,400,'the banner must be a picture');
 const until=Date.now()+3600000;
 const card=await post('/api/account/card',{...P,about:'  Люблю <b>кино</b>\nи теннис  ',banner:pic.file.id,statusText:'в отпуске до пятницы',statusUntil:until,tz:'Europe/Moscow'});
 assert.equal(card.status,200);assert.deepEqual([card.body.account.card.about,card.body.account.card.status.text,card.body.account.card.status.until,card.body.account.card.tz],['Люблю bкино/b\nи теннис','в отпуске до пятницы',until,'Europe/Moscow']);
 assert.match(card.body.account.card.banner,/^\/api\/files\//);
 assert.equal((await post('/api/account/card',{...P,tz:'Mars/Olympus'})).body.account.card.tz,'','an unknown time zone is dropped');
 await post('/api/account/card',{...P,tz:'Europe/Moscow'});
 const seen=await get('/api/account/card?id='+ids.P,A.memberKey);assert.equal(seen.body.account.card.about,'Люблю bкино/b\nи теннис');assert.equal(seen.body.account.friend,true);
 assert.equal((await post('/api/account/me',A)).body.friends.find(f=>f.id===ids.P).card.status.text,'в отпуске до пятницы','friends get the card with the friend list');
 await post('/api/account/card',{...P,statusText:'уже прошло',statusUntil:Date.now()+1200});await wait(1500);
 assert.equal((await get('/api/account/card?id='+ids.P,A.memberKey)).body.account.card.status,null,'an expired status is not shown');
 assert.equal((await get('/api/account/card?id='+ids.P,key())).status,403,'cards are for signed-in people of this server');
 // ---- private note ----
 await post('/api/account/note',{...A,id:ids.P,text:'должен мне пиццу'});
 assert.equal((await post('/api/account/me',A)).body.notes[ids.P],'должен мне пиццу');
 assert.equal((await get('/api/account/card?id='+ids.P,A.memberKey)).body.account.note,'должен мне пиццу');
 assert.equal((await get('/api/account/card?id='+ids.P,S.memberKey)).body.account.note,'','a note is seen only by its author');
 assert.equal(JSON.stringify((await post('/api/account/me',P)).body).includes('пиццу'),false,'…and never by the person it is about');
 // ---- groups ----
 assert.equal((await post('/api/group/create',{...P,name:'Двое',members:[ids.A]})).status,400,'two people have direct messages');
 assert.equal((await post('/api/group/create',{...A,name:'Чужие',members:[ids.S,ids.K]})).status,400,'only own friends can be gathered');
 const made=await post('/api/group/create',{...P,name:'Кино-клуб',members:[ids.A,ids.S,'a-0000000000000000']});assert.equal(made.status,200,JSON.stringify(made.body));
 const gid=made.body.group.id;assert.deepEqual(made.body.group.members.map(m=>m.name),['Пегма','Андуча','Сталкер']);
 streams.push(await stream(A.memberKey),await stream(K.memberKey));await wait(300);
 const msg=await post(`/api/group/${gid}/send`,{...S,text:'в пятницу в 20:00?'});assert.equal(msg.status,200);
 assert.equal((await post(`/api/group/${gid}/send`,{...K,text:'пустите'})).status,404,'not a member — no such conversation');
 assert.equal((await get(`/api/group/${gid}/messages`,K.memberKey)).status,404);
 assert.deepEqual((await get(`/api/group/${gid}/messages`,A.memberKey)).body.messages.map(m=>`${m.name}: ${m.text}`),['Сталкер: в пятницу в 20:00?']);
 await wait(300);assert.ok(streams[0].text().includes('event: group-message'),'members get the message live');assert.ok(!streams[1].text().includes('group-message'),'others do not');
 assert.equal((await post(`/api/group/${gid}/add`,{...A,id:ids.K})).status,403,'you can add only your own friend');
 assert.equal((await post(`/api/group/${gid}/add`,{...P,id:ids.K})).status,200);
 assert.equal((await post('/api/account/me',K)).body.groups[0].name,'Кино-клуб','the added person sees the conversation');
 assert.equal((await post(`/api/group/${gid}/rename`,{...K,name:'Киноклуб по пятницам'})).body.groups[0].name,'Киноклуб по пятницам');
 const found=await get('/api/search?q='+encodeURIComponent('пятницу'),A.memberKey);assert.ok(found.body.results.some(r=>r.kind==='group'&&r.id===gid),'the search over everything covers group conversations');
 assert.equal((await get('/api/search?q='+encodeURIComponent('пятницу'),key())).body.results.length,0);
 await post(`/api/group/${gid}/leave`,S);
 assert.deepEqual((await post('/api/account/me',P)).body.groups[0].members.map(m=>m.name),['Пегма','Андуча','Кот'],'leaving removes only that person');
 assert.equal((await post('/api/account/me',S)).body.groups.length,0);
 // ---- block ----
 const blocked=await post('/api/account/block',{...P,id:ids.A});
 assert.deepEqual(blocked.body.blocked.map(b=>b.name),['Андуча']);assert.ok(!blocked.body.friends.some(f=>f.id===ids.A),'a blocked person is no longer a friend');
 assert.equal(blocked.body.blockedMembers.length,1,'the app learns whose messages to hide');
 assert.equal((await post(`/api/dm/${ids.P}/send`,{...A,text:'эй'})).status,403,'no direct messages from a blocked person');
 const again=await post('/api/friends/request',{...A,name:'Пегма'});assert.equal(again.status,200,'the blocked person is not told');
 assert.equal((await post('/api/account/me',P)).body.incoming.length,0,'…and the request never arrives');
 assert.equal((await post('/api/friends/request',{...P,name:'Андуча'})).status,400,'unblock first to befriend again');
 assert.deepEqual((await post('/api/account/block',{...P,id:ids.A,block:false})).body.blocked,[]);
 assert.equal((await post('/api/account/block',{...P,name:'Никто'})).status,404);
 // ---- presence for friends ----
 const watcher=await stream(S.memberKey);streams.push(watcher);await wait(300);const before=watcher.text().length;
 const joined=await post('/api/join',{roomId:'people',name:'Пегма',memberKey:P.memberKey});assert.equal(joined.status,200);
 await wait(1500);assert.ok(watcher.text().slice(before).includes('"presence":"'+ids.P+'"'),'a friend is told when I enter a room');
 assert.equal((await post('/api/account/me',S)).body.friends.find(f=>f.id===ids.P).room.id,'people','…and sees where I am');
 // ---- sign in by a code ----
 const newDevice={memberKey:key(),name:'Пегма'};
 assert.equal((await post('/api/account/link-code',newDevice)).status,403,'a code is given only to a signed-in device');
 const code=await post('/api/account/link-code',P);assert.match(code.body.code,/^\d{6}$/);
 assert.equal((await post('/api/account/link',{...newDevice,code:'000000'===code.body.code?'111111':'000000'})).status,403,'a wrong code is refused');
 const linked=await post('/api/account/link',{...newDevice,code:code.body.code.slice(0,3)+' '+code.body.code.slice(3)});assert.equal(linked.status,200,JSON.stringify(linked.body));assert.equal(linked.body.account.id,ids.P,'the new device is in the account without a password');
 assert.equal((await post('/api/account/link',{memberKey:key(),name:'x',code:code.body.code})).status,403,'a code works once');
 let limited=false;for(let i=0;i<12&&!limited;i++)limited=(await post('/api/account/link',{memberKey:key(),name:'x',code:String(100000+i)})).status===429;assert.ok(limited,'guessing codes is limited');
 // stored on disk without secrets leaking into the card
 await wait(400);const disk=JSON.parse(fs.readFileSync(path.join(data,'accounts.json'),'utf8'));assert.equal(disk.groups.length,1);assert.ok(disk.accounts.find(a=>a.id===ids.P).card.about);
 console.log('PASS: profile card (about, banner, expiring status, time zone), private notes, block list (friendship, requests, messages), group conversations (members only, add / rename / leave, search), presence event for friends, sign-in by a one-time code with a guess limit');
}finally{streams.forEach(s=>s.close());if(child.exitCode===null&&child.signalCode===null){const ended=once(child,'exit');child.kill();await ended;}fs.rmSync(data,{recursive:true,force:true});}

// Optional accounts, friends, direct messages and expiring invites on the server. Plain node.
import {spawn} from 'node:child_process';import crypto from 'node:crypto';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const data=fs.mkdtempSync(path.join(os.tmpdir(),'voxora-acc-'));
const port=19500+Math.floor(Math.random()*300),base=`http://127.0.0.1:${port}`;
const wait=ms=>new Promise(r=>setTimeout(r,ms));let srv;
async function start(){srv=spawn(process.execPath,[path.join(root,'server.mjs')],{env:{...process.env,PORT:String(port),STUN_PORT:'3494',DATA_DIR:data},stdio:'ignore'});
 for(let i=0;i<80;i++){try{if((await fetch(base+'/api/ready')).ok)return;}catch{}await wait(100);}throw Error('server did not start');}
async function stop(){srv.kill('SIGTERM');await new Promise(r=>srv.once('exit',r));}
const key=()=>crypto.randomBytes(32).toString('hex');
const post=async(p,body)=>{const r=await fetch(base+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:r.status,body:await r.json().catch(()=>({}))};};
async function stream(memberKey){
  const {body}=await post('/api/channels/ticket',{memberKey});const ctrl=new AbortController();
  const r=await fetch(`${base}/api/channels/stream?ticket=${body.ticket}`,{signal:ctrl.signal});const reader=r.body.getReader(),dec=new TextDecoder();let text='';
  (async()=>{try{for(;;){const {value,done}=await reader.read();if(done)break;text+=dec.decode(value);}}catch{}})();
  return {text:()=>text,close:()=>ctrl.abort()};
}
const streams=[];
try{
 await start();
 const A1=key(),A2=key(),B=key(),C=key();
 assert.equal((await post('/api/account/me',{memberKey:A1})).body.account,null,'no account yet');
 assert.equal((await post('/api/account/register',{memberKey:A1,name:'Пегма',password:'123'})).status,400,'short password');
 const reg=await post('/api/account/register',{memberKey:A1,name:'Пегма',password:'секрет123'});assert.equal(reg.status,200);const aId=reg.body.account.id;
 assert.equal((await post('/api/account/register',{memberKey:B,name:'пегма',password:'секрет123'})).status,409,'name taken, case-insensitive');
 assert.equal((await post('/api/account/login',{memberKey:A2,name:'Пегма',password:'не тот'})).status,403,'wrong password');
 assert.equal((await post('/api/account/login',{memberKey:A2,name:'пегма',password:'секрет123'})).body.account.id,aId,'second device logs in');
 const stored=fs.readFileSync(path.join(data,'accounts.json'),'utf8');assert.ok(!stored.includes('секрет123')&&!stored.includes(A1),'no password or device key on disk');
 const bId=(await post('/api/account/register',{memberKey:B,name:'Андуча',password:'пароль456'})).body.account.id;
 await post('/api/account/register',{memberKey:C,name:'Чужой',password:'пароль789'});
 // Brute force: after 8 tries in 10 minutes the server stops answering for that name.
 let limited=false;for(let i=0;i<10&&!limited;i++)limited=(await post('/api/account/login',{memberKey:key(),name:'Андуча',password:'подбор'+i})).status===429;assert.ok(limited,'login attempts limited');
 // DMs need friendship.
 assert.equal((await post(`/api/dm/${bId}/send`,{memberKey:A1,text:'привет'})).status,403,'not friends yet');
 const sB=await stream(B),sC=await stream(C);streams.push(sB,sC);
 const reqd=await post('/api/friends/request',{memberKey:A1,name:'андуча'});assert.deepEqual(reqd.body.outgoing.map(x=>x.id),[bId]);
 assert.deepEqual((await post('/api/account/me',{memberKey:B})).body.incoming.map(x=>x.id),[aId],'B sees the request');
 const acc=await post('/api/friends/request',{memberKey:B,name:'Пегма'});assert.deepEqual(acc.body.friends.map(x=>x.id),[aId],'mutual request makes friends');
 const meB=(await post('/api/account/me',{memberKey:B})).body;assert.equal(meB.friends[0].online,false,'A has no open app yet');
 // DM: A (device 2) writes, B's stream gets it, C's stream does not.
 const sent=await post(`/api/dm/${bId}/send`,{memberKey:A2,text:'личное сообщение'});assert.equal(sent.status,200);assert.equal(sent.body.message.name,'Пегма');
 await wait(400);assert.match(sB.text(),/event: dm-message[\s\S]*личное сообщение/,'B receives the DM live');assert.ok(!sC.text().includes('личное сообщение'),'C never sees it');
 assert.match(sB.text(),/event: friends-changed/,'friendship change delivered');
 const readB=await fetch(`${base}/api/dm/${aId}/messages`,{headers:{'X-Voxora-Key':B}});assert.equal((await readB.json()).messages[0].text,'личное сообщение');
 assert.equal((await fetch(`${base}/api/dm/${aId}/messages`,{headers:{'X-Voxora-Key':C}})).status,403,'C cannot read A↔B');
 assert.equal((await fetch(`${base}/api/dm/${aId}/messages`)).status,401,'no key, no read');
 // A stream without a ticket still gets public channel events but no DMs.
 // Remove friend → DMs closed again.
 await post('/api/friends/remove',{memberKey:B,id:aId});assert.equal((await post(`/api/dm/${bId}/send`,{memberKey:A1,text:'ещё'})).status,403);
 // Logout on device 2 unbinds it.
 await post('/api/account/logout',{memberKey:A2});assert.equal((await post('/api/account/me',{memberKey:A2})).body.account,null);
 // Invites: room with a password; invite lets in once, then it is used up.
 const join=async(extra)=>post('/api/join',{roomId:'secret-room',name:'Гость'+crypto.randomBytes(2).toString('hex'),profile:{},...extra});
 const owner=await join({password:'пароль',name:'Хозяин'});assert.equal(owner.status,200);
 const inv=await post('/api/invite/create',{peerId:owner.body.peer.id,token:owner.body.token,hours:1,uses:1});
 assert.equal(inv.status,200,JSON.stringify(inv.body));const token=inv.body.path.slice(3);
 const redirect=await fetch(base+inv.body.path,{redirect:'manual'});assert.equal(redirect.status,302);assert.match(redirect.headers.get('location'),/\/room\/secret-room\?invite=/);
 assert.equal((await join({invite:token})).status,200,'invite lets in without the password');
 assert.equal((await join({invite:token})).status,403,'single-use invite is spent');
 assert.equal((await join({})).status,403,'no password, no invite');
 const old=await fetch(`${base}/i/${'0'.repeat(24)}`,{redirect:'manual'});assert.match(old.headers.get('location'),/invite=expired/);
 // 14.0 Н2: sign out on every other device
 { const K1=key(),K2=key();const r1=await post('/api/account/register',{memberKey:K1,name:'Двойник14',password:'пароль14ok'});assert.equal(r1.status,200,'second-device account');
   const l2=await post('/api/account/login',{memberKey:K2,name:'Двойник14',password:'пароль14ok'});assert.equal(l2.status,200,'second device signs in');
   const out=await post('/api/account/logout-others',{memberKey:K1});assert.equal(out.status,200,JSON.stringify(out.body));assert.equal(out.body.signedOut,1,'one other device signed out');
   assert.equal((await post('/api/account/me',{memberKey:K2})).body.account,null,'the other device is out');assert.ok((await post('/api/account/me',{memberKey:K1})).body.account,'this device stays in');
   assert.equal((await post('/api/account/logout-others',{memberKey:K1})).body.signedOut,0,'nothing left to sign out'); }
 console.log('PASS: accounts (hash only, 2 devices, login limit), friends (mutual), DMs only for friends and only to them, invites (password bypass, use limit, expiry)');
}catch(e){console.error(e);process.exitCode=1;}finally{streams.forEach(s=>s.close());await stop().catch(()=>{});fs.rmSync(data,{recursive:true,force:true});}

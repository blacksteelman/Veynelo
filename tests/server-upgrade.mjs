// Upgrade of a real server: the server.mjs of an OLD release (8.13, 9.0, 10.0 — taken from the unpacked release folders
// in outputs/, or from VOXORA_OLD_RELEASES) fills a data folder through its own API, then the CURRENT server.mjs starts
// on the same folder. Nothing may be lost: rooms and their passwords, room chat, custom sounds, channels and their
// messages, accounts, friends and direct messages; no data file disappears; every JSON file is still readable.
// (Room chat lives in memory while the room has people — it is compared too, but is empty on both sides.)
// A release that has no folder on this machine is reported as "not checked", not as passed.
import {spawn} from 'node:child_process';import crypto from 'node:crypto';import {once} from 'node:events';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const releases=process.env.VOXORA_OLD_RELEASES||path.join(root,'..','..','outputs');
const VERSIONS=(process.env.VOXORA_UPGRADE_FROM||'8.13,9.0,10.0').split(',');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let child,base;
async function start(dir,data,port){base=`http://127.0.0.1:${port}`;let logs='';
 child=spawn(process.execPath,['server.mjs'],{cwd:dir,env:{...process.env,PORT:String(port),HOST:'127.0.0.1',BUILTIN_STUN:'0',DATA_DIR:data},stdio:['ignore','pipe','pipe'],windowsHide:true});
 child.stdout.on('data',d=>logs+=d);child.stderr.on('data',d=>logs+=d);
 for(let n=0;n<100;n++){try{if((await fetch(base+'/api/health')).ok)return;}catch{}await wait(80);}
 throw Error('server did not start in '+dir+': '+logs.slice(-600));}
async function stop(){if(child&&child.exitCode===null&&child.signalCode===null){const ended=once(child,'exit');child.kill();await ended;}await wait(150);}
const post=async(p,body)=>{const r=await fetch(base+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:r.status,body:await r.json().catch(()=>({}))};};
const get=async p=>{const r=await fetch(base+p);return {status:r.status,body:await r.json().catch(()=>({}))};};
const key=()=>crypto.randomBytes(32).toString('hex');
const auth=p=>({peerId:p.peer.id,token:p.token});
function files(dir,prefix=''){const out={};for(const e of fs.readdirSync(dir,{withFileTypes:true})){const rel=prefix+e.name;if(e.isDirectory())Object.assign(out,files(path.join(dir,e.name),rel+'/'));else out[rel]=fs.statSync(path.join(dir,e.name)).size;}return out;}
// What the server tells about its data — the same questions before and after the upgrade.
async function picture(who){
 const out={};
 out.rooms=((await get('/api/rooms')).body.rooms||[]).map(r=>`${r.id}|${r.title}|${Boolean(r.protected??r.hasPassword??r.locked)}`).sort();
 const again=await post('/api/join',{roomId:'кино-11',name:'Проверка',password:'пароль-комнаты'});
 out.joinWithPassword=again.status;out.joinWrongPassword=(await post('/api/join',{roomId:'кино-11',name:'Чужой',password:'не тот'})).status;
 if(again.status===200){
  const hist=await post('/api/chat/history',auth(again.body));
  out.chat=(hist.body.messages||again.body.chat||again.body.messages||[]).map(m=>m.text).filter(Boolean);
  const sounds=await post('/api/sounds/list',auth(again.body));
  out.sounds=(sounds.body.sounds||[]).map(s=>s.name).sort();
  await post('/api/leave',auth(again.body));
 }
 const ch=await get('/api/channels');
 if(ch.status===200){out.channels=(ch.body.channels||[]).map(c=>c.name).sort();
  out.channelMessages={};for(const c of ch.body.channels||[])out.channelMessages[c.name]=((await get(`/api/channels/${c.id}/messages`)).body.messages||[]).map(m=>`${m.name||m.author?.name||''}: ${m.text}`);}
 if(who.account){const me=await post('/api/account/me',{memberKey:who.A});out.account=me.body.account?.name||null;
  out.friends=(me.body.friends||[]).map(f=>f.name).sort();
  const login=await post('/api/account/login',{memberKey:key(),name:'Пегма-11',password:'секрет-одиннадцать'});out.login=login.status;
  if(who.bId){const dm=await (await fetch(`${base}/api/dm/${who.bId}/messages`,{headers:{'x-voxora-key':who.A}})).json().catch(()=>({}));out.dm=(dm.messages||[]).map(m=>m.text);}}
 return out;
}
const results=[],skipped=[];
for(const version of VERSIONS){
 const dir=path.join(releases,`Voxora-Linux-v${version}`);
 if(!fs.existsSync(path.join(dir,'server.mjs'))){skipped.push(version);continue;}
 const data=fs.mkdtempSync(path.join(os.tmpdir(),`voxora-upgrade-${version}-`));
 const port=27000+Math.floor(Math.random()*2000);
 const who={A:key(),B:key(),account:false,bId:''};
 try{
  // ---- the old release fills the data ----
  await start(dir,data,port);
  const host=await post('/api/join',{roomId:'кино-11',roomTitle:'Кино по пятницам',name:'Хозяин',password:'пароль-комнаты'});assert.equal(host.status,200,`${version}: old server lets the host in`);
  await post('/api/join',{roomId:'открытая-11',roomTitle:'Открытая',name:'Гость'});
  for(const text of ['первое сообщение','второе — с ёмодзи 🐈','третье'])assert.equal((await post('/api/chat/send',{...auth(host.body),text})).status,200,`${version}: room chat`);
  await post('/api/sounds/custom',{...auth(host.body),name:'Upgrade QA',dataUrl:'data:audio/wav;base64,UklGRiQAAABXQVZF'});
  if((await get('/api/channels')).status===200){
   const made=await post('/api/channels/create',{memberKey:who.A,name:'Пегма',...{name:'игры'}});
   const list=(await get('/api/channels')).body.channels||[];
   for(const c of list.slice(0,2))for(let i=0;i<3;i++)await post(`/api/channels/${c.id}/send`,{memberKey:who.A,name:'Пегма',text:`канал ${c.name}, сообщение ${i}`});
   void made;
  }
  const reg=await post('/api/account/register',{memberKey:who.A,name:'Пегма-11',password:'секрет-одиннадцать'});
  if(reg.status===200){who.account=true;
   const regB=await post('/api/account/register',{memberKey:who.B,name:'Андуча-11',password:'секрет-одиннадцать'});
   if(regB.status===200){who.bId=regB.body.account.id;await post('/api/friends/request',{memberKey:who.A,name:'Андуча-11'});await post('/api/friends/request',{memberKey:who.B,name:'Пегма-11'});
    await post(`/api/dm/${who.bId}/send`,{memberKey:who.A,text:'личное до обновления'});}}
  await post('/api/leave',auth(host.body));await wait(700);   // data is written with a short delay
  const before=await picture(who);if(process.env.VOXORA_UPGRADE_DEBUG)console.log(version,JSON.stringify(before));
  await wait(700);await stop();
  const filesBefore=files(data);
  assert.ok(before.rooms.some(r=>r.startsWith('кино-11|Кино по пятницам')),`${version}: the old server keeps the room (${before.rooms.join('; ')})`);
  // ---- the current server starts on the same data ----
  await start(root,data,port+1);
  const after=await picture(who);
  await wait(700);await stop();
  assert.deepEqual(after,before,`${version} → current: the server answers the same about its data`);
  const filesAfter=files(data);
  for(const name of Object.keys(filesBefore))assert.ok(name in filesAfter,`${version}: data file ${name} is still there after the upgrade`);
  for(const name of Object.keys(filesAfter))if(name.endsWith('.json'))JSON.parse(fs.readFileSync(path.join(data,name),'utf8'));
  // ---- and a second start of the current server changes nothing ----
  await start(root,data,port+2);const third=await picture(who);await stop();
  assert.deepEqual(third,before,`${version}: a second start after the upgrade`);
  if(who.bId)assert.deepEqual(before.dm,['личное до обновления'],`${version}: the direct message was stored by the old server`);
  assert.ok(!before.channels||before.channelMessages[before.channels[0]].length===3,`${version}: channel messages were stored by the old server`);
  results.push(`${version} (комнат ${before.rooms.length}, звуков ${before.sounds?.length??'—'}, каналов ${before.channels?.length??'нет в этой версии'}, аккаунт ${before.account||'нет в этой версии'}, личных ${before.dm?.length??'—'}, файлов ${Object.keys(filesBefore).length})`);
 }finally{await stop();fs.rmSync(data,{recursive:true,force:true});}
}
if(!results.length){console.log('PASS: skipped — no old release folders next to the project (not checked: '+skipped.join(', ')+')');process.exit(0);}
console.log('PASS: data survives the upgrade to the current server from '+results.join('; ')+(skipped.length?` — NOT CHECKED (no folder): ${skipped.join(', ')}`:''));

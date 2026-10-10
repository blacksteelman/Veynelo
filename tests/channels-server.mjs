// Text channels on the server: create, send, page, search, reactions, edit/delete only own, pictures on disk,
// persistence across a restart, bad input refused. Plain node (starts server.mjs on a free port).
import {spawn} from 'node:child_process';import crypto from 'node:crypto';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const data=fs.mkdtempSync(path.join(os.tmpdir(),'voxora-ch-'));
const port=19100+Math.floor(Math.random()*300),base=`http://127.0.0.1:${port}`;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let srv;
async function start(){srv=spawn(process.execPath,[path.join(root,'server.mjs')],{env:{...process.env,PORT:String(port),STUN_PORT:'3495',DATA_DIR:data},stdio:'ignore'});
 for(let i=0;i<80;i++){try{if((await fetch(base+'/api/ready')).ok)return;}catch{}await wait(100);}throw Error('server did not start');}
async function stop(){srv.kill('SIGTERM');await new Promise(r=>srv.once('exit',r));}
const key=()=>crypto.randomBytes(32).toString('hex');
const A={memberKey:key(),name:'Пегма'},B={memberKey:key(),name:'Андуча'};
const post=async(p,body)=>{const r=await fetch(base+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:r.status,body:await r.json()};};
const get=async p=>(await fetch(base+p)).json();
try{
 await start();
 let list=await get('/api/channels');assert.equal(list.channels[0].id,'general','default channel');
 assert.equal((await post('/api/channels/create',{...A,memberKey:'nope',name:'x'})).status,401);
 const made=await post('/api/channels/create',{...A,name:'Игры и Кино!'});assert.equal(made.status,200);const ch=made.body.channel;assert.equal(ch.name,'игры-и-кино');
 assert.equal((await post('/api/channels/create',{...B,name:'игры и кино'})).status,409,'duplicate name');
 for(let i=0;i<60;i++){const r=await post(`/api/channels/${ch.id}/send`,{...A,text:`сообщение ${i}`});if(r.status===429){await wait(10500);i--;continue;}assert.equal(r.status,200);}
 const page1=await get(`/api/channels/${ch.id}/messages`);assert.equal(page1.messages.length,50);assert.ok(page1.more);
 const page2=await get(`/api/channels/${ch.id}/messages?before=${page1.messages[0].at}`);assert.equal(page2.messages.length+page1.messages.length,60);
 const target=page1.messages.at(-1);
 const reply=await post(`/api/channels/${ch.id}/send`,{...B,text:'ответ',replyToId:target.id});assert.equal(reply.body.message.replyTo.id,target.id);
 assert.equal((await post(`/api/channels/${ch.id}/edit`,{...B,messageId:target.id,text:'взлом'})).status,403,'cannot edit others');
 assert.equal((await post(`/api/channels/${ch.id}/delete`,{...B,messageId:target.id})).status,403,'cannot delete others');
 assert.equal((await post(`/api/channels/${ch.id}/edit`,{...A,messageId:target.id,text:'исправлено'})).body.message.text,'исправлено');
 const r1=await post(`/api/channels/${ch.id}/react`,{...B,messageId:target.id,emoji:'🔥'});assert.equal(r1.body.message.reactions[0].peers.length,1);
 assert.equal((await post(`/api/channels/${ch.id}/react`,{...B,messageId:target.id,emoji:'<b>'})).status,400);
 const found=await get(`/api/channels/${ch.id}/search?q=${encodeURIComponent('исправ')}`);assert.equal(found.messages.length,1);
 // A tiny valid PNG goes to disk; an SVG pretending to be PNG is refused.
 const png='data:image/png;base64,'+Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000'+'1f15c4890000000d49444154789c6360000002000100e221bc330000000049454e44ae426082','hex').toString('base64');
 const pic=await post(`/api/channels/${ch.id}/send`,{...A,text:'',image:{data:png,w:1,h:1}});assert.equal(pic.status,200);
 const img=await fetch(base+pic.body.message.image.url);assert.equal(img.status,200);assert.equal(img.headers.get('content-type'),'image/png');
 assert.equal((await post(`/api/channels/${ch.id}/send`,{...A,image:{data:'data:image/png;base64,'+Buffer.from('<svg/>').toString('base64')}})).status,400);
 assert.equal((await fetch(base+'/api/channels/file/../../server.mjs')).status,404);
 assert.equal((await post(`/api/channels/${ch.id}/remove-channel`,{...B})).status,403,'only the creator removes');
 // Live stream delivers a new message.
 const ctrl=new AbortController();const stream=await fetch(base+'/api/channels/stream',{signal:ctrl.signal});const reader=stream.body.getReader();
 await post(`/api/channels/${ch.id}/send`,{...B,text:'живое'});let got='';const dec=new TextDecoder();
 for(let i=0;i<10&&!got.includes('живое');i++){const {value}=await reader.read();got+=dec.decode(value);}ctrl.abort();
 assert.match(got,/event: channel-message/);
 // Restart: history and pictures survive.
 await wait(900);await stop();await start();
 const after=await get(`/api/channels/${ch.id}/messages`);assert.ok(after.messages.some(m=>m.text==='исправлено'),'history persisted');
 assert.equal((await fetch(base+pic.body.message.image.url)).status,200,'picture persisted');
 list=await get('/api/channels');assert.ok(list.channels.some(c=>c.id===ch.id));
 assert.equal((await post(`/api/channels/${ch.id}/remove-channel`,{...A})).status,200);
 console.log('PASS: channels — create, 60 messages paged, reply, own-only edit/delete, reactions, search, pictures on disk, live stream, survive restart');
}catch(e){console.error(e);process.exitCode=1;}finally{await stop().catch(()=>{});fs.rmSync(data,{recursive:true,force:true});}

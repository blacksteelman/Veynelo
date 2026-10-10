// 15.0: a room is a place — it remembers who comes, when it was last alive and the last text lines; a room with a
// password remembers no lines and names nobody; everything survives a restart. Plain node.
import {spawn} from 'node:child_process';import crypto from 'node:crypto';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const data=fs.mkdtempSync(path.join(os.tmpdir(),'voxora-place-'));
const port=20900+Math.floor(Math.random()*300),base=`http://127.0.0.1:${port}`;
const wait=ms=>new Promise(r=>setTimeout(r,ms));let srv;
async function start(){srv=spawn(process.execPath,[path.join(root,'server.mjs')],{env:{...process.env,PORT:String(port),STUN_PORT:'3491',DATA_DIR:data},stdio:'ignore'});
 for(let i=0;i<80;i++){try{if((await fetch(base+'/api/ready')).ok)return;}catch{}await wait(100);}throw Error('server did not start');}
async function stop(){srv.kill('SIGTERM');await new Promise(r=>srv.once('exit',r));}
const post=async(p,body)=>{const r=await fetch(base+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:r.status,body:await r.json().catch(()=>({}))};};
const join=async(roomId,name,extra={})=>{const r=await post('/api/join',{roomId,roomTitle:roomId,name,memberKey:crypto.randomBytes(32).toString('hex'),...extra});assert.equal(r.status,200,name+': '+JSON.stringify(r.body));return {peerId:r.body.peer.id,token:r.body.token,chat:r.body.chat||[]};};
const dir=async()=>(await (await fetch(base+'/api/rooms')).json()).rooms;
try{
 await start();
 const a=await join('den','Андуча'),b=await join('den','Мира');
 for(const t of ['Собираемся в девять','Карта у Пегмы'])assert.equal((await post('/api/chat/send',{...a,text:t})).status,200);
 let room=(await dir()).find(r=>r.id==='den');assert.equal(room.participants,2);
 await post('/api/leave',a);await post('/api/leave',b);await wait(200);
 room=(await dir()).find(r=>r.id==='den');assert.equal(room.participants,0);
 assert.ok(Date.now()-room.place.lastActiveAt<5000,'remembers when it was last alive');assert.equal(room.place.lastPeople,2);assert.deepEqual(room.place.regulars.slice().sort(),['Андуча','Мира']);assert.equal(room.place.lines,2);
 // whoever comes into the empty room sees the last lines
 const c=await join('den','Тор');assert.deepEqual(c.chat.map(m=>m.text),['Собираемся в девять','Карта у Пегмы']);await post('/api/leave',c);await wait(200);
 // a room with a password keeps no lines and names nobody
 const s=await join('secret','Лис',{password:'12345678'});assert.equal((await post('/api/chat/send',{...s,text:'тайное'})).status,200);await post('/api/leave',s);await wait(200);
 room=(await dir()).find(r=>r.id==='secret');if(room){assert.deepEqual(room.place.regulars,[]);assert.equal(room.place.lines,0);}
 assert.equal(fs.readFileSync(path.join(data,fs.readdirSync(data).find(f=>/room/i.test(f)&&f.endsWith('.json'))),'utf8').includes('тайное'),false,'nothing of a protected room is written to disk');
 // after a restart the place still remembers
 await stop();await start();
 room=(await dir()).find(r=>r.id==='den');assert.equal(room.place.lastPeople,1,'the last visit was Тор alone');assert.ok(room.place.regulars.includes('Андуча')&&room.place.regulars.includes('Тор'));assert.equal(room.place.lines,2);
 const d=await join('den','Ника');assert.deepEqual(d.chat.map(m=>m.text),['Собираемся в девять','Карта у Пегмы'],'lines survive the restart');
 console.log('PASS: room as a place — last alive, how many, who comes, last text lines for the next visitor; password rooms keep nothing; kept after restart');
}finally{try{await stop();}catch{}fs.rmSync(data,{recursive:true,force:true});}

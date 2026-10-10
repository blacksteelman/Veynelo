// Small security checks of the server: hostile requests must get a plain refusal and never take the server down or
// hand out a file from outside public/. Raw sockets are used so that nothing is "fixed" by a well-behaved client.
import {spawn} from 'node:child_process';import {once} from 'node:events';import net from 'node:net';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const data=fs.mkdtempSync(path.join(os.tmpdir(),'voxora-sec-'));
const port=29000+Math.floor(Math.random()*1500),base=`http://127.0.0.1:${port}`;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let logs='';
const child=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port),HOST:'127.0.0.1',BUILTIN_STUN:'0',DATA_DIR:data},stdio:['ignore','pipe','pipe'],windowsHide:true});
child.stdout.on('data',d=>logs+=d);child.stderr.on('data',d=>logs+=d);
// One raw HTTP request; returns the status line and the body (or '' when the server just closes the socket).
function raw(text,{timeout=4000}={}){return new Promise(resolve=>{const s=net.connect(port,'127.0.0.1');let got='';const done=()=>{s.destroy();const m=/^HTTP\/1\.1 (\d+)/.exec(got);resolve({status:m?+m[1]:0,text:got});};
 s.setTimeout(timeout,done);s.on('data',d=>{got+=d;});s.on('end',done);s.on('error',done);s.on('connect',()=>s.write(text));});}
const get=p=>raw(`GET ${p} HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n`);
const post=(p,body,type='application/json')=>raw(`POST ${p} HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Type: ${type}\r\nContent-Length: ${Buffer.byteLength(body)}\r\nConnection: close\r\n\r\n${body}`);
const alive=async label=>{assert.equal(child.exitCode,null,`server process died after: ${label}\n${logs.slice(-800)}`);const r=await fetch(base+'/api/health').catch(()=>null);assert.ok(r?.ok,`server does not answer after: ${label}\n${logs.slice(-800)}`);};
try{
 for(let n=0;n<100;n++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await wait(80);}
 await alive('start');
 const secret=fs.readFileSync(path.join(root,'server.mjs'),'utf8').slice(0,60);
 // 1. Paths that try to leave public/.
 const escapes=['/../server.mjs','/..%2fserver.mjs','/%2e%2e/server.mjs','/%2e%2e%2fserver.mjs','/..%5cserver.mjs','/..%5c..%5cserver.mjs','/....//server.mjs','/.%2e/.%2e/server.mjs','/%252e%252e/server.mjs',
  '/assets/../../server.mjs','/assets/..%2f..%2fpackage.json','//server.mjs','/C:/Windows/win.ini','/%43%3a/Windows/win.ini','/..%2f..%2f..%2f..%2fWindows/win.ini','/updates/..%2f..%2fserver.mjs','/updates/../server.mjs','/api/../../server.mjs'];
 for(const p of escapes){const r=await get(p);assert.ok(!r.text.includes(secret)&&!/\[fonts\]|for 16-bit app support/i.test(r.text),`a file outside public/ was served for ${p}`);assert.ok(r.status===0||r.status>=300||/<!doctype html/i.test(r.text),`${p} → ${r.status}`);}
 await alive('path escapes');
 // 2. Broken encodings and control characters in the path.
 for(const p of ['/%','/%E0%A4%A','/%00','/index.html%00.png','/a%00b','/%ff%fe','/'+'%2e'.repeat(3000),'/'+'a'.repeat(9000),'/\u0000','/api/channels/%00/messages','/api/dm/%E0/messages','/avatars/%00','/avatars/..%2f..%2frooms.json','/sounds/%00']){
  const r=await get(p);assert.ok(!r.text.includes(secret),`leak for ${JSON.stringify(p.slice(0,30))}`);await alive('GET '+JSON.stringify(p.slice(0,40)));}
 // 3. Broken bodies.
 for(const [p,body] of [['/api/join','{'],['/api/channels/create','{'],['/api/channels/general/send','{"memberKey":'],['/api/account/login','{'],['/api/friends/request','nope'],['/api/dm/a-0000000000000000/send','{'],['/api/channels/ticket','['],['/api/join','null'],['/api/join','[]'],['/api/join','"text"'],['/api/join','{"roomId":{"$gt":""},"name":["a"]}'],['/api/join',JSON.stringify({roomId:'x'.repeat(5000),name:'y'.repeat(5000)})],
  ['/api/join','{"__proto__":{"admin":true},"constructor":{"prototype":{"admin":true}},"roomId":"sec","name":"n"}'],['/api/chat/send','{"peerId":null,"token":null,"text":123}'],['/api/signal','{"peerId":"x","token":"y","to":{},"signal":[]}'],
  ['/api/channels/create','{"memberKey":123,"name":{}}'],['/api/account/register','{"memberKey":"'+'a'.repeat(64)+'","name":null,"password":{}}'],['/api/account/login','{"memberKey":[],"name":"x","password":"y"}'],
  ['/api/sounds/custom','{"peerId":"x","token":"y","dataUrl":"data:audio/wav;base64,'+'A'.repeat(200)+'"}'],['/api/profile','{"peerId":1,"token":2,"profile":"x"}'],['/api/invite/create','{"peerId":{},"token":{}}'],['/api/room/delete','{"confirmRoomId":["a"]}']]){
  const r=await post(p,body);assert.ok(r.status>=200&&r.status<500||r.status===0,`${p} with a broken body → ${r.status} (a 5xx means an unhandled error)`);await alive(`POST ${p} ${body.slice(0,40)}`);}
 assert.equal(({}).admin,undefined);
 // 4. A body bigger than allowed is cut off, not buffered.
 //    (/api/join may carry an avatar, so its limit is 29 MB; ordinary calls are limited to 256 KB.)
 for(const [p,size] of [['/api/chat/send',1_000_000],['/api/signal',1_000_000],['/api/channels/create',1_000_000],['/api/join',31_000_000]]){
  const big=await post(p,'{"peerId":"x","token":"y","name":"'+'a'.repeat(size)+'"}');assert.ok(big.status===0||big.status>=400,`oversized body for ${p} refused: ${big.status}`);await alive('oversized body '+p);}
 // 5. A body that never arrives and a half-sent header do not hold the server.
 const slow=raw(`POST /api/join HTTP/1.1\r\nHost: x\r\nContent-Type: application/json\r\nContent-Length: 50\r\n\r\n{"na`,{timeout:1500});const half=raw('GET /api/health HTTP/1.1\r\nHost: x\r\nX-Half',{timeout:1500});
 await alive('while slow requests are open');await slow;await half;
 // 6. Wrong methods and unknown API paths get a refusal, not the page.
 for(const [m,p] of [['DELETE','/api/rooms'],['PUT','/api/join'],['PATCH','/index.html'],['TRACE','/'],['POST','/index.html'],['GET','/api/nope'],['OPTIONS','/api/join']]){
  const r=await raw(`${m} ${p} HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n`);assert.ok(r.status>=400&&r.status<500,`${m} ${p} → ${r.status}`);}
 await alive('wrong methods');
 // 7. Data files are never reachable by URL.
 fs.writeFileSync(path.join(data,'accounts.json'),fs.existsSync(path.join(data,'accounts.json'))?fs.readFileSync(path.join(data,'accounts.json')):'{"accounts":[]}');
 for(const p of ['/data/accounts.json','/accounts.json','/rooms.json','/data/rooms.json','/invites.json','/channels/channels.json','/.env','/package.json','/server.mjs','/linux/backup.sh','/updates/','/updates/latest.json.bak']){
  const r=await get(p);assert.ok(r.status===404||r.status===403,`${p} → ${r.status}`);}
 // 8. Security headers on the page.
 const page=await fetch(base+'/');const csp=page.headers.get('content-security-policy')||'';
 assert.match(csp,/default-src 'self'/);assert.match(csp,/frame-ancestors 'none'/);assert.match(csp,/object-src 'none'/);assert.ok(!/script-src[^;]*'unsafe-inline'/.test(csp),'no inline scripts allowed');
 assert.equal(page.headers.get('x-content-type-options'),'nosniff');assert.equal(page.headers.get('x-frame-options'),'DENY');
 // 9. Login attempts stay limited (a password cannot be guessed by brute force).
 let limited=false;for(let i=0;i<14&&!limited;i++)limited=(await post('/api/account/login',JSON.stringify({memberKey:(i.toString(16).padStart(2,'0')).repeat(32),name:'Жертва',password:'guess'+i}))).status===429;
 assert.ok(limited,'login attempts are limited');
 await alive('everything');
 console.log('PASS: server refuses path escapes, broken encodings, broken and oversized bodies, slow requests and wrong methods without failing; data files are not reachable; security headers present; login attempts limited');
}finally{if(child.exitCode===null&&child.signalCode===null){const ended=once(child,'exit');child.kill();await ended;}fs.rmSync(data,{recursive:true,force:true});}

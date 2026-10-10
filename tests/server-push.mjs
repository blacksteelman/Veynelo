// 15.0: Web Push from the server — the message is really encrypted for the device (decrypted here the way a browser
// does it), signed with the server's key, sent only to allowed push services; a dead subscription is dropped. Plain node.
import {spawn} from 'node:child_process';import crypto from 'node:crypto';import http from 'node:http';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const data=fs.mkdtempSync(path.join(os.tmpdir(),'voxora-push-'));
const port=20300+Math.floor(Math.random()*300),base=`http://127.0.0.1:${port}`,pushPort=port+400;
const wait=ms=>new Promise(r=>setTimeout(r,ms));let srv;
// a stand-in for a browser's push service: remembers what it was sent; answers 410 for /gone
const got=[];const service=http.createServer((req,res)=>{const chunks=[];req.on('data',c=>chunks.push(c));req.on('end',()=>{got.push({url:req.url,headers:req.headers,body:Buffer.concat(chunks)});res.writeHead(req.url==='/gone'?410:201);res.end();});});
await new Promise(r=>service.listen(pushPort,'127.0.0.1',r));
async function start(){srv=spawn(process.execPath,[path.join(root,'server.mjs')],{env:{...process.env,PORT:String(port),STUN_PORT:'3492',DATA_DIR:data,PUSH_EXTRA_HOSTS:`127.0.0.1:${pushPort}`},stdio:'ignore'});
 for(let i=0;i<80;i++){try{if((await fetch(base+'/api/ready')).ok)return;}catch{}await wait(100);}throw Error('server did not start');}
async function stop(){srv.kill('SIGTERM');await new Promise(r=>srv.once('exit',r));}
const key=()=>crypto.randomBytes(32).toString('hex'),b64u=b=>Buffer.from(b).toString('base64url');
const post=async(p,body)=>{const r=await fetch(base+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:r.status,body:await r.json().catch(()=>({}))};};
// the device: its key pair and secret, as a browser makes them
const device=()=>{const ecdh=crypto.createECDH('prime256v1');ecdh.generateKeys();const auth=crypto.randomBytes(16);return {ecdh,auth,keys:{p256dh:b64u(ecdh.getPublicKey()),auth:b64u(auth)}};};
function decrypt(dev,body){
  const salt=body.subarray(0,16),rs=body.readUInt32BE(16),idlen=body[20],as=body.subarray(21,21+idlen),cipher=body.subarray(21+idlen);assert.equal(rs,4096);assert.equal(idlen,65);
  const hk=(s,ikm,info,len)=>Buffer.from(crypto.hkdfSync('sha256',ikm,s,info,len)),ua=dev.ecdh.getPublicKey(),shared=dev.ecdh.computeSecret(as);
  const ikm=hk(dev.auth,shared,Buffer.concat([Buffer.from('WebPush: info\0'),ua,as]),32),cek=hk(salt,ikm,Buffer.from('Content-Encoding: aes128gcm\0'),16),nonce=hk(salt,ikm,Buffer.from('Content-Encoding: nonce\0'),12);
  const d=crypto.createDecipheriv('aes-128-gcm',cek,nonce);d.setAuthTag(cipher.subarray(cipher.length-16));const plain=Buffer.concat([d.update(cipher.subarray(0,cipher.length-16)),d.final()]);
  assert.equal(plain[plain.length-1],2,'padding delimiter of the last record');return JSON.parse(plain.subarray(0,plain.length-1).toString('utf8'));
}
try{
 await start();
 const A=key(),B=key();
 const serverKey=(await post('/api/push/key',{memberKey:A,name:'Аня'})).body.key;assert.equal(Buffer.from(serverKey,'base64url').length,65,'uncompressed P-256 point');
 // only real push services (or the ones the owner allowed) are accepted
 const devA=device();
 assert.equal((await post('/api/push/subscribe',{memberKey:A,name:'Аня',subscription:{endpoint:'https://evil.example/hook',keys:devA.keys}})).status,400,'a foreign host is refused');
 assert.equal((await post('/api/push/subscribe',{memberKey:A,name:'Аня',subscription:{endpoint:`http://127.0.0.1:${pushPort}/a`,keys:{p256dh:'AAAA',auth:devA.keys.auth}}})).status,400,'broken keys are refused');
 assert.equal((await post('/api/push/subscribe',{memberKey:A,name:'Аня',subscription:{endpoint:`http://127.0.0.1:${pushPort}/a`,keys:devA.keys}})).status,200);
 assert.equal(fs.readFileSync(path.join(data,'push.json'),'utf8').includes(A),false,'the device key itself is not stored, only its public id');
 // a test notification: arrives, is signed by the server, and only the device can read it
 let r=await post('/api/push/test',{memberKey:A,name:'Аня'});assert.equal(r.body.sent,1);await wait(600);
 assert.equal(got.length,1);const m=got[0];assert.equal(m.url,'/a');assert.equal(m.headers['content-encoding'],'aes128gcm');assert.ok(Number(m.headers.ttl)>0);
 const auth=/^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(m.headers.authorization);assert.ok(auth,'VAPID header: '+m.headers.authorization);assert.equal(auth[4],serverKey);
 const claims=JSON.parse(Buffer.from(auth[2],'base64url'));assert.equal(claims.aud,`http://127.0.0.1:${pushPort}`);assert.ok(claims.exp>Date.now()/1000&&claims.exp<Date.now()/1000+24*3600+5);assert.ok(claims.sub);
 const pub=Buffer.from(serverKey,'base64url'),pubKey=crypto.createPublicKey({key:{kty:'EC',crv:'P-256',x:b64u(pub.subarray(1,33)),y:b64u(pub.subarray(33,65))},format:'jwk'});
 assert.ok(crypto.verify('sha256',Buffer.from(auth[1]+'.'+auth[2]),{key:pubKey,dsaEncoding:'ieee-p1363'},Buffer.from(auth[3],'base64url')),'the signature is the server\'s');
 const note=decrypt(devA,m.body);assert.equal(note.title,'VEYNELO');assert.match(note.body,/работают/);assert.equal(m.body.includes(Buffer.from('работают')),false,'the text does not travel in the clear');
 assert.throws(()=>decrypt(device(),m.body),'another device cannot read it');
 // a private message reaches the friend's phone when their page is closed
 for(const [k,n] of [[A,'Аня'],[B,'Боря']])assert.equal((await post('/api/account/register',{memberKey:k,name:n,password:'secret-1'})).status,200);
 const idB=(await post('/api/account/me',{memberKey:B,name:'Боря'})).body.account.id,idA=(await post('/api/account/me',{memberKey:A,name:'Аня'})).body.account.id;
 await post('/api/friends/request',{memberKey:B,name:'Аня'});await post('/api/friends/request',{memberKey:A,name:'Боря'});   // a mutual request makes friends
 const friends=(await post('/api/account/me',{memberKey:A,name:'Аня'})).body.friends||[];
 assert.ok(friends.some(f=>f.id===idB),'friends');{got.length=0;const s=await post(`/api/dm/${idA}/send`,{memberKey:B,name:'Боря',text:'Ты где? Заходи в рейд'});assert.equal(s.status,200,JSON.stringify(s.body));await wait(600);
  assert.equal(got.length,1,'one push for the private message');const dm=decrypt(devA,got[0].body);assert.equal(dm.title,'Боря');assert.match(dm.body,/Заходи в рейд/);assert.equal(dm.url,'/','an ordinary message leads home');var dmChecked=true;
  // 15.0: a call is its own notification — who calls, and the room to open
  await wait(3200);got.length=0;const c=await post(`/api/dm/${idA}/send`,{memberKey:B,name:'Боря',text:'📞 Звонок: /room/call-0a1b2c3d4e'});assert.equal(c.status,200,JSON.stringify(c.body));await wait(600);
  assert.equal(got.length,1,'one push for the call');const call=decrypt(devA,got[0].body);assert.equal(call.title,'Боря зовёт тебя в звонок');assert.equal(call.url,'/room/call-0a1b2c3d4e','pressing it leads into that room');assert.equal(call.tag,'call-call-0a1b2c3d4e');
  await wait(3200);got.length=0;await post(`/api/dm/${idA}/send`,{memberKey:B,name:'Боря',text:'📞 Звонок: /room/x" onload="1'});await wait(600);
  if(got.length){const odd=decrypt(devA,got[0].body);assert.equal(odd.url,'/','a made-up address never becomes a link');assert.equal(odd.title,'Боря');}}
 // a subscription the push service calls gone is dropped
 const devG=device();assert.equal((await post('/api/push/subscribe',{memberKey:B,name:'Боря',subscription:{endpoint:`http://127.0.0.1:${pushPort}/gone`,keys:devG.keys}})).status,200);
 await post('/api/push/test',{memberKey:B,name:'Боря'});await wait(600);
 assert.equal(JSON.parse(fs.readFileSync(path.join(data,'push.json'),'utf8')).subs.some(s=>s.endpoint.endsWith('/gone')),false,'dropped after 410');
 // unsubscribe
 assert.equal((await post('/api/push/unsubscribe',{memberKey:A,name:'Аня'})).status,200);assert.equal((await post('/api/push/test',{memberKey:A,name:'Аня'})).body.sent,0);
 console.log(`PASS: web push — encrypted for the device (decrypted as a browser would), VAPID-signed, only allowed services, dead subscription dropped, unsubscribe, private message reaches a friend whose page is closed`);
}finally{try{await stop();}catch{}service.close();fs.rmSync(data,{recursive:true,force:true});}

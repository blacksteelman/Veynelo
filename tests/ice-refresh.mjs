import assert from 'node:assert/strict';import {spawn} from 'node:child_process';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import crypto from 'node:crypto';
import {iceTtlMs,iceRefreshDelay,iceCredentialsStale,candidateType,relayTransport} from '../public/ice-config.js';
// Pure lifetime rules.
assert.equal(iceTtlMs(600),600_000);assert.equal(iceTtlMs(undefined),3600_000);assert.equal(iceTtlMs(5),60_000);
assert.equal(iceRefreshDelay(3600_000,1000,1000),1_980_000);assert.equal(iceRefreshDelay(60_000,0,50_000),30_000);
assert(!iceCredentialsStale(3600_000,0+1,1000));assert(iceCredentialsStale(3600_000,1,2_880_002));assert(iceCredentialsStale(3600_000,0,5));
assert.equal(candidateType({candidate:'candidate:1 1 udp 1 1.2.3.4 5 typ relay raddr 0.0.0.0 rport 0'}),'relay');assert.equal(candidateType({type:'srflx'}),'srflx');
assert.equal(relayTransport({relayProtocol:'tls',protocol:'tcp'}),'tls');assert.equal(relayTransport({protocol:'udp'}),'udp');
// Server: renewed, correctly signed credentials; no session => short probe TTL; bad token => no session TTL.
const secret='test-secret-'+crypto.randomBytes(4).toString('hex'),port=18000+Math.floor(Math.random()*2000),dir=fs.mkdtempSync(path.join(os.tmpdir(),'voxora-ice-'));
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port),DATA_DIR:dir,BUILTIN_STUN:'0',TURN_URLS:'turn:turn.example.test:3478?transport=udp,turns:turn.example.test:5349',TURN_SECRET:secret,TURN_TTL_SECONDS:'900'},stdio:['ignore','pipe','pipe']});
const base=`http://127.0.0.1:${port}`,post=(p,b)=>fetch(base+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}).then(async r=>({status:r.status,body:await r.json()}));
try{
  for(let i=0;i<50;i++){try{if((await fetch(base+'/api/ready')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  const turnOf=body=>body.iceServers.find(s=>[].concat(s.urls).some(u=>/^turns?:/.test(u)));
  const verify=(entry,ttl,who)=>{const [expires,user]=entry.username.split(':');assert.equal(user.startsWith(who),true);const left=Number(expires)-Date.now()/1000;assert(left>ttl-5&&left<=ttl+1,`ttl ${left}`);assert.equal(entry.credential,crypto.createHmac('sha1',secret).update(entry.username).digest('base64'));};
  const joined=(await post('/api/join',{roomId:'ice-room',name:'Ice'})).body;assert.equal(joined.iceTtlSeconds,900);verify(turnOf(joined),900,joined.peer.id);
  const renewed=await post('/api/ice',{peerId:joined.peer.id,token:joined.token});assert.equal(renewed.status,200);assert.equal(renewed.body.iceTtlSeconds,900);assert.equal(renewed.body.turnConfigured,true);verify(turnOf(renewed.body),900,joined.peer.id);
  const probe=await post('/api/ice',{});assert.equal(probe.status,200);assert.equal(probe.body.iceTtlSeconds,300);verify(turnOf(probe.body),300,'probe-');
  const forged=await post('/api/ice',{peerId:joined.peer.id,token:'wrong'});assert.equal(forged.body.iceTtlSeconds,300);assert(!turnOf(forged.body).username.includes(joined.peer.id));
  const resumed=(await post('/api/resume',{peerId:joined.peer.id,token:joined.token})).body;assert.equal(resumed.iceTtlSeconds,900);
  console.log('PASS: TURN lifetime rules; join/resume expose TTL; /api/ice renews signed peer credentials; probe credentials are short-lived and never bound to a forged session');
}finally{server.kill();}

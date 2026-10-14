import assert from 'node:assert/strict';
import {normalizeRemoteOrigin,verifyVoxoraServer} from '../desktop/server-connection.mjs';
assert.equal(normalizeRemoteOrigin(' my-voxora.duckdns.org/room/test '),'https://my-voxora.duckdns.org');
assert.equal(normalizeRemoteOrigin('http://localhost:8787'),'http://localhost:8787');
assert.throws(()=>normalizeRemoteOrigin('http://example.com'),/HTTPS/);
assert.throws(()=>normalizeRemoteOrigin('https://user:secret@example.com'),/пароль/);
assert.throws(()=>normalizeRemoteOrigin('not a domain'),/Проверь адрес/);
const reply = (data,status=200)=>async()=>new Response(JSON.stringify(data),{status});
assert.deepEqual(await verifyVoxoraServer('https://example.com',1000,reply({ready:true,version:'15.1.2'})),{version:'15.1.2', preferredOrigin:''});
assert.deepEqual(await verifyVoxoraServer('https://example.com',1000,reply({ready:true,version:'7.3.2'})),{version:'7.3.2', preferredOrigin:''});
await assert.rejects(verifyVoxoraServer('https://example.com',1000,reply({},502)),/HTTP 502/);
await assert.rejects(verifyVoxoraServer('https://example.com',1000,reply({ready:false})),/не готов/);
await assert.rejects(verifyVoxoraServer('https://example.com',1000,reply({ready:true,version:'6.160.0'})),/несовместима/);
await assert.rejects(verifyVoxoraServer('https://example.com',1000,async()=>new Response('<html>other site</html>')),/другой сайт/);
for (const [code,pattern] of [['ENOTFOUND',/найти домен/],['ECONNREFUSED',/отклонил/],['CERT_HAS_EXPIRED',/сертификат/]]) {
  await assert.rejects(verifyVoxoraServer('https://example.com',1000,async()=>{throw new TypeError('fetch failed',{cause:{code}});}),pattern);
}
await assert.rejects(verifyVoxoraServer('https://example.com',10,async(_url,{signal})=>new Promise((_resolve,reject)=>signal.addEventListener('abort',()=>reject(new DOMException('Aborted','AbortError'))))),/не ответил вовремя/);
console.log('PASS: server address, readiness, version, HTTP, DNS, TLS, refusal and timeout');

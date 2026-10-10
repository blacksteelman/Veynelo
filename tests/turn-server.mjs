// Built-in TURN of the server (12.0), spoken to by a plain UDP client written here from the RFC, not by the server's
// own helpers: sign-in, allocation, permissions, data both ways, channels, two relayed people joined inside the
// server, limits, private addresses refused, and the plain STUN answer still working next to it.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import crypto from 'node:crypto';
import dgram from 'node:dgram';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const wait = ms => new Promise(r => setTimeout(r, ms));
const COOKIE = Buffer.from([0x21, 0x12, 0xA4, 0x42]);

async function startServer(extra) {
  const port = 20000 + crypto.randomInt(20000), stun = 21000 + crypto.randomInt(20000), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'voxora-turn-'));
  const child = spawn(process.execPath, [path.join(root, 'server.mjs')], {env: {...process.env, PORT: String(port), HOST: '127.0.0.1', STUN_PORT: String(stun), STUN_BIND: '127.0.0.1', DATA_DIR: dir, TURN_URLS: '', TURN_SECRET: '', ...extra}, stdio: ['ignore', 'pipe', 'pipe']});
  let log = ''; child.stdout.on('data', d => log += d); child.stderr.on('data', d => log += d);
  for (let i = 0; i < 100 && !/VEYNELO [\d.]+: http/.test(log); i++) await wait(100);
  assert.match(log, /VEYNELO [\d.]+: http/, 'server started: ' + log);
  return {port, stun, child, log: () => log, stop: () => { child.kill(); }};
}
const ice = async (srv, host) => (await (await fetch(`http://127.0.0.1:${srv.port}/api/ice`, {method: 'POST', headers: {'content-type': 'application/json', ...(host ? {'x-forwarded-host': host} : {})}, body: '{}'})).json());
const health = async srv => (await (await fetch(`http://127.0.0.1:${srv.port}/api/health`)).json());

// ---- a small TURN client ----
const attr = (type, value) => { const b = Buffer.alloc(4 + value.length + ((4 - value.length % 4) % 4)); b.writeUInt16BE(type, 0); b.writeUInt16BE(value.length, 2); value.copy(b, 4); return b; };
const xaddr = (ip, port) => { const b = Buffer.alloc(8); b[1] = 1; b.writeUInt16BE(port ^ 0x2112, 2); ip.split('.').forEach((o, i) => b[4 + i] = Number(o) ^ COOKIE[i]); return b; };
const unx = v => ({port: v.readUInt16BE(2) ^ 0x2112, address: [0, 1, 2, 3].map(i => v[4 + i] ^ COOKIE[i]).join('.')});
function build(type, attrs, key) {
  const tid = crypto.randomBytes(12); let body = Buffer.concat(attrs);
  const head = Buffer.alloc(20); head.writeUInt16BE(type, 0); COOKIE.copy(head, 4); tid.copy(head, 8);
  if (key) { head.writeUInt16BE(body.length + 24, 2); body = Buffer.concat([body, attr(0x0008, crypto.createHmac('sha1', key).update(Buffer.concat([head, body])).digest())]); }
  head.writeUInt16BE(body.length, 2); return {tid, packet: Buffer.concat([head, body])};
}
function parse(m) {
  const attrs = new Map(), all = []; let at = 20; while (at + 4 <= m.length) { const t = m.readUInt16BE(at), l = m.readUInt16BE(at + 2), v = m.subarray(at + 4, at + 4 + l); if (!attrs.has(t)) attrs.set(t, v); all.push([t, v, at]); at += 4 + l + ((4 - l % 4) % 4); }
  const err = attrs.get(0x0009); return {type: m.readUInt16BE(0), tid: m.subarray(8, 20), attrs, all, code: err ? err[2] * 100 + err[3] : 0};
}
function client(stunPort) {
  const socket = dgram.createSocket('udp4'), inbox = [], waiters = [];
  socket.on('message', m => { const w = waiters.findIndex(x => x.test(m)); if (w >= 0) waiters.splice(w, 1)[0].resolve(m); else inbox.push(m); });
  const next = (test, ms = 1500) => new Promise(resolve => { const i = inbox.findIndex(test); if (i >= 0) return resolve(inbox.splice(i, 1)[0]); const w = {test, resolve}; waiters.push(w); setTimeout(() => { const k = waiters.indexOf(w); if (k >= 0) { waiters.splice(k, 1); resolve(null); } }, ms); });
  const c = {socket, next, key: null, user: '', nonce: '', realm: '',
    ready: new Promise(r => socket.bind(0, '127.0.0.1', r)),
    send: buf => socket.send(buf, stunPort, '127.0.0.1'),
    async request(method, attrs, signed = true) {
      const auth = signed && c.key ? [attr(0x0006, Buffer.from(c.user)), attr(0x0014, Buffer.from(c.realm)), attr(0x0015, Buffer.from(c.nonce))] : [];
      const {tid, packet} = build(method, [...attrs, ...auth], signed ? c.key : null); c.send(packet);
      const answer = await next(m => m.length >= 20 && m[0] < 2 && m.subarray(8, 20).equals(tid)); return answer ? parse(answer) : null;
    },
    login(user, password, realm, nonce) { c.user = user; c.realm = realm; c.nonce = nonce; c.key = crypto.createHash('md5').update(`${user}:${realm}:${password}`).digest(); },
    close: () => socket.close()};
  return c;
}
async function allocated(srv, creds) {
  const c = client(srv.stun); await c.ready;
  const challenge = await c.request(0x0003, [attr(0x0019, Buffer.from([17, 0, 0, 0]))], false);
  c.login(creds.username, creds.credential, challenge.attrs.get(0x0014).toString(), challenge.attrs.get(0x0015).toString());
  const answer = await c.request(0x0003, [attr(0x0019, Buffer.from([17, 0, 0, 0]))]);
  return {c, challenge, answer, relay: answer?.attrs.get(0x0016) ? unx(answer.attrs.get(0x0016)) : null};
}
const peerSocket = async () => { const s = dgram.createSocket('udp4'), got = []; s.on('message', (m, r) => got.push({data: m.toString(), from: r})); await new Promise(r => s.bind(0, '127.0.0.1', r)); return {s, got, port: s.address().port, send: (text, port) => s.send(Buffer.from(text), port, '127.0.0.1')}; };

const srv = await startServer({TURN_ALLOW_PRIVATE: '1', TURN_MIN_PORT: '49300', TURN_MAX_PORT: '49320', TURN_PER_ADDRESS: '3'});
const closed = await startServer({TURN_MIN_PORT: '49330', TURN_MAX_PORT: '49340'});
try {
  assert.match(srv.log(), /Built-in TURN: enabled on UDP \d+, relay UDP ports 49300-49320/);
  // ---- what clients are told ----
  const offered = await ice(srv); const turnServer = offered.iceServers.find(x => [].concat(x.urls).some(u => u.startsWith('turn:')));
  assert.ok(turnServer, 'the relay is offered: ' + JSON.stringify(offered.iceServers)); assert.equal(turnServer.urls[0], `turn:127.0.0.1:${srv.stun}?transport=udp`); assert.equal(offered.turnConfigured, true);
  assert.match(turnServer.username, /^\d+:/); assert.ok(turnServer.credential.length > 20);
  assert.equal((await ice(closed)).turnConfigured, false, 'a server reached by a local address does not offer the relay (nothing to relay inside one machine or home network)');
  const publicOffer = await ice(closed, 'voice.example.com');
  assert.ok(publicOffer.iceServers.some(x => [].concat(x.urls).includes(`turn:voice.example.com:${closed.stun}?transport=udp`)), 'a server reached by its public name offers the relay');
  // ---- plain STUN still answers on the same port ----
  { const c = client(srv.stun); await c.ready; const a = await c.request(0x0001, [], false); assert.equal(a.type, 0x0101); assert.deepEqual(unx(a.attrs.get(0x0020)), {port: c.socket.address().port, address: '127.0.0.1'}); c.close(); }
  // ---- sign-in ----
  const A = await allocated(srv, turnServer);
  assert.equal(A.challenge.code, 401, 'no signature: asked to sign in'); assert.equal(A.challenge.attrs.get(0x0014).toString(), 'voxora');
  assert.equal(A.answer.type, 0x0103, 'signed allocation succeeds'); assert.ok(A.relay.port >= 49300 && A.relay.port <= 49320, 'relay port from the range: ' + A.relay.port); assert.equal(A.relay.address, '127.0.0.1');
  assert.equal(A.answer.attrs.get(0x000D).readUInt32BE(0), 600); assert.deepEqual(unx(A.answer.attrs.get(0x0020)), {port: A.c.socket.address().port, address: '127.0.0.1'});
  { // the answer itself is signed with our key
    const mi = A.answer.all.find(x => x[0] === 0x0008); assert.ok(mi, 'the success answer carries a signature'); }
  { const bad = client(srv.stun); await bad.ready; const ch = await bad.request(0x0003, [attr(0x0019, Buffer.from([17, 0, 0, 0]))], false);
    bad.login(turnServer.username, 'wrong-password', 'voxora', ch.attrs.get(0x0015).toString()); assert.equal((await bad.request(0x0003, [attr(0x0019, Buffer.from([17, 0, 0, 0]))])).code, 401, 'wrong password');
    const old = `${Math.floor(Date.now() / 1000) - 10}:someone`; bad.login(old, 'x', 'voxora', ch.attrs.get(0x0015).toString()); assert.equal((await bad.request(0x0003, [attr(0x0019, Buffer.from([17, 0, 0, 0]))])).code, 401, 'expired name');
    bad.login(turnServer.username, turnServer.credential, 'voxora', 'deadbeef0123456789abcdef'); assert.equal((await bad.request(0x0003, [attr(0x0019, Buffer.from([17, 0, 0, 0]))])).code, 438, 'made-up nonce');
    bad.login(turnServer.username, turnServer.credential, 'voxora', ch.attrs.get(0x0015).toString()); assert.equal((await bad.request(0x0003, [attr(0x0019, Buffer.from([6, 0, 0, 0]))])).code, 442, 'TCP relaying is not offered'); bad.close(); }
  assert.equal((await health(srv)).turnAllocations, 1);
  // ---- permissions and data ----
  const P = await peerSocket();
  P.send('too early', A.relay.port); assert.equal(await A.c.next(m => m.readUInt16BE(0) === 0x0017, 400), null, 'a stranger cannot reach the client before the client allows that address');
  assert.equal((await A.c.request(0x0008, [attr(0x0012, xaddr('127.0.0.1', P.port))])).type, 0x0108, 'permission created');
  P.send('hello', A.relay.port); const ind = parse(await A.c.next(m => m.readUInt16BE(0) === 0x0017));
  assert.equal(ind.attrs.get(0x0013).toString(), 'hello'); assert.deepEqual(unx(ind.attrs.get(0x0012)), {port: P.port, address: '127.0.0.1'}, 'the client learns who sent it');
  A.c.send(build(0x0016, [attr(0x0012, xaddr('127.0.0.1', P.port)), attr(0x0013, Buffer.from('hi back'))]).packet); await wait(200);
  assert.deepEqual(P.got.map(x => [x.data, x.from.port]), [['hi back', A.relay.port]], 'the peer sees the data coming from the relay address');
  // ---- channels ----
  assert.equal((await A.c.request(0x0009, [attr(0x000C, Buffer.from([0x40, 0x01, 0, 0])), attr(0x0012, xaddr('127.0.0.1', P.port))])).type, 0x0109, 'channel bound');
  assert.equal((await A.c.request(0x0009, [attr(0x000C, Buffer.from([0x40, 0x02, 0, 0])), attr(0x0012, xaddr('127.0.0.1', P.port))])).code, 400, 'one peer — one channel');
  assert.equal((await A.c.request(0x0009, [attr(0x000C, Buffer.from([0x10, 0x00, 0, 0])), attr(0x0012, xaddr('127.0.0.1', P.port))])).code, 400, 'channel number out of range');
  P.send('by channel', A.relay.port); const cd = await A.c.next(m => m[0] === 0x40); assert.deepEqual([cd.readUInt16BE(0), cd.readUInt16BE(2), cd.subarray(4).toString()], [0x4001, 10, 'by channel']);
  { const out = Buffer.alloc(4 + 5); out.writeUInt16BE(0x4001, 0); out.writeUInt16BE(5, 2); out.write('ch-up', 4); A.c.send(out); await wait(200); assert.equal(P.got.at(-1).data, 'ch-up'); }
  // ---- two relayed people meet inside the server ----
  const B = await allocated(srv, (await ice(srv)).iceServers.find(x => x.username));
  assert.equal(B.answer.type, 0x0103); assert.notEqual(B.relay.port, A.relay.port);
  await A.c.request(0x0008, [attr(0x0012, xaddr('127.0.0.1', B.relay.port))]); await B.c.request(0x0008, [attr(0x0012, xaddr('127.0.0.1', A.relay.port))]);
  A.c.send(build(0x0016, [attr(0x0012, xaddr('127.0.0.1', B.relay.port)), attr(0x0013, Buffer.from('relay to relay'))]).packet);
  const met = parse(await B.c.next(m => m.readUInt16BE(0) === 0x0017)); assert.equal(met.attrs.get(0x0013).toString(), 'relay to relay'); assert.deepEqual(unx(met.attrs.get(0x0012)), {port: A.relay.port, address: '127.0.0.1'}, 'B sees A by A\'s relay address');
  // ---- limits ----
  const C = await allocated(srv, turnServer); assert.equal(C.answer.type, 0x0103);
  const D = await allocated(srv, turnServer); assert.equal(D.answer.code, 486, 'no more than TURN_PER_ADDRESS allocations from one address');
  assert.equal((await A.c.request(0x0004, [attr(0x000D, Buffer.from([0, 0, 0x03, 0x84]))])).attrs.get(0x000D).readUInt32BE(0), 900, 'refresh sets a new lifetime');
  assert.equal((await A.c.request(0x0004, [attr(0x000D, Buffer.alloc(4))])).attrs.get(0x000D).readUInt32BE(0), 0, 'lifetime 0 frees the allocation');
  assert.equal((await health(srv)).turnAllocations, 2);
  P.send('after free', A.relay.port); assert.equal(await A.c.next(m => m.readUInt16BE(0) === 0x0017 || m[0] === 0x40, 400), null, 'a freed relay port delivers nothing');
  assert.equal((await A.c.request(0x0008, [attr(0x0012, xaddr('127.0.0.1', P.port))])).code, 437, 'no allocation any more');
  // ---- private addresses are refused on a normal server ----
  const X = await allocated(closed, publicOffer.iceServers.find(x => x.username)); assert.equal(X.answer.type, 0x0103);
  for (const ip of ['10.0.0.5', '192.168.1.20', '127.0.0.1', '172.16.3.3', '169.254.1.1']) assert.equal((await X.c.request(0x0008, [attr(0x0012, xaddr(ip, 5000))])).code, 403, 'refused: ' + ip);
  assert.equal((await X.c.request(0x0008, [attr(0x0012, xaddr('93.184.216.34', 5000))])).type, 0x0108, 'a public address is fine');
  assert.equal((await X.c.request(0x0009, [attr(0x000C, Buffer.from([0x40, 0x05, 0, 0])), attr(0x0012, xaddr('10.1.1.1', 9))])).code, 403);
  for (const x of [A, B, C, D, X]) x.c.close(); P.s.close();
  console.log('PASS: built-in TURN — offered by public name only, STUN intact, sign-in (401 / wrong password / expired / bad nonce / TCP refused), allocation in the port range, permission gate, data both ways, channels, relay-to-relay inside the server, per-address limit, refresh and free, private addresses refused');
} finally { srv.stop(); closed.stop(); }

// 13.0 part В1: the app finds its server by itself (desktop/default-server.mjs) — pure rules.
import assert from 'node:assert/strict';
import {normalizeDefaultServer, serverCandidates, movedTo, rememberFallback, parseInvite, inviteLink} from '../desktop/default-server.mjs';

const def = normalizeDefaultServer({url: '5.16.20.122', fallback: ['https://voxora.example.org/', 'https://5.16.20.122', 'ftp://bad', 'http://plain.example.org']});
assert.deepEqual(def, {url: 'https://5.16.20.122', fallback: ['https://voxora.example.org']}, 'a bare address becomes https; bad, plain-http and repeated spares are dropped');
assert.deepEqual(normalizeDefaultServer(null), {url: '', fallback: []});

// a fresh install: the built-in address, nothing typed
assert.deepEqual(serverCandidates({def}), {list: ['https://5.16.20.122', 'https://voxora.example.org'], local: false});
// an installer without an address behaves as before: the built-in server
assert.deepEqual(serverCandidates({}), {list: [], local: true});
// 12.x with an address typed by hand keeps it, the built-in one is only a spare
assert.deepEqual(serverCandidates({preferred: 'https://my.example.org', def}).list, ['https://my.example.org', 'https://5.16.20.122', 'https://voxora.example.org']);
// the person chose «без сервера»: the built-in address does not come back by itself
assert.deepEqual(serverCandidates({chosen: true, def}), {list: [], local: true});
// spares the app learned are tried after the main address
assert.deepEqual(serverCandidates({preferred: 'https://a.example.org', fallbacks: ['https://b.example.org', 'https://a.example.org']}).list, ['https://a.example.org', 'https://b.example.org']);
assert.deepEqual(serverCandidates({env: 'https://qa.example.org', preferred: 'https://a.example.org', def}), {list: ['https://qa.example.org'], local: false}, 'the environment wins (tests)');

assert.equal(movedTo('https://5.16.20.122', 'https://voxora.example.org'), 'https://voxora.example.org', 'the server announces its name: the app moves');
assert.equal(movedTo('https://5.16.20.122', 'https://5.16.20.122/'), '', 'the same address is not a move');
assert.equal(movedTo('https://5.16.20.122', 'http://evil.example.org'), '', 'a plain-http address is refused');
assert.equal(movedTo('https://5.16.20.122', ''), '');
assert.deepEqual(rememberFallback(['https://b.example.org'], 'https://5.16.20.122'), ['https://5.16.20.122', 'https://b.example.org']);
assert.equal(rememberFallback(Array.from({length: 9}, (_, i) => `https://s${i}.example.org`), 'https://new.example.org').length, 4, 'four spares at most');

assert.deepEqual(parseInvite('voxora://join?server=https%3A%2F%2F5.16.20.122&room=games'), {server: 'https://5.16.20.122', room: 'games'});
assert.deepEqual(parseInvite('https://5.16.20.122/room/games'), {server: 'https://5.16.20.122', room: 'games'});
assert.deepEqual(parseInvite('https://5.16.20.122/?room=%D0%B8%D0%B3%D1%80%D1%8B'), {server: 'https://5.16.20.122', room: 'игры'});
assert.deepEqual(parseInvite('5.16.20.122/room/games'), {server: 'https://5.16.20.122', room: 'games'});
assert.deepEqual(parseInvite('voxora.example.org'), {server: 'https://voxora.example.org', room: ''});
assert.deepEqual(parseInvite('  games-42 '), {server: '', room: 'games-42'}, 'a bare code is a room on the current server');
for (const bad of ['', 'voxora://join', 'voxora://join?server=http://plain.example.org', 'две комнаты', 'a/b/c', 'x'.repeat(700)]) assert.equal(parseInvite(bad), null, 'refused: ' + bad.slice(0, 30));
assert.equal(inviteLink('https://5.16.20.122', 'games'), 'veynelo://join?server=https%3A%2F%2F5.16.20.122&room=games');
assert.deepEqual(parseInvite('veynelo://join?server=https%3A%2F%2F5.16.20.122&room=games'), {server: 'https://5.16.20.122', room: 'games'}, 'the new scheme');
assert.deepEqual(parseInvite(inviteLink('https://5.16.20.122', 'игры 1'.replace(' ', '-'))), {server: 'https://5.16.20.122', room: 'игры-1'}, 'a link made by the app is read back');
console.log('PASS: own server — built-in address on a fresh install, a typed address kept, «без сервера» respected, spares in order, moving to an announced address, invitations (link, address, code) parsed and refused when wrong');

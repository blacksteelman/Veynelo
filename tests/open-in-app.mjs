// 13.0 part В1: the «open in the app» bar of the web page (open-in-app.js) — pure rules.
import assert from 'node:assert/strict';
import {appLinks, shouldOffer} from '../public/open-in-app.js';
import {parseInvite} from '../desktop/default-server.mjs';
const l = appLinks({origin: 'https://5.16.20.122', room: 'игры', latest: {version: '13.0.0', file: 'Voxora-Setup-13.0.0-x64.exe'}});
assert.equal(l.download, 'https://5.16.20.122/updates/Voxora-Setup-13.0.0-x64.exe'); assert.equal(l.version, '13.0.0');
assert.deepEqual(parseInvite(l.open), {server: 'https://5.16.20.122', room: 'игры'}, 'the link the page makes is the one the app understands');
assert.equal(appLinks({origin: 'https://5.16.20.122'}).download, '', 'no installer on the server: no download button');
assert.equal(appLinks({origin: 'https://5.16.20.122', latest: {file: '../evil.exe'}}).download, '', 'only the installer file name is accepted');
assert.equal(appLinks({origin: 'http://plain.example.org'}), null, 'a plain-http server cannot be handed to the app');
assert.ok(appLinks({origin: 'http://127.0.0.1:3000'}), 'this computer is fine');
assert.equal(shouldOffer({platform: 'Win32'}), true);
for (const no of [{platform: 'Win32', desktopApp: true}, {platform: 'Win32', coarse: true}, {platform: 'Win32', dismissed: true}, {platform: 'iPhone'}, {platform: 'Linux x86_64'}]) assert.equal(shouldOffer(no), false, JSON.stringify(no));
console.log('PASS: open in the app — link understood by the app, installer of this server offered when it has one, not shown in the app, on phones, off Windows or after closing');

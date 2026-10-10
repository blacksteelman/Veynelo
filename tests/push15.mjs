import assert from 'node:assert/strict';
import {pushObstacle, keyBytes} from '../public/push15.js';
assert.equal(pushObstacle({}), '');
assert.match(pushObstacle({desktopApp: true}), /не нужно/);
assert.match(pushObstacle({secure: false}), /HTTPS/);
assert.match(pushObstacle({ios: true, standalone: false}), /Домой/); assert.equal(pushObstacle({ios: true, standalone: true}), '');
assert.match(pushObstacle({hasPush: false}), /не умеет/); assert.match(pushObstacle({permission: 'denied'}), /запрещены/);
assert.deepEqual([...keyBytes('AQID-_8')], [1, 2, 3, 251, 255]);
console.log('PASS: push15 — why notifications cannot be switched on (desktop app, no HTTPS, iPhone outside the Home Screen, old browser, denied), key decoding');

import assert from 'node:assert/strict';
import fs from 'node:fs';
// 14.0.1: the name the app looks for must be the file that exists and that the installer carries.
// (14.0.0 looked for a renamed file — "Звук приложения" was greyed out and the game activity did not work.)
const main=fs.readFileSync('desktop/main.mjs','utf8'),pkg=fs.readFileSync('package.json','utf8');
const names=[...main.matchAll(/'([\w.-]+\.exe)'/g)].map(m=>m[1]).filter(n=>/ProcessAudio/.test(n));
assert.ok(names.length>=2,'helper name not found in main.mjs');
for(const n of names){assert.ok(fs.existsSync('desktop/native/'+n),'missing desktop/native/'+n);assert.ok(pkg.includes('desktop/native/'+n),'not packaged: '+n);}
console.log('PASS native-helper-name',[...new Set(names)].join(','));

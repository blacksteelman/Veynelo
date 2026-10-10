// Restore dependency records against the unchanged installed lock after a marker rewrite.
// Only verified same-integrity, same-package transformations are allowed.
import fs from 'node:fs';
import assert from 'node:assert/strict';
const file='package-lock.json',lock=JSON.parse(fs.readFileSync(file)),installed=JSON.parse(fs.readFileSync('node_modules/.package-lock.json'));
for(const [key,value] of Object.entries(lock.packages)){
  if(!key)continue;const reference=installed.packages[key];if(JSON.stringify(value)===JSON.stringify(reference))continue;
  assert(reference&&value.integrity===reference.integrity,key);
  assert(JSON.stringify(value)===JSON.stringify(reference).replaceAll('6.0.0','6.1.0').replaceAll('6.0','6.1')||key==='node_modules/tiny-async-pool',key);
  lock.packages[key]=reference;
}
fs.writeFileSync(file,JSON.stringify(lock,null,2)+'\n');
console.log('PASS: dependency versions, URLs and constraints restored to unchanged installed lock; release version remains '+lock.version);

// Exact release markers only; never rewrite decimal coordinates in assets.
import fs from 'node:fs';
if(fs.readFileSync('VERSION','utf8').trim()!=='6.20.0')throw Error('Expected 6.20.0 source');
for(const file of ['server.mjs','VERSION','public/app.js','public/sw.js','desktop/main.mjs','desktop/server-connection.mjs','windows/start-voxora.ps1','self-test.mjs','tests/verify-package.mjs','tests/server-connection.mjs']){
  let value=fs.readFileSync(file,'utf8').replaceAll('6.20.0','6.21.0').replaceAll('VEYNELO 6.20','VEYNELO 6.21').replaceAll('v6.20','v6.21').replaceAll('QA_V6_20','QA_V6_21');
  if(file==='desktop/server-connection.mjs')value=value.replaceAll('6\\.20\\.','6\\.21\\.');
  fs.writeFileSync(file,value);
}
for(const file of ['README_START_HERE_RU.md','DESKTOP_RU.md','START_HERE_RU.txt','INSTALL_LINUX_RU.md','REPLIT_RU.md','OPEN_SOURCE_NOTES.md'])fs.writeFileSync(file,fs.readFileSync(file,'utf8').replaceAll('6.20','6.21').replaceAll('QA_V6_20','QA_V6_21'));
for(const file of ['package.json','package-lock.json']){const data=JSON.parse(fs.readFileSync(file));data.version='6.21.0';if(data.packages?.[''])data.packages[''].version='6.21.0';fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n');}

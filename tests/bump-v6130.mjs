// Mechanical release markers only. Dependency versions and release history stay intact.
import fs from 'node:fs';

const files=[
  'server.mjs','VERSION','public/app.js','public/sw.js','public/design.css',
  'desktop/main.mjs','windows/start-voxora.ps1','self-test.mjs',
  'README_START_HERE_RU.md','DESKTOP_RU.md','START_HERE_RU.txt',
  'INSTALL_LINUX_RU.md','REPLIT_RU.md','OPEN_SOURCE_NOTES.md','tests/verify-package.mjs'
];
for(const file of files){
  const value=fs.readFileSync(file,'utf8');
  fs.writeFileSync(file,value.replaceAll('6.12.0','6.13.0').replaceAll('6.12','6.13').replaceAll('QA_V6_12','QA_V6_13'));
}
for(const file of ['package.json','package-lock.json']){
  const value=JSON.parse(fs.readFileSync(file,'utf8'));
  value.version='6.13.0';
  if(value.packages?.[''])value.packages[''].version='6.13.0';
  fs.writeFileSync(file,JSON.stringify(value,null,2)+'\n');
}

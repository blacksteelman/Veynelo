// Mechanical release markers only. Keep dependency versions and old release files intact.
import fs from 'node:fs';
const files=['server.mjs','VERSION','public/app.js','public/sw.js','public/design.css','desktop/main.mjs','windows/start-voxora.ps1','self-test.mjs','README_START_HERE_RU.md','DESKTOP_RU.md','START_HERE_RU.txt','INSTALL_LINUX_RU.md','REPLIT_RU.md','OPEN_SOURCE_NOTES.md','tests/verify-package.mjs'];
for(const file of files){const value=fs.readFileSync(file,'utf8');fs.writeFileSync(file,value.replaceAll('6.5.0','6.6.0').replaceAll('6.5','6.6').replaceAll('QA_V6_5','QA_V6_6'));}
for(const file of ['package.json','package-lock.json']){const value=JSON.parse(fs.readFileSync(file,'utf8'));value.version='6.6.0';if(value.packages?.[''])value.packages[''].version='6.6.0';fs.writeFileSync(file,JSON.stringify(value,null,2)+'\n');}
const sw=fs.readFileSync('public/sw.js','utf8');if(!sw.includes("'/workspace-layout.js'"))fs.writeFileSync('public/sw.js',sw.replaceAll("'/refinement.css',","'/refinement.css', '/workspace-layout.js',"));

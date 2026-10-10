// Mechanical release marker rewrite; preserve dependency versions and history.
import fs from 'node:fs';
const files=['server.mjs','VERSION','public/app.js','public/sw.js','public/design.css','desktop/main.mjs','windows/start-voxora.ps1','self-test.mjs','README_START_HERE_RU.md','DESKTOP_RU.md','START_HERE_RU.txt','INSTALL_LINUX_RU.md','REPLIT_RU.md','OPEN_SOURCE_NOTES.md','tests/verify-package.mjs'];
for(const file of files){const value=fs.readFileSync(file,'utf8');fs.writeFileSync(file,value.replaceAll('6.2.0','6.3.0').replaceAll('6.2','6.3').replaceAll('QA_V6_2','QA_V6_3'));}
for(const file of ['package.json','package-lock.json']){const value=JSON.parse(fs.readFileSync(file,'utf8'));value.version='6.3.0';if(value.packages?.[''])value.packages[''].version='6.3.0';fs.writeFileSync(file,JSON.stringify(value,null,2)+'\n');}
const sw=fs.readFileSync('public/sw.js','utf8');fs.writeFileSync('public/sw.js',sw.replaceAll("'/room-directory.css',","'/room-directory.css', '/refinement.css', '/motion.js',"));

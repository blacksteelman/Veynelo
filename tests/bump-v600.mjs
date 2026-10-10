// Mechanical release marker update; preserve existing launcher BOMs/line endings.
import fs from 'node:fs';
const files=['VERSION','package.json','package-lock.json','public/app.js','public/sw.js','public/design.css','desktop/main.mjs','windows/start-voxora.ps1','self-test.mjs','README_START_HERE_RU.md','DESKTOP_RU.md','START_HERE_RU.txt','INSTALL_LINUX_RU.md','REPLIT_RU.md','OPEN_SOURCE_NOTES.md','tests/verify-package.mjs'];
for(const file of files){const value=fs.readFileSync(file,'utf8');fs.writeFileSync(file,value.replaceAll('5.10.0','6.0.0').replaceAll('5.10','6.0').replaceAll('QA_V5_10','QA_V6_0'));}

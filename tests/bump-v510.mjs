// One-off mechanical version replacement. Preserve BOMs and CRLF of launchers.
import fs from 'node:fs';
const files=['VERSION','package.json','package-lock.json','public/app.js','public/sw.js','public/design.css','desktop/main.mjs','windows/start-voxora.ps1','self-test.mjs','README_START_HERE_RU.md','DESKTOP_RU.md','START_HERE_RU.txt','INSTALL_LINUX_RU.md','REPLIT_RU.md','OPEN_SOURCE_NOTES.md'];
for(const file of files){const original=fs.readFileSync(file,'utf8');fs.writeFileSync(file,original.replaceAll('5.9.0','5.10.0').replaceAll('5.9','5.10'));}

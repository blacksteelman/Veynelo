// Explicit version markers only. Never touch numeric coordinates or old releases.
import fs from 'node:fs';
if(fs.readFileSync('VERSION','utf8').trim()!=='6.21.0')throw Error('Expected 6.21.0');
for(const file of ['server.mjs','VERSION','public/app.js','public/sw.js','desktop/main.mjs','desktop/server-connection.mjs','windows/start-voxora.ps1','self-test.mjs','tests/verify-package.mjs','tests/server-connection.mjs','tests/desktop-foundation.mjs','README_START_HERE_RU.md','DESKTOP_RU.md','START_HERE_RU.txt','INSTALL_LINUX_RU.md','REPLIT_RU.md','OPEN_SOURCE_NOTES.md','linux/update-systemd.sh']){
 let value=fs.readFileSync(file,'utf8').replaceAll('6.21.0','7.0.0').replaceAll('6.21','7.0').replaceAll('6_21','7_0').replaceAll(String.raw`6\.21\.`,String.raw`7\.0\.`);
 fs.writeFileSync(file,value);
}
for(const file of ['package.json','package-lock.json']){const data=JSON.parse(fs.readFileSync(file));data.version='7.0.0';if(data.packages?.[''])data.packages[''].version='7.0.0';fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n');}

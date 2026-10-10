// Explicit release markers. Historical 7.0 artifacts are not modified.
import fs from 'node:fs';
if(fs.readFileSync('VERSION','utf8').trim()!=='7.0.0')throw Error('Expected 7.0.0');
for(const file of ['server.mjs','VERSION','public/app.js','public/sw.js','desktop/main.mjs','desktop/server-connection.mjs','windows/start-voxora.ps1','self-test.mjs','tests/verify-package.mjs','tests/server-connection.mjs','tests/desktop-foundation.mjs','tests/desktop-cinema.mjs','README_START_HERE_RU.md','DESKTOP_RU.md','START_HERE_RU.txt','INSTALL_LINUX_RU.md','REPLIT_RU.md','OPEN_SOURCE_NOTES.md','linux/update-systemd.sh']){
 const value=fs.readFileSync(file,'utf8').replace(/(?<!\d)7\.0(?!\d)/g,'7.1').replaceAll('7_0','7_1').replaceAll(String.raw`7\.0\.`,String.raw`7\.1\.`);fs.writeFileSync(file,value);
}
for(const file of ['package.json','package-lock.json']){const data=JSON.parse(fs.readFileSync(file));data.version='7.1.0';if(data.packages?.[''])data.packages[''].version='7.1.0';fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n');}
for(const [from,to] of [['UPDATE_7_0_RU.txt','UPDATE_7_1_RU.txt']])fs.writeFileSync(to,fs.readFileSync(from,'utf8').replace(/(?<!\d)7\.0(?!\d)/g,'7.1').replaceAll('7_0','7_1'),{flag:'wx'});

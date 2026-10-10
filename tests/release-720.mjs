// One-shot, bounded release marker update; historical artifacts remain untouched.
import fs from 'node:fs';
if(fs.readFileSync('VERSION','utf8').trim()!=='7.1.0')throw Error('Expected 7.1.0');
const bump=value=>value.replace(/(?<!\d)7\.1(?!\d)/g,'7.2').replaceAll('7_1','7_2').replaceAll(String.raw`7\.1\.`,String.raw`7\.2\.`);
for(const file of ['server.mjs','VERSION','public/app.js','public/sw.js','desktop/main.mjs','desktop/server-connection.mjs','windows/start-voxora.ps1','self-test.mjs','tests/verify-package.mjs','tests/server-connection.mjs','tests/desktop-foundation.mjs','tests/desktop-cinema.mjs','README_START_HERE_RU.md','DESKTOP_RU.md','START_HERE_RU.txt','INSTALL_LINUX_RU.md','REPLIT_RU.md','OPEN_SOURCE_NOTES.md','linux/update-systemd.sh'])fs.writeFileSync(file,bump(fs.readFileSync(file,'utf8')));
for(const file of ['package.json','package-lock.json']){const data=JSON.parse(fs.readFileSync(file));data.version='7.2.0';if(data.packages?.[''])data.packages[''].version='7.2.0';fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n');}
fs.writeFileSync('UPDATE_7_2_RU.txt',bump(fs.readFileSync('UPDATE_7_1_RU.txt','utf8')).replace('Сетка, Сцена','Разговор, Сцена').replace('Игровая активность и события: левая панель → Дополнительно.','Игровая активность: отдельная кнопка слева. События: Дополнительно.'),{flag:'wx'});

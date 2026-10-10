import fs from 'node:fs';
for(const [file,from,to] of [
 ['public/desk.css','#lobbyCreateRoom','#newRoomRail'],
 ['self-test.mjs','<h1>Комнаты</h1>','<h1>На связи</h1>'],
 ['public/server-presence.js','<h2>На связи <small>','<h2>Участники <small>']
]){const input=fs.readFileSync(file,'utf8');if(!input.includes(from))throw Error(file);fs.writeFileSync(file,input.replaceAll(from,to));}

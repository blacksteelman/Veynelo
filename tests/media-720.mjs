// Mechanical updates to existing slider bounds and UI copy only.
import fs from 'node:fs';
const changes={
 'public/app.js':[['data-volume="${p.id}" type="range" min="0" max="100"','data-volume="${p.id}" type="range" min="0" max="200"']],
 'public/conversation.js':[['id="participantVolume" type="range" min="0" max="100"','id="participantVolume" type="range" min="0" max="200"'],['Меняется только у тебя. Другие участники услышат его как обычно.','До 200% только у тебя. Усиление может сделать шум громче; начни со 100%.']],
 'public/collaboration.js':[['На сервер отправляется название игры, не список процессов.','На сервер отправляются название, значок игры и время запуска, не список процессов и не пути.'],['Название и число участников видны на сервере.','Название и число участников видны на сервере. В комнате без пароля также видны имена и включённая игровая активность.'],['Название или адрес комнаты','Комната, участник или игра'],['Найти комнату','Комната, участник или игра']],
 'self-test.mjs':[["['999',100]","['999',200]"]],
 'public/sw.js':[["const FOUNDATION=[","const FOUNDATION=['/voice-playback.js','/noise-gate.js',"]]
};
for(const [file,pairs]of Object.entries(changes)){let value=fs.readFileSync(file,'utf8');for(const [from,to]of pairs){if(!value.includes(from))throw Error(file+': missing '+from);value=value.replaceAll(from,to);}fs.writeFileSync(file,value);}

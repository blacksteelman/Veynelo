// Generated demo data on the isolated QA server only.
const base='http://127.0.0.1:8796';
async function post(route,body){const r=await fetch(base+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});if(!r.ok)throw Error(await r.text());return r.json();}
for(const [id,title,emblem,active,locked] of [['lounge','Гостиная','✦',true,false],['squad','Вечерний отряд','⚡',true,false],['private','Только свои','☾',true,true],['music','Музыкальная пауза','♫',false,false],['work','Тихая работа','◇',false,false],['weekend','Выходные с друзьями','✿',false,false]]){
  const peer=await post('/api/join',{roomId:id,roomTitle:title,roomEmblem:emblem,name:'QA '+id,password:locked?'test-only':''});
  if(!active)await post('/api/leave',{peerId:peer.peer.id,token:peer.token});
}
console.log('QA directory seeded');

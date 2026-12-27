// Use server IDs throughout. Similar display names are not proof of identity.
const collate=new Intl.Collator('ru',{sensitivity:'base',numeric:true});
const terms=value=>String(value??'').normalize('NFC').toLocaleLowerCase('ru')
  .replaceAll('ё','е').trim().split(/\s+/u);
export const friendOrder=pins=>(a,b)=>Number(pins.has(b.id))-Number(pins.has(a.id))||
  Number(Boolean(b.room))-Number(Boolean(a.room))||Number(Boolean(b.online))-Number(Boolean(a.online))||
  collate.compare(a.name,b.name)||collate.compare(a.id,b.id);
export function makeContacts({view,pins,unread,watch,statusLine},scope='all',query='',fresh=false) {
  const sections=new Map();
  const words=terms(query).filter(Boolean).slice(0,10);
  function add(label,type,entry,line,newItem=false){
    if(fresh&&!newItem)return;
    const pin=type==='person'&&pins.has(entry.id);
    if(words.length) {
      const haystack=terms([entry.name,line,entry.room?.title,entry.card?.status?.text,
        entry.activity?.name].join(' ')).join(' ');
      if(words.some(word=>!haystack.includes(word)))return;
    }
    if(!sections.has(label))sections.set(label,[]);
    sections.get(label).push({key:type+'-'+entry.id,type,entry,line,pin,
      newItem,watch:type==='person'&&watch.has(entry.id)});
  }
  if(['all','requests'].includes(scope)){
    for(const row of view.incoming)add('Входящие','accept',row,'Хочет дружить',true);
    for(const row of view.outgoing)add('Отправленные','sent',row,'Ждём ответа');
  }
  if(['all','online'].includes(scope)){
    for(const row of view.friends.slice().sort(friendOrder(pins))){
      if(scope==='online'&&!row.room&&!row.online)continue;
      const group=pins.has(row.id)?'Избранные':row.room?'В комнате':row.online?'В сети':'Не в сети';
      add(group,'person',row,statusLine(row),unread.has(row.id));
    }
  }
  if(['all','groups'].includes(scope))for(const group of view.groups){
    const names=group.members.filter(m=>m.id!==view.account.id).map(m=>m.name);
    add('Беседы','group',group,names.join(', '),unread.has('g:'+group.id));
  }
  return sections;
}
export function selectContact(rows,key,delta) {
  if(!rows.length)return '';
  const active=rows.findIndex(row=>row.key===key);
  const next=delta==='Home'?0:delta==='End'?rows.length-1:active+delta;
  return rows[Math.max(0,Math.min(rows.length-1,next))].key;
}

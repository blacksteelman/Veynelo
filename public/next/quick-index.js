// Keep the index local to the open switcher. A different account, server
// or room must not inherit a private directory or a previous query.
const en="qwertyuiop[]asdfghjkl;'zxcvbnm,.";
const ru="йцукенгшщзхъфывапролджэячсмитьбю";
const accents=value=>String(value??'').normalize('NFKC').toLocaleLowerCase('ru').replaceAll('ё','е');
const spaces=value=>accents(value).replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const otherLayout=text=>text.replace(/[а-яa-z\[\];'.,]/gu,c=>{
  const i=en.indexOf(c),j=ru.indexOf(c);
  return i>=0?ru[i]:j>=0?en[j]:c;
});

export const filters=[
  ['all','Все'],['room','Комнаты'],['chats','Чаты'],['people','Люди'],
  ['action','Действия'],['option','Настройки']
];
const codes=Object.freeze({'#':'chats','@':'people','>':'action','/':'option'});
export function quickQuery(input,scope='all'){
  const value=String(input??'').trim().slice(0,144);
  const from=codes[value[0]];
  return {group:from||scope,prefix:from?value[0]:'',text:from?value.slice(1).trim():value};
}

export function indexCommands(commands){
  const rows=commands.filter(x=>!x.hidden).map(item=>{
    const title=spaces(item.title);
    const label=filters.find(x=>x[0]===item.group)?.[1]||'';
    const detail=spaces([item.hint,item.tags,item.keys,label].join(' '));
    return {item,title,detail,words:title.split(' ')};
  });
  return (input,scope)=>{
    const {text,group,prefix}=quickQuery(input,scope);
    const query=spaces(text);
    const subset=group==='all'?rows:rows.filter(r=>r.item.group===group);
    const result={text,group,prefix,matched:query,correction:'',items:[]};
    if(!query){
      result.items=text?[]:subset.filter(r=>group!=='all'||!r.item.direct).map(r=>r.item);
      return result;
    }
    const find=term=>{
      const tokens=term.split(' ').slice(0,16),hits=[];
      for(const {item,title,detail,words} of subset){
        let score=title===term?176:title.startsWith(term)?80:title.includes(term)?35:0;
        let valid=true;
        for(const token of tokens){
          if(words.includes(token))score+=44;
          else if(title.startsWith(token))score+=39;
          else if(title.includes(' '+token))score+=31;
          else if(title.includes(token))score+=21;
          else if(detail.includes(token))score+=9;
          else{valid=false;break;}
        }
        if(valid)hits.push({item,score});
      }
      hits.sort((a,b)=>b.score-a.score);
      return hits.map(hit=>hit.item);
    };
    result.items=find(query);
    // Never autocorrect a valid name. The proposed layout remains visible
    // alongside the user's literal input, and their input is never persisted.
    if(!result.items.length&&text.length>2){
      const alternate=spaces(otherLayout(accents(text)));
      if(alternate&&alternate!==query){
        result.items=find(alternate);
        if(result.items.length)result.matched=result.correction=alternate;
      }
    }
    return result;
  };
}

export function rowWindow(count,top,height,step,extra=4){
  if(!count||!(step>0))return [0,0];
  const visible=Math.max(1,Math.ceil(height/step));
  const first=Math.max(0,Math.min(count-visible,Math.floor(top/step)));
  return [Math.max(0,first-extra),Math.min(count,first+visible+1+extra)];
}

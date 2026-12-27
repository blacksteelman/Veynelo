// The server stores plain text. Return one bounded text replacement and
// its selection, usable with native undo or a textarea-only fallback.
const inline={bold:'**',italic:'*',strike:'~~',code:'`',spoiler:'||'};
const prefixes={quote:'> ',list:'- '};

export function editText(value,from,to,kind){
  if(typeof value!=='string'||!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<from||to>value.length)return null;
  const change=(start,end,text,a=start,b=start+text.length)=>({start,end,text,a,b});
  if(kind==='mention'){
    const add=(from&&!/\s|[«(]/u.test(value[from-1])?' ':'')+'@';
    return change(from,to,add,from+add.length,from+add.length);
  }
  if(Object.hasOwn(prefixes,kind)){
    const mark=prefixes[kind];
    const start=value.slice(0,from).lastIndexOf('\n')+1;
    const offset=to>from&&value[to-1]==='\n'?to-1:to;
    const end=value.indexOf('\n',offset);
    const stop=end<0?value.length:end;
    const lines=value.slice(start,stop).split('\n');
    const remove=lines.every(line=>line.startsWith(mark));
    const text=lines.map(line=>remove?line.slice(mark.length):mark+line).join('\n');
    if(from===to){
      const caret=remove?Math.max(start,from-mark.length):from+mark.length;
      return change(start,stop,text,caret,caret);
    }
    return change(start,stop,text);
  }
  if(!Object.hasOwn(inline,kind))return null;
  const mark=inline[kind],n=mark.length;
  let a=from,b=to;
  if(a!==b){
    while(a<b&&/\s/.test(value[a]))a++;
    while(b>a&&/\s/.test(value[b-1]))b--;
  }
  const at=(start,end)=>{
    if(start<n||value.slice(start-n,start)!==mark||value.slice(end,end+n)!==mark)return false;
    if(kind!=='italic')return true;
    // A single italic command never consumes half a pair of bold markers.
    const left=value.slice(0,start).match(/\*+$/)?.[0]?.length||0;
    const right=value.slice(end).match(/^\*+/)?.[0]?.length||0;
    return left%2===1&&right%2===1;
  };
  const selected=value.slice(a,b);
  if(at(a,b))return change(a-n,b+n,selected);
  if(!selected.includes('\n')&&b-a>=2*n&&at(a+n,b-n))return change(a,b,selected.slice(n,-n));
  const lines=selected.split('\n');
  if(lines.length>1&&lines.every(s=>{
    const line=s.trim();
    return !line||line.length>=2*n&&line.startsWith(mark)&&line.endsWith(mark);
  })){
    return change(a,b,lines.map(s=>{
      const part=s.trim();
      return part?s.replace(part,()=>part.slice(n,-n)):s;
    }).join('\n'));
  }
  if(kind==='code'&&selected.includes(mark))return null;
  if(kind==='spoiler'&&selected.includes('|'))return null;
  const text=lines.map(s=>{
    if(!s&&lines.length>1)return '';
    const center=s.trim();
    if(s&&!center)return s;
    const first=s.indexOf(center);
    return s.slice(0,first)+mark+center+mark+s.slice(first+center.length);
  }).join('\n');
  return lines.length===1?change(a,b,text,a+n,a+n+selected.length):change(a,b,text);
}

export function quoteText(value,start,end,text){
  const head=start&&value[start-1]!=='\n'?'\n':'';
  const block=String(text||'').trim().split(/\r?\n/).map(line=>'> '+line).join('\n');
  const body=head+block+'\n';
  return {start,end,text:body,a:start+body.length,b:start+body.length};
}

export function fullValue(value,change){
  return value.slice(0,change.start)+change.text+value.slice(change.end);
}

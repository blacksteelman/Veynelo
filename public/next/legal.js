// Text from the bundled notices only. No document, link or HTML from the
// JSON file is executed. The SW can also serve this immutable asset offline.
const cap=384*1024;

export async function readNotices(response){
  if(response.status!==200||!response.body||response.redirected||
      Number(response.headers.get('content-length'))>cap)throw Error('unavailable');
  const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
  let text='',size=0;
  try{
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>cap)throw Error('size');
      text+=decoder.decode(value,{stream:true});
    }
    const rows=JSON.parse(text+decoder.decode());
    if(!Array.isArray(rows)||!rows.length||rows.length>120||
      rows.some(row=>['group','name','terms','text'].some(key=>
        typeof row?.[key]!=='string'||!row[key].trim()||key!=='text'&&row[key].length>120)))throw Error('format');
    return rows;
  }finally{
    void reader.cancel().catch(()=>{});
    reader.releaseLock();
  }
}

export function installNotices(details,signal){
  if(!details)return;
  const find=name=>details.querySelector(name);
  const box=find('[data-notices]'),label=find('#vnNoticeLabel'),body=find('#vnNoticeText');
  const status=find('[data-legal-status]'),retry=find('[data-legal-retry]'),select=find('select');
  let busy=false,loaded=false;
  async function open(){
    if(!details.open||busy||loaded||signal.aborted)return;
    busy=true;
    const focus=retry===document.activeElement;
    const abort=new AbortController(),stop=()=>abort.abort();
    const deadline=setTimeout(stop,8000);
    signal.addEventListener('abort',stop,{once:true});
    retry.hidden=true;
    status.textContent='Открываем лицензии…';
    details.setAttribute('aria-busy','true');
    try{
      const response=await fetch('/next/credits.json',{mode:'same-origin',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:abort.signal});
      const rows=await readNotices(response);
      if(signal.aborted)return;
      const groups=new Map();
      for(const [i,entry] of rows.entries()){
        let group=groups.get(entry.group);
        if(!group){
          group=document.createElement('optgroup');
          group.label=entry.group;
          groups.set(entry.group,group);
        }
        group.append(new Option(entry.name,String(i)));
      }
      const display=()=>{
        const row=rows[Number(select.value)];
        if(!row)return;
        label.textContent=row.name+' · '+row.terms;
        body.textContent=row.text;
        body.scrollTop=0;
      };
      select.replaceChildren(...groups.values());
      select.addEventListener('change',display,{signal});
      display();
      status.textContent='';
      loaded=true;
      box.hidden=false;
      if(focus&&details.open)select.focus();
    }catch{
      if(signal.aborted)return;
      status.textContent='Не удалось открыть список лицензий. Проверь подключение и повтори попытку.';
      retry.hidden=false;
      if(focus&&details.open)retry.focus();
    }finally{
      signal.removeEventListener('abort',stop);
      clearTimeout(deadline);
      busy=false;
      details.removeAttribute('aria-busy');
    }
  }
  details.addEventListener('toggle',open,{signal});
  retry.addEventListener('click',open,{signal});
}

// The API and native update channel can stay at 17.0.41 across web releases.
// Read only the public inventory and its small version descriptor, on request.
// Never let these display hints choose a script, a host or an OTA package.
const STOCK='c8e5fa5e6a37fe51cc3242dd826a5f31f5d242f563be9b627fe15f805ffa0417';
const descriptor=/^\/(vnext-[0-9a-f]{20})\/release\.json$/;
const current=/^vnext-[0-9a-f]{20}$/;
const revision=/^17\.0\.41-next\.[1-9]\d{0,4}$/;
const host='17.0.41';

async function get(path,max,signal,request){
  const response=await request(path,{method:'GET',cache:'no-store',mode:'same-origin',
    credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal});
  if(response.status!==200 || response.redirected || Number(response.headers.get('content-length'))>max ||
      !response.body)throw Error('release unavailable');
  const reader=response.body.getReader();
  const chunks=[];
  let size=0;
  try {
    while(true){
      const {value,done}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>max){await reader.cancel();throw Error('invalid size');}
      chunks.push(value);
    }
  } finally {reader.releaseLock();}
  const body=new Uint8Array(size);
  let offset=0;
  for(const chunk of chunks){body.set(chunk,offset);offset+=chunk.byteLength;}
  return body;
}
const read=bytes=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));

export async function publishedInterface({slot,version,signal,request=globalThis.fetch}) {
  if(!current.test(slot) || !revision.test(version))return {state:'unknown'};
  const abort=new AbortController();
  const stop=()=>abort.abort();
  const timer=setTimeout(stop,6500);
  signal?.addEventListener('abort',stop,{once:true});
  try{
    if(signal?.aborted)return {state:'unknown'};
    const bytes=await get('/assets-v17.json',32768,abort.signal,request);
    const entries=read(bytes);
    if(!Array.isArray(entries)||!entries.length||entries.length>600||
        entries.some(x=>typeof x!=='string') || new Set(entries).size!==entries.length ||
        !entries.includes('/index.html'))return {state:'unknown'};
    const markers=entries.filter(x=>descriptor.test(x));
    if(!markers.length){
      // A deliberate restoration is recognizable only by byte identity
      // with the original inventory. Never treat a partial list as rollback.
      const digest=await globalThis.crypto.subtle.digest('SHA-256',bytes);
      const hex=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
      return hex===STOCK?{state:'restored',version:host}:{state:'unknown'};
    }
    if(markers.length!==1)return {state:'unknown'};
    const id=descriptor.exec(markers[0])[1];
    const prefix='/'+id+'/';
    if(!entries.every(x=>x==='/index.html'||x.startsWith(prefix)&&!x.includes('..')&&!x.includes('%')) ||
      !entries.includes(prefix+'layout.js?v='+host)||!entries.includes(prefix+'app.js?v='+host))return {state:'unknown'};
    const info=read(await get(markers[0],1024,abort.signal,request));
    if(info?.schema!==1 || info.slot!==id || info.host!==host || info.protocol!==2 ||
        info.count!==entries.length || typeof info.ui!=='string' || !revision.test(info.ui) ||
        (id===slot && version!==info.ui))return {state:'unknown'};
    return {state:id===slot?'current':'changed',version:info.ui};
  } catch {return {state:'unknown'};}
  finally {clearTimeout(timer);signal?.removeEventListener('abort',stop);}
}

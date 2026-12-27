// Compatibility with public/music-extension.zip, manifest v3, version 17.0.33.
// No website, media or account credentials are requested by this adapter.
export function extensionOrigin(origin) {
  return origin==='https://veynelo.ru'||/^http:\/\/127\.0\.0\.1(?::\d+)?$/.test(origin);
}
export function browserMetadata(value) {
  if(!value||!['yandex','zvuk'].includes(value.service)||typeof value.title!=='string')return null;
  const clean=(s,n)=>typeof s==='string'?s.replace(/[\x00-\x1F\x7F]/g,' ').trim().slice(0,n):'';
  const title=clean(value.title,120);
  return title?{service:value.service,title,artist:clean(value.artist,140)}:null;
}
export function browserSession(signal) {
  const origin=location.origin;
  if(signal?.aborted||!extensionOrigin(origin)||!globalThis.crypto?.randomUUID)
    return Promise.resolve({available:false,track:null});
  const id=crypto.randomUUID();
  return new Promise(resolve=>{
    let timer;
    function finish(available=false,track=null) {
      clearTimeout(timer);
      window.removeEventListener('message',receive);
      signal?.removeEventListener('abort',abort);
      resolve({available,track});
    }
    const abort=()=>finish();
    function receive(e){
      if(e.origin!==origin||e.source!==window||e.data?.type!=='veynelo-browser-music'||e.data?.id!==id)return;
      finish(true,browserMetadata(e.data.track));
    }
    window.addEventListener('message',receive);
    signal?.addEventListener('abort',abort,{once:true});
    timer=setTimeout(abort,1800);
    window.postMessage({type:'veynelo-read-browser-music',id},origin);
  });
}
export async function browserTrack(){
  return (await browserSession()).track;
}

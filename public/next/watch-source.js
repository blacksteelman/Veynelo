import {safeUrl} from '../chat-files.js';

export const MAX_WATCH_BYTES=25*1024*1024;
export const YOUTUBE_ORIGIN='https://www.youtube-nocookie.com';
const blocked='Вставь ссылку на YouTube или выбери MP4 или WebM на компьютере.';
const external='Сервер разрешает прямое видео только со своего адреса. Выбери файл на компьютере или вставь ссылку на YouTube.';
export function youtubeId(url) {
  try {
    const u=new URL(url);
    if(!['https:','http:'].includes(u.protocol)||u.username||u.password||u.port)return '';
    let value;
    if(/^(?:www\.)?youtu\.be$/.test(u.hostname))value=u.pathname.slice(1).replace(/\/$/,'');
    else if(/^(?:(?:www|m|music)\.)?youtube(?:-nocookie)?\.com$/.test(u.hostname)){
      if(u.pathname==='/watch'&&u.searchParams.getAll('v').length===1)value=u.searchParams.get('v');
      else value=u.pathname.match(/^\/(?:embed|shorts|live|v)\/([\w-]{11})\/?$/)?.[1];
    }
    return typeof value==='string'&&/^[\w-]{11}$/.test(value)?value:'';
  }catch{return '';}
}
export function watchSource(input,origin=globalThis.location?.origin) {
  const raw=typeof input==='string'?input.trim():'';
  if(!raw||raw.length>2048||/[\u0000-\u001f\\\u007f]/.test(raw))throw Error(blocked);
  let url;
  try{url=new URL(raw);}catch{throw Error(blocked);}
  if(!['https:','http:'].includes(url.protocol)||url.username||url.password)throw Error(blocked);
  const id=youtubeId(raw);
  if(id)return {kind:'youtube',id,url:`https://www.youtube.com/watch?v=${id}`};
  if(url.origin!==origin)throw Error(external);
  // Files shared through chat and direct media on this server only. Do not
  // turn a broadcast URL into a generic authenticated request to another API.
  if(url.search||url.hash)throw Error(blocked);
  if(safeUrl({url:url.pathname}))return {kind:'attachment',url:url.href};
  if(!/^\/(?:[\p{L}\p{N}_ %.-]+\/)*[\p{L}\p{N}_ %.-]+\.(?:mp4|webm)$/iu.test(url.pathname)||
     /^\/(?:api|updates)(?:\/|$)/i.test(url.pathname)||/%(?:2f|2e|5c|25)/i.test(url.pathname))
    throw Error(blocked);
  return {kind:'direct',url:url.href};
}

export function nowPosition(watch,now=Date.now()) {
  if(!watch)return 0;
  const position=Math.max(0,Number(watch.position)||0);
  const age=watch.playing?Math.max(0,now-Number(watch.updatedAt)):0;
  return position+(Number.isFinite(age)?age/1000:0);
}
export function serverSkew(header,start,end){
  const stamp=Date.parse(header);
  if(!Number.isFinite(stamp)||end-start>2000||end<start)return 0;
  // HTTP Date has whole-second resolution. For already accurate clocks a
  // measured offset would add noise.
  const skew=stamp+500-(end+start)/2;
  return Math.abs(skew)>1500?skew:0;
}
export function syncRate(delta) {
  if(Math.abs(delta)<.13)return 1;
  return 1+Math.max(-.05,Math.min(.05,delta*.08));
}

const unsupported='Для просмотра нужен файл MP4 или WebM.';
export function isVideoType(type){return /^(?:video\/mp4|video\/webm)$/i.test(type);}
export function checkVideo(file){
  if(!file||!file.size||!isVideoType(file.type))throw Error(unsupported);
  if(file.size>MAX_WATCH_BYTES)throw Error('Для просмотра выбери файл до 25 МБ.');
}
// 17.0.41 may reply with the full attachment even to a Range request. Use
// a bounded, seekable Blob. It must never be persisted in the service worker.
export async function readAttachment(url,signal,progress) {
  if(watchSource(url).kind!=='attachment')throw Error(unsupported);
  const response=await fetch(url,{
    signal:AbortSignal.any([signal,AbortSignal.timeout(75000)]),
    cache:'no-store',mode:'same-origin',redirect:'error',referrerPolicy:'no-referrer'
  });
  const size=Number(response.headers.get('Content-Length'));
  const type=response.headers.get('Content-Type')?.split(';')[0]?.trim();
  if(!response.ok||!response.body||size>MAX_WATCH_BYTES||!isVideoType(type)){
    await response.body?.cancel();
    throw Error(size>MAX_WATCH_BYTES?'Видео больше 25 МБ.':'Файл недоступен или не поддерживается.');
  }
  const reader=response.body.getReader();
  const chunks=[];
  let bytes=0;
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      bytes+=value.byteLength;
      if(bytes>MAX_WATCH_BYTES){await reader.cancel();throw Error('Видео больше 25 МБ.');}
      chunks.push(value);
      if(size>0)progress?.(Math.min(1,bytes/size));
    }
    const blob=new Blob(chunks,{type});
    checkVideo(blob);
    return blob;
  }finally{reader.releaseLock();}
}

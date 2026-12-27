// The WebRTC MediaCapabilities signal describes this particular requested
// profile. It is not evidence that NVENC, AMF or Quick Sync actually ran.
const known=['H265','AV1','H264','VP9','VP8'];
const nice=key=>({H265:'HEVC',H264:'H.264'})[key]||key;
const shape=({width,height,bitrate,fps})=>[width,height,bitrate,fps].join('/');

export function createEncoderGuide({media,sender}={}){
  const checked=new Map();
  const peek=profile=>checked.get(shape(profile))?.value;
  function check(profile){
    const id=shape(profile);
    if(checked.has(id))return checked.get(id).promise;
    const state={};
    const {width,height,bitrate,fps}=profile;
    const data={};
    const api=media??globalThis.navigator?.mediaCapabilities;
    let advertised;
    try{
      const list=(sender??globalThis.RTCRtpSender)?.getCapabilities?.('video')?.codecs;
      if(list)advertised=new Set(list.map(c=>c.mimeType?.split('/')[1]?.toUpperCase()));
    }catch{}
    const probe=async name=>{
      if(!api?.encodingInfo||advertised&&!advertised.has(name))return;
      try{
        const answer=await api.encodingInfo({type:'webrtc',video:{
          contentType:'video/'+name,width,height,bitrate,framerate:fps
        }});
        if(typeof answer?.supported!=='boolean')return;
        data[name]=Object.freeze({
          supported:answer.supported,
          smooth:typeof answer.smooth==='boolean'?answer.smooth:null,
          efficient:typeof answer.powerEfficient==='boolean'?answer.powerEfficient:null
        });
      }catch{/* Older WebView or codec without this particular probe format. */}
    };
    state.promise=Promise.all(known.map(probe)).then(()=>state.value=Object.freeze(data));
    checked.set(id,state);
    if(checked.size>15)checked.delete(checked.keys().next().value);
    return state.promise;
  }
  return {check,peek};
}

const reliable=info=>info?.supported&&info.smooth!==false&&info.efficient===true;
export function encoderOrder(priority,info={}){
  const order=priority==='motion'?['H265','H264','AV1','VP9','VP8']:known;
  // Keep software HEVC/AV1 opt-in. Prefer a smooth power-efficient encoder
  // when reported. Retain compatible software fallbacks and receiver veto.
  const preferred=order.filter(name=>reliable(info[name]));
  const fallback=['H264','VP9','VP8'].filter(name=>!preferred.includes(name));
  const score=n=>info[n]?.supported===false?2:info[n]?.smooth===false?1:0;
  return [...preferred,...fallback.sort((a,b)=>score(a)-score(b))];
}

export function encoderNote(profile,codec,info={}){
  const auto=codec==='auto',name=auto?encoderOrder(profile.priority,info)[0]:codec;
  const answer=info[name],label=nice(name);
  if(answer?.supported===false)return `Браузер не подтвердил поддержку ${label} для этого профиля. Возможен другой кодек.`;
  if(answer?.smooth===false)return `Для ${label} возможны пропуски кадров. Попробуй меньшую частоту или разрешение.`;
  if(reliable(answer))return `Для ${label} браузер ожидает экономный режим. Кодек также зависит от зрителя.`;
  if(!auto&&answer?.efficient===false)return `Для ${label} возможна повышенная нагрузка на процессор. Фактический режим виден в статистике.`;
  return auto?'WebRTC выберет совместимый кодек. Частота и размер зависят от нагрузки и источника.':
    'Кодек должен поддерживаться у зрителя. Фактический режим виден в статистике.';
}

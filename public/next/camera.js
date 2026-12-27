// Camera and screen share the single 17.0.41 video transceiver. The
// room microphone is independently managed by voice.js and is never opened
// by camera selection. Keep identifiers and labels in this dialog only.
const localCameras=new WeakSet();

export function cameraAvailable(env=globalThis){
  const policy=env.document?.permissionsPolicy||env.document?.featurePolicy;
  return Boolean(env.isSecureContext && env.navigator?.mediaDevices?.getUserMedia &&
    (!policy?.allowsFeature || policy.allowsFeature('camera')));
}

export function cameraInputs(list) {
  const entries=new Map();
  for(const device of (Array.isArray(list)?list:[])){
    if(device?.kind!=='videoinput')continue;
    const id=device.deviceId;
    if(typeof id!=='string'||!id.trim()||id.length>1024||entries.has(id))continue;
    const label=String(device.label||'').replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,' ').trim();
    entries.set(id,label.slice(0,200)||'Камера '+(entries.size+1));
  }
  return entries;
}

// Sharing slides at the screen preset's bitrate is expensive for a face
// camera in a mesh call. A ceiling is per recipient, not a promised bitrate.
export function cameraBitrate(height,fps,priority){
  const base=height<=480?950000:height<=720?2200000:height<=1080?3800000:
    height<=1440?6100000:10400000;
  const rate=fps>60?2.25:fps>30?1.55:1;
  return Math.round(base*rate*(priority==='detail'?1.14:1));
}
export function cameraProfile(profile){
  return {...profile,source:'camera',
    bitrate:Math.min(profile.bitrate,cameraBitrate(profile.height,profile.fps,profile.priority))};
}

export function cameraConstraints({width,height,fps},deviceId='') {
  // Exact values for dimensions often exclude physical webcams. The sender
  // budget is still bounded by the selected profile and real frame size.
  return {audio:false,video:{
    ...(deviceId?{deviceId:{exact:deviceId}}:{}),
    width:{ideal:width},height:{ideal:height},frameRate:{ideal:fps}
  }};
}

export function cameraError(error) {
  switch(error?.name){
    case 'NotFoundError':return 'Камера не найдена. Подключи устройство и повтори попытку.';
    case 'OverconstrainedError':return 'Выбранная камера недоступна. Выбери другую в списке.';
    case 'NotReadableError':case 'AbortError':return 'Камера занята или отключена. Закрой другие приложения с видео и повтори попытку.';
    case 'SecurityError':case 'NotAllowedError':return 'Нет доступа к камере. Проверь разрешения в системе и в приложении.';
    default:return 'Не удалось открыть камеру. Проверь устройство и повтори попытку.';
  }
}

// Approval is for one specific stream and source. A callback with options
// alone, a different track, a display or extra audio cannot publish it.
const previews=new WeakMap();
export function takeCamera(stream) {
  const track=previews.get(stream);
  previews.delete(stream);
  return Boolean(track && track.readyState==='live' && !track.muted && track.enabled &&
    stream.getTracks().length===1 && stream.getVideoTracks()[0]===track);
}
export const cameraTrack=track=>localCameras.has(track);
export async function requestLocalCamera(profile,deviceId,media=navigator.mediaDevices) {
  const stream=await media.getUserMedia(cameraConstraints(profile,deviceId));
  try{
    const video=stream.getVideoTracks()[0];
    const settings=video?.getSettings?.();
    if(!video||video.readyState!=='live'||settings?.displaySurface)
      throw new DOMException('Camera unavailable','NotFoundError');
    if(deviceId&&settings?.deviceId&&settings.deviceId!==deviceId)
      throw new DOMException('Selected camera unavailable','OverconstrainedError');
    for(const t of stream.getTracks())if(t!==video){
      t.stop();
      stream.removeTrack(t);
    }
    localCameras.add(video);
    previews.set(stream,video);
    return stream;
  }catch(error){
    for(const track of stream.getTracks())track.stop();
    throw error;
  }
}

export function bindCamera(select,note,notify,media=navigator.mediaDevices){
  let generation=0,active=false,lost=false;
  const refresh=async()=>{
    if(!active)return;
    const index=++generation;
    try{
      const entries=cameraInputs(await media.enumerateDevices());
      if(index!==generation||!select.isConnected)return;
      const id=select.value;
      const list=[new Option('По умолчанию','')];
      for(const [value,label] of entries)list.push(new Option(label,value));
      lost=Boolean(id&&!entries.has(id));
      if(lost){
        const removed=new Option('Камера отключена',id);
        removed.disabled=true;
        list.push(removed);
      }
      select.replaceChildren(...list);
      select.value=id;
      update();
    }catch{
      if(index===generation)note.textContent='Список недоступен. Разреши доступ при проверке камеры.';
    }
  };
  function update() {
    select.setAttribute('aria-invalid',String(lost));
    note.textContent=lost?'Выбери подключённую камеру.':
      'Микрофон звонка работает отдельно. Можно отключить его на панели комнаты.';
    notify();
  }
  select.addEventListener('change',()=>{lost=false;update();});
  return {
    enabled:()=>!lost, refresh,
    enable(on){
      if(active===on)return;
      active=on;
      generation++;
      if(on){
        media?.addEventListener?.('devicechange',refresh);
        void refresh();
      }else media?.removeEventListener?.('devicechange',refresh);
    }
  };
}

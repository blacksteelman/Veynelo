// Local microphone round-trip, room discovery and screen sharing.
// Process detection remains in the consent-gated desktop bridge. Microphone tests stay local.
import {attachApplicationAudio} from './process-audio.js';
import {mountMicComparison} from './mic-comparison.js';
import {createScreenPresentation} from './screen-presentation.js';
import {animateArrival} from './motion.js';
import {attachRoomPreview} from './lobby-preview.js';
import {roomTile,roomTileStyle} from './brand.js';
import {LUCIDE} from './vendor/icons/lucide.js';
const emptyMark=name=>`<span class="directory-empty-mark"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${LUCIDE[name]||''}</svg></span>`;
// Glass cards: a stack of initials and a "N говорят" pill (other palettes hide this row).
const talkWord=n=>n%10===1&&n%100!==11?'говорит':'говорят';
function directoryFoot(room,people){
  const escFoot=v=>String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const hue=name=>[...String(name)].reduce((h,ch)=>(h*31+ch.codePointAt(0))%360,7);
  const shown=people.slice(0,4).map(p=>`<i class="${p.speaking?'is-speaking':''}" style="--av-h:${hue(p.name)}" title="${escFoot(p.name)}${p.speaking?' — говорит':''}">${escFoot([...String(p.name||'?').trim()][0]?.toUpperCase()||'?')}</i>`).join('');
  const more=room.participants>Math.min(4,people.length)&&people.length?`<i class="is-more">+${room.participants-Math.min(4,people.length)}</i>`:'';
  const flags=(room.sharing?'<span class="directory-flag is-share" title="Идёт трансляция экрана">Экран</span>':'')+(room.protected?'<span class="directory-flag is-lock" title="Вход по паролю">Пароль</span>':'');
  const pill=flags+(room.participants?`<span class="directory-talk-pill ${room.speaking?'is-speaking':''}"><em></em>${room.speaking?(room.speaking===1&&people.find(p=>p.speaking)?escFoot(people.find(p=>p.speaking).name)+' говорит':'Говорят: '+room.speaking):room.participants+' '+talkWord(room.participants)}</span>`:`<span class="directory-talk-pill is-quiet">${room.closed?'Закрыта':'Пока тихо'}</span>`);
  return `<span class="directory-glass-foot" aria-hidden="true"><span class="directory-stack">${shown}${more}</span>${pill}</span>`;
}
export function volumePreference(stored) {
  if(stored===null||String(stored).trim()==='')return 100;
  const value=Number(stored);
  return Number.isFinite(value)?Math.max(0,Math.min(200,value)):100;
}

export async function bindAnswerMedia(pc, audioTrack, audioStream) {
  const speech=pc.getTransceivers().find(item=>item.receiver.track.kind==='audio');
  if(speech&&audioTrack){speech.direction='sendrecv';await speech.sender.replaceTrack(audioTrack);speech.sender.setStreams?.(audioStream||new MediaStream([audioTrack]));}
  const screen=pc.getTransceivers().find(item=>item.receiver.track.kind==='video');
  if(screen){screen.direction='sendrecv';preferScreenCodecs(screen);}
  const screenAudio=pc.getTransceivers().filter(item=>item.receiver.track.kind==='audio')[1];
  if(screenAudio)screenAudio.direction='sendrecv';
  return {screenSender:screen?.sender||null,screenAudioSender:screenAudio?.sender||null};
}

// 12.0: 1440p and 4K join the list. The ladder is also the order of automatic steps down and back up.
export const SCREEN_HEIGHTS=[480,720,1080,1440,2160];
const SCREEN_WIDTH={480:854,720:1280,1080:1920,1440:2560,2160:3840},SCREEN_BITRATE={480:2_000_000,720:5_000_000,1080:10_000_000,1440:16_000_000,2160:28_000_000};
export function screenQualityProfile({quality=1080,fps=60,priority='detail'}={}) {
  const height=SCREEN_HEIGHTS.includes(Number(quality))?Number(quality):quality==='sharp'?1080:720;
  const frames=[30,60,120].includes(Number(fps))?Number(fps):30;
  return {height,width:SCREEN_WIDTH[height],fps:frames,priority:priority==='motion'?'motion':'detail',bitrate:Math.min(50_000_000,SCREEN_BITRATE[height]*(frames===120?2.5:frames===60?1.6:1))};
}
export function screenCaptureOptions(options={}) {
  const {audio=false}=options,profile=screenQualityProfile(options);
  return {video:{frameRate:{ideal:profile.fps,max:profile.fps},width:{ideal:profile.width,max:profile.width},height:{ideal:profile.height,max:profile.height}},
    audio:audio?{echoCancellation:false,noiseSuppression:false,autoGainControl:false,restrictOwnAudio:true}:false,
    systemAudio:'exclude',windowAudio:'exclude',selfBrowserSurface:'exclude',surfaceSwitching:'exclude'};
}

// Screen video starts at a useful bitrate instead of crawling up from ~300 kbit/s (the first seconds used to be a
// slideshow, and «Плавность» fell to 270p and stayed there). Applied to the SDP we RECEIVE, so it only tunes our own
// encoder and needs nothing from the other side (old clients keep working).
export function tuneVideoSdp(sdp,{start=3000,min=300,max=60000}={}) {
  if(typeof sdp!=='string'||!sdp.includes('m=video'))return sdp;
  const extra=`x-google-start-bitrate=${start};x-google-min-bitrate=${min};x-google-max-bitrate=${max}`;
  return sdp.split(/(?=^m=)/m).map(section=>{
    if(!section.startsWith('m=video'))return section;
    const eol=section.includes('\r\n')?'\r\n':'\n';let lines=section.split(/\r?\n/);
    const pts=lines.map(l=>/^a=rtpmap:(\d+) (?:VP8|VP9|H264|H265|AV1)\//i.exec(l)?.[1]).filter(Boolean);
    for(const pt of pts){
      const at=lines.findIndex(l=>l.startsWith(`a=fmtp:${pt} `));
      if(at>=0){if(!lines[at].includes('x-google-start-bitrate'))lines[at]+=';'+extra;}
      else{const map=lines.findIndex(l=>l.startsWith(`a=rtpmap:${pt} `));lines.splice(map+1,0,`a=fmtp:${pt} ${extra}`);}
    }
    return lines.join(eol);
  }).join('');
}
// Codec order for the screen slot. H.264 first: it is the one with hardware encoders, so 60 FPS does not eat the CPU;
// VP9 and AV1 follow (sharper text per bit), VP8 last. Both sides run this on their own transceiver.
// What the person can pick in the screen dialog; only codecs this device can encode are offered.
export const SCREEN_CODECS=[['auto','Сам подберу лучший'],['H265','HEVC (H.265) · нужна видеокарта'],['AV1','AV1 · самый чёткий текст'],['H264','H.264 · быстро и совместимо'],['VP9','VP9 · программный'],['VP8','VP8 · для старых устройств']];
export const SCREEN_CODEC_ORDER=['H265','H264','AV1','VP9','VP8'];
// «Авто» per share: games want the GPU encoders (HEVC, H.264); text gains from AV1 before H.264.
// hardware: {H265: true|false, AV1: true|false} from the encoder probe; a codec known to have no hardware encoder is
// not picked automatically (software HEVC / AV1 at 1080p turns the share into a slideshow).
export const autoScreenCodecs=(priority,hardware={})=>(priority==='detail'?['H265','AV1','H264','VP9','VP8']:['H265','H264','AV1','VP9','VP8']).filter(n=>!(hardware[n]===false&&(n==='H265'||n==='AV1')));
// When the presenter's computer cannot keep up, step the share down instead of showing a slideshow.
// cpuSeconds: how long encoders report a CPU limit; stalledSeconds: how long no frames come out at all.
// Start bitrate of the screen encoder for the chosen quality: «Экономия» must not open with a 3 Mbit/s burst.
export function screenStartBitrate(profile) {
  const kbit=Math.round((profile?.bitrate||5_000_000)/1000);
  return {start:Math.max(600,Math.min(kbit>20000?6000:3000,Math.round(kbit*.4))),min:300,max:Math.max(30000,Math.round(kbit*1.2))};
}
// One step of automatic quality: down when the computer cannot keep up, back up when it has been fine for 20 s.
// Never above what the person chose (wanted), never two steps within 15 s (no saw-tooth).
export function screenAdaptNext(current,wanted,{cpuSeconds=0,stalledSeconds=0,clearSeconds=0,sinceStep=Infinity,codec=''}={}) {
  if(sinceStep<15)return null;
  const down=screenAdaptStep(current,{cpuSeconds,stalledSeconds,codec});
  if(down)return {...down,dir:'down'};
  if(clearSeconds<20||!wanted)return null;
  // Up in the reverse order of going down: resolution first, then frames.
  if(current.height<wanted.height)return {quality:Math.min(wanted.height,SCREEN_HEIGHTS.find(h=>h>current.height)||wanted.height),fps:current.fps,priority:current.priority,reason:'recovered',dir:'up'};   // one rung at a time
  if(current.fps<wanted.fps)return {quality:current.height,fps:current.fps<60?Math.min(60,wanted.fps):wanted.fps,priority:current.priority,reason:'recovered',dir:'up'};
  return null;
}
// Why this codec is on the air — shown under the player and used in tests.
export function screenCodecReason(actual,chosen,priority,hardware={}) {
  const A=String(actual||'').toUpperCase(),nice=n=>n==='H265'?'HEVC':n==='H264'?'H.264':n;if(!A)return '';
  if(chosen&&chosen!=='auto')return A===String(chosen).toUpperCase()?'выбран вручную':`у зрителя нет ${nice(String(chosen).toUpperCase())}`;
  const first=autoScreenCodecs(priority,hardware)[0];
  if(A===first)return hardware[A]===true?'авто, видеокарта':'авто';
  const skipped=['H265','AV1'].filter(n=>hardware[n]===false);
  if(A==='H264'&&skipped.length===2)return 'авто: нет аппаратного HEVC и AV1';
  return `авто: у зрителя нет ${nice(first)}`;
}
export function screenAdaptStep(profile,{cpuSeconds=0,stalledSeconds=0,codec=''}={}) {
  if(stalledSeconds>=4&&codec&&codec.toUpperCase()!=='H264')return {quality:profile.height,fps:profile.fps,priority:profile.priority,codec:'H264',reason:'codec'};
  if(cpuSeconds<6)return null;
  if(profile.fps>30)return {quality:profile.height,fps:profile.fps===120?60:30,priority:profile.priority,reason:'cpu'};
  if(profile.height>480)return {quality:[...SCREEN_HEIGHTS].reverse().find(h=>h<profile.height),fps:profile.fps,priority:profile.priority,reason:'cpu'};   // 4K → 1440p → 1080p → 720p → 480p
  return null;
}
// A window capture of a game in exclusive full screen is often plain black. pixels: RGBA bytes of a small frame.
export function blackFrame(pixels,limit=10){
  if(!pixels||pixels.length<4)return false;
  for(let i=0;i<pixels.length;i+=4)if(pixels[i]>limit||pixels[i+1]>limit||pixels[i+2]>limit)return false;
  return true;
}
// Calls onBlack() once when the picture has been black for blackSeconds. Returns a stop function.
export function watchBlackCapture(track,onBlack,{every=2000,blackSeconds=6,doc=globalThis.document}={}){
  if(!track||!doc)return ()=>{};
  const video=doc.createElement('video');video.muted=true;video.playsInline=true;video.srcObject=new MediaStream([track]);void video.play().catch(()=>{});
  const canvas=doc.createElement('canvas');canvas.width=32;canvas.height=18;const ctx=canvas.getContext('2d',{willReadFrequently:true});
  let black=0,told=false;
  const stop=()=>{clearInterval(timer);video.pause();video.srcObject=null;};
  const timer=setInterval(()=>{
    if(track.readyState!=='live'){stop();return;}
    if(!video.videoWidth||!ctx)return;
    try{ctx.drawImage(video,0,0,32,18);black=blackFrame(ctx.getImageData(0,0,32,18).data)?black+every/1000:0;}catch{return;}
    if(black>=blackSeconds&&!told){told=true;onBlack();}
    if(!black)told=false;
  },every);
  return stop;
}
export function preferScreenCodecs(transceiver,order=SCREEN_CODEC_ORDER) {
  try{
    const caps=(globalThis.RTCRtpReceiver?.getCapabilities?.('video')||globalThis.RTCRtpSender?.getCapabilities?.('video'))?.codecs||[];
    if(!caps.length||!transceiver?.setCodecPreferences)return false;
    const rank=c=>{const name=c.mimeType.split('/')[1].toUpperCase(),i=order.indexOf(name);return i<0?order.length:i;};
    transceiver.setCodecPreferences([...caps].map((c,i)=>[c,i]).sort((a,b)=>rank(a[0])-rank(b[0])||a[1]-b[1]).map(x=>x[0]));
    return true;
  }catch{return false;}
}

export async function createMicrophoneMonitor({stream, addSpeechTransceiver, bitrate, sinkId = '', onLevel = () => {}, signal, initialVolume = .65, routeOutput, registerOutput=()=>()=>{}}) {
  const sender = new RTCPeerConnection({iceServers:[]});
  const receiver = new RTCPeerConnection({iceServers:[]});
  const audio = new Audio();
  const unregisterOutput=registerOutput(audio);
  const pendingSender = [], pendingReceiver = [];
  let context, timer, stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    signal?.removeEventListener('abort', stop);
    clearInterval(timer);
    audio.pause(); audio.srcObject = null;
    unregisterOutput();
    sender.close(); receiver.close();
    stream.getTracks().forEach(track => track.stop());
    context?.close().catch(() => {});
  };
  const checkActive=()=>{if(stopped||signal?.aborted)throw new Error('Проверка отменена');};
  try {
    signal?.addEventListener('abort', stop, {once:true});
    if(signal?.aborted){stop();throw new Error('Проверка отменена');}
    sender.onicecandidate = ({candidate}) => { if (candidate) receiver.remoteDescription ? receiver.addIceCandidate(candidate).catch(() => {}) : pendingReceiver.push(candidate); };
    receiver.onicecandidate = ({candidate}) => { if (candidate) sender.remoteDescription ? sender.addIceCandidate(candidate).catch(() => {}) : pendingSender.push(candidate); };
    receiver.ontrack = ({track}) => { audio.srcObject = new MediaStream([track]); };
    addSpeechTransceiver(sender, stream.getAudioTracks()[0], stream);
    await sender.setLocalDescription(await sender.createOffer());
    await receiver.setRemoteDescription(sender.localDescription);
    await receiver.setLocalDescription(await receiver.createAnswer());
    await sender.setRemoteDescription(receiver.localDescription);
    await Promise.all([...pendingSender.map(c => sender.addIceCandidate(c)), ...pendingReceiver.map(c => receiver.addIceCandidate(c))]);
    const outgoing = sender.getSenders()[0], parameters = outgoing.getParameters();
    if (parameters.encodings?.length) { parameters.encodings[0].maxBitrate = bitrate; await outgoing.setParameters(parameters); }
    checkActive();
    if(routeOutput)await routeOutput(audio);else if (sinkId && audio.setSinkId) await audio.setSinkId(sinkId);
    checkActive();
    audio.volume = initialVolume;
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => { sender.removeEventListener('connectionstatechange', check); reject(new Error('Не удалось запустить локальную проверку WebRTC')); }, 8000);
      function check() {
        if (sender.connectionState === 'connected') { clearTimeout(timeout); sender.removeEventListener('connectionstatechange', check); resolve(); }
        else if (['failed','closed'].includes(sender.connectionState)) { clearTimeout(timeout); sender.removeEventListener('connectionstatechange', check); reject(new Error('Локальная проверка связи прервалась')); }
      }
      sender.addEventListener('connectionstatechange', check); check();
    });
    await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(new Error('Воспроизведение не началось')),5000);audio.play().then(resolve,reject).finally(()=>clearTimeout(timeout));});
    checkActive();context = new AudioContext();
    await context.resume();
    checkActive();
    const source = context.createMediaStreamSource(audio.srcObject), analyser = context.createAnalyser();
    analyser.fftSize = 512; source.connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    timer = setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      onLevel(Math.min(1, Math.sqrt(samples.reduce((sum,x) => sum+x*x,0)/samples.length)/.12));
    }, 60);
    return {stop, audio, sender, receiver};
  } catch (error) { stop(); throw error; }
}

export function filterRoomDirectory(rooms, query = '', filter = 'all') {
  const needle=String(query).normalize('NFKC').trim().toLocaleLowerCase('ru-RU');
  return rooms.filter(room=>(filter==='active'?room.active:filter==='empty'?!room.active:true) && (!needle || `${room.title} ${room.id} ${(room.people||[]).map(person=>`${person.name} ${person.activity?.name||''}`).join(' ')}`.normalize('NFKC').toLocaleLowerCase('ru-RU').includes(needle)));
}
function counted(value,one,few,many){const n=Math.abs(value),last=n%10;return `${value} ${n%100>=11&&n%100<=14?many:last===1?one:last>=2&&last<=4?few:many}`;}
export function createCollaborationFeatures({state, esc, icon, api, auth, showToast, openMicrophone, addSpeechTransceiver, audioBitrateTarget, renderLobby, leaveRoom, handleRoomDeleted, refreshParticipantGrid, captureScreen = null,routeOutput,sendSignal=null,shareImage=null}) {
  let directory = [], directoryError = '', directoryBusy = false, directoryLoaded = false, micClose = null, screenEpoch = 0;
  let screenStream = null, screenBusy = false;
  const remoteScreens = new Map();
  const micOutputs=new Set();
  const screenViews=new Map();
  let stageListener=false;
  const presentation=createScreenPresentation({onChange:()=>{onStageFullscreen();document.dispatchEvent(new Event('fullscreenchange'));},notify:message=>showToast(message,'neutral')});
  function restoreExpanded(){void presentation.exit();}
  function viewFor(id){if(!screenViews.has(id))screenViews.set(id,{watching:id===state.selfId,mini:false});return screenViews.get(id);}
  function releasePlayer(slot){
    if(slot?.classList.contains('screen-expanded'))restoreExpanded();
    const video=slot?.querySelector('video');if(!video)return;
    if(document.pictureInPictureElement===video)document.exitPictureInPicture?.().catch(()=>{});
    if(document.fullscreenElement===slot)document.exitFullscreen?.().catch(()=>{});
    video.pause();video.muted=true;video.srcObject=null;
  }
  const onStageFullscreen=()=>{const slot=document.getElementById('screenStage');const button=slot?.querySelector('[data-screen-fullscreen]');if(button){const active=document.fullscreenElement===slot||slot.classList.contains('screen-expanded');button.textContent=active?'Вернуться в комнату':'На весь экран';button.setAttribute('aria-label',button.textContent);button.setAttribute('aria-pressed',String(active));}};
  const onScreenEscape=event=>{const slot=document.getElementById('screenStage');if(event.key==='Escape'&&slot?.classList.contains('screen-expanded')){restoreExpanded();document.dispatchEvent(new Event('fullscreenchange'));}};
  let sourcePickerClose = null;
  // Last used screen options are remembered on this device (resolution, frame rate, priority, codec).
  const SCREEN_STORE='voxora-screen-options';
  const storedScreen=(()=>{try{return JSON.parse(localStorage.getItem(SCREEN_STORE)||'{}')||{};}catch{return {};}})();
  let screenCodec=SCREEN_CODECS.some(([id])=>id===storedScreen.codec)?storedScreen.codec:'auto';
  // Which codecs this computer encodes on the graphics card (asked once; unknown until answered).
  const hardwareEncoders={};
  (async()=>{try{for(const [name,type] of [['H265','video/H265'],['AV1','video/AV1'],['H264','video/H264']]){
    const info=await navigator.mediaCapabilities?.encodingInfo?.({type:'webrtc',video:{contentType:type,width:1920,height:1080,bitrate:8_000_000,framerate:60}});
    if(info)hardwareEncoders[name]=Boolean(info.supported&&info.powerEfficient);}}catch{}})();
  let screenWanted=null,lastStepAt=0,clearSeconds=0,warnedSoftware='';
  let screenQuality=screenQualityProfile({quality:storedScreen.quality||1080,fps:storedScreen.fps||60,priority:storedScreen.priority||'detail'}),screenVolume=(()=>{try{const v=Number(localStorage.getItem('voxora-screen-volume'));return v>=0&&v<=100&&localStorage.getItem('voxora-screen-volume')!==null?v:80;}catch{return 80;}})(),screenListenMuted=false,nativeAudioStop=null,activitySyncBusy=false,activityPublishError='';

  function modal(className, title, copy, content) {
    const wrap = document.createElement('div'); wrap.className = `modal-bg ${className}-bg`;
    wrap.innerHTML = `<section class="modal feature-modal ${className}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><header><div><span>VEYNELO</span><h3>${esc(title)}</h3><p>${esc(copy)}</p></div><button data-feature-close aria-label="Закрыть"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button></header>${content}</section>`;
    const previousFocus = document.activeElement;
    let afterClose = () => {}, closed = false;
    const close = () => { if (closed) return; closed = true; afterClose(); document.removeEventListener('keydown', onKey); wrap.remove(); if (previousFocus?.isConnected) previousFocus.focus(); };
    const onKey = event => {
      if (event.key === 'Escape') { event.stopImmediatePropagation(); close(); }
      if (event.key === 'Tab') {
        const items = [...wrap.querySelectorAll('button:not(:disabled),input:not(:disabled),select,textarea,[tabindex="0"]')].filter(el => el.getClientRects().length);
        if (!items.length) return;
        if (event.shiftKey && document.activeElement === items[0]) { event.preventDefault(); items.at(-1).focus(); }
        else if (!event.shiftKey && document.activeElement === items.at(-1)) { event.preventDefault(); items[0].focus(); }
      }
    };
    wrap.querySelector('[data-feature-close]').onclick = close;
    wrap.addEventListener('mousedown', event => { if (event.target === wrap) close(); });
    document.body.append(wrap); document.addEventListener('keydown', onKey, true);
    // Capture-phase removal must match registration.
    afterClose = () => document.removeEventListener('keydown', onKey, true);
    wrap.querySelector('[data-feature-close]').focus();
    return {wrap, close, setCleanup(fn) { afterClose = () => { document.removeEventListener('keydown', onKey, true); fn(); }; }};
  }

  function openMicCheck() {
    micClose?.();
    const view = modal('mic-listen-modal', 'Проверка микрофона', 'Сравнение обработки и локальное прослушивание через Opus.', `
      <div class="feature-body"><details><summary>Непрерывное прослушивание через Opus</summary><div class="feature-notice">Надень наушники, чтобы не получить эхо. Проверка не отправляет звук участникам и не меняет mute в комнате. Качество реальной сети здесь не моделируется.</div>
      <div class="mic-listen-status" role="status">Нажми «Слушать себя» и говори обычным голосом.</div><div class="mic-listen-meter"><i></i></div>
      <label class="feature-field">Громкость прослушивания <input id="micListenVolume" type="range" min="0" max="100" value="65"></label>
      <button id="micListenStart" class="primary compact-primary">Слушать себя</button><small class="feature-footnote">Остановится при закрытии окна или через 2 минуты. После смены устройства или обработки запусти проверку заново.</small></details></div>`);
    micClose = view.close;
    let monitor = null, pendingStream = null, epoch = 0, timeout, controller;
    const button = view.wrap.querySelector('#micListenStart'), status = view.wrap.querySelector('.mic-listen-status');
    const stop = () => { epoch++; controller?.abort(); clearTimeout(timeout); monitor?.stop(); pendingStream?.getTracks().forEach(t=>t.stop()); pendingStream=null; monitor=null; button.disabled=false; button.textContent='Слушать себя'; view.wrap.querySelector('.mic-listen-meter i').style.width='0%'; };
    const closeComparison = mountMicComparison(view.wrap.querySelector('.feature-body'), {openMicrophone, routeOutput, processingEnabled: () => state.noiseSuppression, registerOutput: audio => { micOutputs.add(audio); return () => micOutputs.delete(audio); }});
    view.setCleanup(() => { closeComparison(); stop(); if (micClose===view.close) micClose=null; });
    button.onclick = async () => {
      if (monitor) { stop(); status.textContent='Прослушивание остановлено.'; return; }
      const operation = ++epoch; button.disabled=true; status.textContent='Подключаем микрофон и локальный Opus…';
      controller=new AbortController();
      try {
        const stream = await openMicrophone(undefined, {signal:controller.signal});
        if (operation!==epoch) { stream.getTracks().forEach(track=>track.stop()); return; }
        pendingStream = stream;
        stream.getAudioTracks()[0]?.addEventListener('ended',()=>{if(operation===epoch){stop();status.textContent='Микрофон отключён. Выбери устройство и запусти проверку снова.';}},{once:true});
        const next = await createMicrophoneMonitor({stream, addSpeechTransceiver, bitrate:audioBitrateTarget(), sinkId:state.selectedOutput, signal:controller.signal,
          routeOutput,registerOutput:audio=>{micOutputs.add(audio);return()=>micOutputs.delete(audio);},
          onLevel:level => { if (view.wrap.isConnected) view.wrap.querySelector('.mic-listen-meter i').style.width=`${Math.round(level*100)}%`; }});
        if (operation!==epoch) { next.stop(); return; }
        monitor=next; monitor.audio.volume=Number(view.wrap.querySelector('#micListenVolume').value)/100;
        status.textContent='Слышишь свой голос после обработки и Opus. Небольшая задержка при проверке — нормальна.';
        button.disabled=false; button.textContent='Остановить прослушивание';
        timeout=setTimeout(() => { stop(); status.textContent='Проверка завершена через 2 минуты.'; },120000);
      } catch(error) { if(operation===epoch) { stop(); status.textContent=error?.message || 'Не удалось открыть микрофон'; } }
    };
    view.wrap.querySelector('#micListenVolume').oninput=event=>{ if(monitor)monitor.audio.volume=Number(event.target.value)/100; };
  }

  let directoryQuery='',directoryFilter='all',lobbyDirectoryQuery='',lobbyDirectoryFilter='all';
  // Favourite rooms: a star on the card, kept on this device, listed first in their group.
  // Room folders: kept on this device; a room is in one folder at most.
  const FOLDER_STORE='voxora-room-folders';
  let folders=(()=>{try{const v=JSON.parse(localStorage.getItem(FOLDER_STORE)||'[]');return Array.isArray(v)?v.slice(0,30).map(x=>({id:String(x.id||'').slice(0,24),name:String(x.name||'Папка').slice(0,32),collapsed:Boolean(x.collapsed),rooms:Array.isArray(x.rooms)?x.rooms.map(String).slice(0,200):[]})).filter(x=>x.id):[];}catch{return [];}})();
  const saveFolders=()=>{try{localStorage.setItem(FOLDER_STORE,JSON.stringify(folders));}catch{}paintLobbyDirectory?.();};
  const folderOf=roomId=>folders.find(folder=>folder.rooms.includes(roomId))||null;
  const cleanFolderName=value=>String(value||'').replace(/[<>\u0000-\u001f]/g,'').replace(/\s+/g,' ').trim().slice(0,32);
  function createFolder(name){const clean=cleanFolderName(name);if(!clean)return null;if(folders.length>=30){showToast('Не больше 30 папок','warn');return null;}const folder={id:'f'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),name:clean,collapsed:false,rooms:[]};folders.push(folder);saveFolders();return folder;}
  function moveToFolder(roomId,folderId){for(const folder of folders)folder.rooms=folder.rooms.filter(id=>id!==roomId);const target=folders.find(folder=>folder.id===folderId);if(target){target.rooms.push(roomId);target.collapsed=false;}saveFolders();}
  // A small menu: pick a folder for a room, or type a name for a new one (there is no window.prompt in the desktop app).
  function folderMenu(anchor,{roomId='',rename=null}={}){
    document.querySelector('.chat-menu')?.remove();
    const menu=document.createElement('div');menu.className='chat-menu folder-menu';menu.setAttribute('role','menu');
    const current=roomId?folderOf(roomId):null;
    const field='<form class="folder-menu-new"><input maxlength="32" placeholder="'+(rename?'Новое название':'Новая папка…')+'" aria-label="'+(rename?'Новое название папки':'Название новой папки')+'" value="'+esc(rename?rename.name:'')+'"><button type="submit">'+(rename?'Сохранить':'Создать')+'</button></form>';
    menu.innerHTML=rename?field:folders.map(folder=>'<button type="button" role="menuitemradio" aria-checked="'+(current?.id===folder.id)+'" data-folder-pick="'+esc(folder.id)+'">'+icon('folder')+'<span>'+esc(folder.name)+'</span>'+(current?.id===folder.id?'<i><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,8.5l3.2,3L13,4.5></path></svg></i>':'')+'</button>').join('')+(current?'<button type="button" role="menuitem" data-folder-pick="">'+icon('trash')+'<span>Убрать из папки</span></button>':'')+field;
    document.body.append(menu);
    const r=anchor.getBoundingClientRect(),w=menu.offsetWidth,h=menu.offsetHeight;
    menu.style.left=Math.max(8,Math.min(innerWidth-w-8,r.left))+'px';menu.style.top=(r.bottom+h+8>innerHeight?Math.max(8,r.top-h-4):r.bottom+4)+'px';
    const shut=()=>{menu.remove();document.removeEventListener('pointerdown',away,true);document.removeEventListener('keydown',onKey,true);window.removeEventListener('resize',shut);};
    const away=e=>{if(!menu.contains(e.target))shut();},onKey=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();shut();anchor.focus?.();}};
    document.addEventListener('pointerdown',away,true);document.addEventListener('keydown',onKey,true);window.addEventListener('resize',shut);
    menu.onclick=e=>{const pick=e.target.closest('[data-folder-pick]');if(!pick)return;moveToFolder(roomId,pick.dataset.folderPick);shut();};
    const form=menu.querySelector('form'),input=form.querySelector('input');
    form.onsubmit=e=>{e.preventDefault();const name=cleanFolderName(input.value);if(!name)return input.focus();
      if(rename){rename.name=name;saveFolders();}else{const folder=createFolder(name);if(folder&&roomId)moveToFolder(roomId,folder.id);}
      shut();};
    (rename||!folders.length?input:menu.querySelector('button')).focus();if(rename)input.select();
  }
  const SORT_STORE='voxora-lobby-sort';
  let lobbySort=(()=>{try{const v=localStorage.getItem(SORT_STORE);return ['name','people'].includes(v)?v:'default';}catch{return 'default';}})();
  const roomOrder=(x,y)=>Number(favourites.has(y.id))-Number(favourites.has(x.id))||(lobbySort==='name'?String(x.title||x.id).localeCompare(String(y.title||y.id),'ru',{sensitivity:'base',numeric:true}):lobbySort==='people'?(y.participants||0)-(x.participants||0):0);
  const FAV_STORE='voxora-fav-rooms';
  const favourites=new Set((()=>{try{const v=JSON.parse(localStorage.getItem(FAV_STORE)||'[]');return Array.isArray(v)?v.slice(0,200).map(String):[];}catch{return [];}})());
  function toggleFavourite(id){favourites.has(id)?favourites.delete(id):favourites.add(id);try{localStorage.setItem(FAV_STORE,JSON.stringify([...favourites]));}catch{}paintLobbyDirectory?.();paintDirectory?.();}
  function directoryMarkup(compact = false) {
    if (!directoryLoaded && !directoryError) return `<div class="directory-empty directory-loading" role="status"><b>Загружаем комнаты</b><span>Получаем список с этого сервера.</span><div class="directory-skeleton" aria-hidden="true"><i></i><i></i><i></i></div></div>`;
    if (directoryError) return `<div class="directory-empty is-error" role="status">${emptyMark('refresh-cw')}<b>Каталог недоступен</b><span>${esc(directoryError)}</span><button type="button" data-directory-retry>Повторить</button></div>`;
    const rooms = filterRoomDirectory(directory,compact?lobbyDirectoryQuery:directoryQuery,compact?lobbyDirectoryFilter:directoryFilter);
    if (!rooms.length) return directory.length
      ? `<div class="directory-empty">${emptyMark('search')}<b>Ничего не найдено</b><span>Измени запрос или сбрось фильтры каталога.</span><button type="button" data-directory-reset>Сбросить фильтры</button></div>`
      : `<div class="directory-empty">${emptyMark('sparkles')}<b>Комнат пока нет</b><span>Создай первую и отправь друзьям ссылку из кнопки «Пригласить» — им не нужно ничего настраивать.</span><button type="button" data-directory-create>Создать первую комнату</button></div>`;
    const roomCard=room=>{
        const current=state.phase==='room'&&state.roomId===room.id,full=room.participants>=room.maxParticipants;
        const status=current?'Ты здесь':room.closed?'Вход закрыт':full?'Заполнена':room.protected?'Нужен пароль':room.active?'Присоединиться':'Открыть комнату';
        const people=Array.isArray(room.people)?room.people:[];
        return `<button type="button" draggable="${compact?'true':'false'}" data-directory-room="${esc(room.id)}" style="${roomTileStyle(room)}" class="directory-room ${room.active?'is-active':''} ${current?'is-current':''} ${state.lobbySelectedRoom?.id===room.id?'is-selected':''}" ${state.phase==='joining'||!current&&(room.closed||full)?'disabled':''}><span class="directory-emblem is-tile">${roomTile(room,{size:'m',active:room.active,lock:room.protected})}</span><span class="directory-room-info"><b>${esc(room.title)}</b>${room.topic?`<em class="directory-topic" title="${esc(room.topic)}">${esc(room.topic)}</em>`:''}<span class="directory-fav ${favourites.has(room.id)?'is-on':''}" role="button" tabindex="0" data-directory-fav="${esc(room.id)}" aria-pressed="${favourites.has(room.id)}" aria-label="${favourites.has(room.id)?'Убрать из избранного':'В избранное'}" title="${favourites.has(room.id)?'Убрать из избранного':'В избранное — комната будет первой в списке'}">${favourites.has(room.id)?'★':'☆'}</span>${compact?`<span class="directory-fav directory-folder-pick ${folderOf(room.id)?'is-on':''}" role="button" tabindex="0" data-directory-folder="${esc(room.id)}" aria-haspopup="menu" aria-label="Папка комнаты" title="${folderOf(room.id)?'В папке «'+esc(folderOf(room.id).name)+'» — изменить':'Положить в папку'}">${icon('folder')}</span>`:''}<small># ${esc(room.id)}</small>${people.length?`<span class="directory-people">${people.map(person=>`<span class="${person.speaking?'is-speaking':''}" title="${esc(person.speaking?'Говорит':person.activity?.name||'В голосовой комнате')}"><i></i>${esc(person.name)}${person.activity?.enabled?` <em>${esc(person.activity.name)}</em>`:''}</span>`).join('')}</span>`:room.protected&&room.active?'<span class="directory-private">Участники скрыты до входа по паролю</span>':''}</span><span class="directory-room-meta"><b>${room.participants}<small> / ${room.maxParticipants}</small></b><small>${status}</small></span>${directoryFoot(room,people)}</button>`;
    };
    // Folders (lobby only, and not while searching): a folder is a header that folds, its rooms leave the common groups.
    const useFolders=compact&&folders.length&&!String(lobbyDirectoryQuery).trim();
    const inFolder=new Set(useFolders?folders.flatMap(folder=>folder.rooms):[]);
    const folderBlocks=useFolders?folders.map(folder=>{
      const own=rooms.filter(room=>folder.rooms.includes(room.id)).sort(roomOrder);
      return `<div class="directory-group directory-folder ${folder.collapsed?'is-collapsed':''}" data-folder="${esc(folder.id)}"><h4 class="directory-folder-head"><button type="button" class="directory-folder-toggle" data-folder-toggle="${esc(folder.id)}" aria-expanded="${!folder.collapsed}">${icon('chevron')}${icon('folder')}<b>${esc(folder.name)}</b><span>${own.length}</span></button><button type="button" class="directory-folder-tool" data-folder-rename="${esc(folder.id)}" aria-label="Переименовать папку" title="Переименовать">${icon('edit')}</button><button type="button" class="directory-folder-tool" data-folder-delete="${esc(folder.id)}" aria-label="Убрать папку (комнаты останутся)" title="Убрать папку — комнаты останутся в общем списке">${icon('trash')}</button></h4>${folder.collapsed?'':own.length?own.map(roomCard).join(''):'<p class="directory-folder-empty">Пусто. Перетащи сюда комнату или нажми значок папки на её карточке.</p>'}</div>`;
    }).join(''):'';
    return folderBlocks+[true,false].map(active => {
      const group=rooms.filter(room=>room.active===active&&!inFolder.has(room.id)).sort(roomOrder);
      return group.length ? `<div class="directory-group" data-folder-out><h4>${active?'Сейчас общаются':'Готовы к разговору'} <span>${group.length}</span></h4>${group.map(roomCard).join('')}</div>` : '';
    }).join('');
  }
  let roomSwitchClose=null;
  function prepareRoomEntry(room) {
    state.roomId=room.id; state.roomTitle=room.title; state.roomPassword='';state.error='';state.lobbySelectedRoom={...room};state.lobbyRoomIntent='join';state.lobbyConnectOpen=true; renderLobby();
    if(room.protected){ const input=document.getElementById('password'); input?.closest('details')?.setAttribute('open',''); input?.focus(); }
    else document.getElementById(state.name?'join':'name')?.focus();
  }
  function confirmRoomSwitch(room,closeDirectory) {
    if(roomSwitchClose)return;
    const sourceId=state.roomId,session=state.selfId;
    const sameSession=()=>state.phase==='room'&&state.roomId===sourceId&&state.selfId===session;
    const fromCatalogue=Boolean(document.querySelector('.room-directory-modal'));
    closeDirectory();
    const sharing=state.participants.get(session)?.screenSharing;
    const view=modal('room-switch-modal','Перейти в другую комнату?','Текущий разговор продолжается, пока ты не подтвердишь переход.',`<div class="feature-body"><div class="room-switch-route"><div><small>Сейчас</small><strong>${esc(state.roomTitle||sourceId)}</strong></div><span aria-hidden="true"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M8,3v10M4,9l4,4l4,-4></path></svg></span><div><small>Перейти в</small><strong>${esc(room.title)}</strong><span># ${esc(room.id)}</span></div></div><p class="room-switch-note">После выхода откроется форма входа${room.protected?' с паролем':''}. ${sharing?'Твоя трансляция остановится. ':''}История текущего чата не переносится${state.chatDraft?' — несохранённый текст будет сброшен':''}.</p><p data-switch-status role="status" aria-live="polite"></p><div class="room-switch-actions"><button type="button" data-switch-cancel class="secondary-button">Остаться</button><button type="button" data-switch-confirm class="primary compact-primary">Выйти и продолжить</button></div></div>`);
    let cancelled=false,committed=false,returnCatalogue=true,busy=false,controller,timer;
    const dismiss=(restore=true)=>{returnCatalogue=restore;view.close();};
    roomSwitchClose=dismiss;
    view.setCleanup(()=>{
      cancelled=true;clearTimeout(timer);controller?.abort();if(roomSwitchClose===dismiss)roomSwitchClose=null;
      if(!committed&&returnCatalogue&&fromCatalogue)queueMicrotask(()=>{
        if(!sameSession()||document.querySelector('.modal-bg'))return;
        openDirectory(true);
        [...document.querySelectorAll('.room-directory-modal [data-directory-room]')].find(button=>button.dataset.directoryRoom===room.id)?.focus();
      });
    });
    const button=view.wrap.querySelector('[data-switch-confirm]'),status=view.wrap.querySelector('[data-switch-status]');
    view.wrap.querySelector('[data-switch-cancel]').onclick=()=>dismiss();
    button.onclick=async()=>{
      if(busy||!sameSession())return;
      busy=true;button.disabled=true;button.textContent='Проверяем комнату…';status.textContent='Проверяем доступность. Ты всё ещё в текущем разговоре.';
      controller=new AbortController();timer=setTimeout(()=>controller.abort(),6000);
      try{
        const response=await fetch('/api/rooms',{cache:'no-store',signal:controller.signal});
        if(!response.ok)throw Error('Не удалось проверить комнату. Попробуй ещё раз.');
        const data=await response.json();
        if(cancelled||!sameSession())return;
        const target=data.rooms?.find(item=>item.id===room.id);
        if(!target)throw Error('Комната удалена или скрыта из каталога. Ты остался в текущем разговоре.');
        if(target.closed)throw Error('Вход в эту комнату уже закрыт. Ты остался в текущем разговоре.');
        if(target.participants>=target.maxParticipants)throw Error('В этой комнате больше нет свободных мест. Ты остался в текущем разговоре.');
        committed=true;view.close();
        await leaveRoom();
        if(state.phase==='lobby'&&!state.selfId)prepareRoomEntry(target);
      }catch(error){
        if(!cancelled&&sameSession())status.textContent=error.name==='AbortError'?'Сервер не ответил вовремя. Текущий разговор продолжается. Попробуй ещё раз.':error.message||'Нет связи с каталогом. Текущий разговор продолжается.';
      }finally{
        clearTimeout(timer);busy=false;if(!cancelled){button.disabled=false;button.textContent='Выйти и продолжить';}
      }
    };
    view.wrap.querySelector('[data-switch-cancel]').focus();
  }
  function selectRoom(id, close = () => {}) {
    if(state.phase==='joining')return;
    const room=directory.find(item=>item.id===id); if(!room)return;
    if (state.phase==='room') {
      if(state.roomId===id){ close(); return; }
      confirmRoomSwitch(room,close);return;
    }
    close();prepareRoomEntry(room);
  }
  function bindDirectory(root, close) {
    root.querySelectorAll('[data-directory-room]').forEach(button=>button.onclick=event=>{if(event.target.closest('[data-directory-fav],[data-directory-folder]'))return;selectRoom(button.dataset.directoryRoom,close);});
    root.querySelectorAll('[data-directory-folder]').forEach(pick=>{const openMenu=event=>{event.preventDefault();event.stopPropagation();folderMenu(pick,{roomId:pick.dataset.directoryFolder});};pick.onclick=openMenu;pick.onkeydown=event=>{if(event.key==='Enter'||event.key===' ')openMenu(event);};});
    root.querySelectorAll('[data-folder-toggle]').forEach(button=>button.onclick=()=>{const folder=folders.find(x=>x.id===button.dataset.folderToggle);if(folder){folder.collapsed=!folder.collapsed;saveFolders();}});
    root.querySelectorAll('[data-folder-rename]').forEach(button=>button.onclick=()=>{const folder=folders.find(x=>x.id===button.dataset.folderRename);if(folder)folderMenu(button,{rename:folder});});
    root.querySelectorAll('[data-folder-delete]').forEach(button=>button.onclick=()=>{folders=folders.filter(x=>x.id!==button.dataset.folderDelete);saveFolders();showToast('Папка убрана — комнаты остались в общем списке','good');});
    // Drag a room card onto a folder header (or onto a common group to take it out of its folder).
    root.querySelectorAll('[data-directory-room][draggable=true]').forEach(cardEl=>{cardEl.ondragstart=event=>{event.dataTransfer.setData('text/voxora-room',cardEl.dataset.directoryRoom);event.dataTransfer.effectAllowed='move';root.classList.add('is-room-drag');};cardEl.ondragend=()=>{root.classList.remove('is-room-drag');root.querySelectorAll('.is-drop-target').forEach(x=>x.classList.remove('is-drop-target'));};});
    root.querySelectorAll('[data-folder],[data-folder-out]').forEach(zone=>{
      zone.ondragover=event=>{if(![...event.dataTransfer.types].includes('text/voxora-room'))return;event.preventDefault();event.dataTransfer.dropEffect='move';zone.classList.add('is-drop-target');};
      zone.ondragleave=event=>{if(!zone.contains(event.relatedTarget))zone.classList.remove('is-drop-target');};
      zone.ondrop=event=>{const roomId=event.dataTransfer.getData('text/voxora-room');if(!roomId)return;event.preventDefault();moveToFolder(roomId,zone.dataset.folder||'');};
    });
    root.querySelectorAll('[data-directory-fav]').forEach(star=>{const flip=event=>{event.preventDefault();event.stopPropagation();toggleFavourite(star.dataset.directoryFav);};star.onclick=flip;star.onkeydown=event=>{if(event.key==='Enter'||event.key===' ')flip(event);};});
    root.querySelectorAll('[data-directory-create]').forEach(button=>button.onclick=()=>{close?.();document.getElementById('newRoomRail')?.click();setTimeout(()=>{document.scrollingElement?.scrollTo({top:0,left:0});document.getElementById('name')?.focus({preventScroll:true});},0);});
    root.querySelectorAll('[data-directory-reset]').forEach(button=>button.onclick=()=>{if(root.closest('.lobby-discovery-panel')){lobbyDirectoryQuery='';lobbyDirectoryFilter='all';const search=document.querySelector('[data-lobby-directory-search]');if(search)search.value='';paintLobbyDirectory();return;}directoryQuery='';directoryFilter='all';const search=root.closest('.room-directory-modal')?.querySelector('[data-directory-search]');if(search)search.value='';paintDirectory();});
    root.querySelectorAll('[data-directory-retry]').forEach(button=>button.onclick=async()=>{button.disabled=true;try{await refreshDirectory();}finally{if(button.isConnected)button.disabled=false;}});
  }
  function paintInlineDirectory(){
    const inline=document.getElementById('inlineServerRooms');
    if(inline){const markup=directoryError?'<p>Нет связи с каталогом</p>':directory.map(room=>`<button type="button" data-directory-room="${esc(room.id)}" ${room.closed||room.participants>=room.maxParticipants?'disabled':''} class="${room.id===state.roomId?'current':''}"><span class="inline-room-tile">${roomTile(room,{size:'s',active:room.participants>0,lock:room.protected})}</span><span><b>${esc(room.title)}</b><small>${room.participants?`${room.participants} в разговоре`:'Пока пусто'}</small></span></button>`).join('');if(inline.innerHTML!==markup){inline.innerHTML=markup;bindDirectory(inline);}}
  }
  async function refreshDirectory() {
    if(directoryBusy)return; directoryBusy=true;
    try { paintDirectoryControls(); } catch(error) { console.error('directory controls', error); }
    try {
      const response=await fetch('/api/rooms',{cache:'no-store',signal:AbortSignal.timeout(6000)});
      if(!response.ok)throw new Error('Каталог комнат недоступен');
      const data=await response.json(); directory=Array.isArray(data.rooms)?data.rooms:[]; directoryError='';directoryLoaded=true;
    } catch(error){ directoryError=error?.name==='TimeoutError'?'Сервер не ответил. Попробуй обновить каталог.':'Не удалось загрузить комнаты. Проверь соединение.'; }
    finally {directoryBusy=false;try{paintInlineDirectory();}catch(error){console.error('inline directory', error);}}
    paintDirectoryControls();
    const small=document.getElementById('serverRoomDirectory');
    if(small){
      const markup=directoryMarkup(true);
      if(small.innerHTML!==markup){
        const focused=document.activeElement?.dataset?.directoryRoom;
        const scroll=small.scrollTop;
        const first=Boolean(small.querySelector('.directory-loading'));
        small.innerHTML=markup;bindDirectory(small);small.scrollTop=scroll;
        // Cards arrive in a short cascade only when they replace the loading state, never on refreshes.
        if(first)animateArrival(small.querySelectorAll('.directory-room'),{stagger:45});
        if(focused)[...small.querySelectorAll('[data-directory-room]')].find(button=>button.dataset.directoryRoom===focused)?.focus({preventScroll:true});
      }
    }
    const summary=document.querySelector('[data-directory-summary]');
    if(summary)summary.textContent=directoryError?'Нет связи с каталогом':directory.length?`${directory.length} на сервере · ${directory.reduce((sum,room)=>sum+room.participants,0)} в разговоре`:'Сервер готов к новой комнате';
    paintDirectory();
  }
  function paintDirectory(){
    const wrap=document.querySelector('.room-directory-modal');if(!wrap)return;
    const list=wrap.querySelector('[data-directory-list]');
    // Keep focused room buttons during unchanged background refreshes.
    const markup=directoryMarkup();if(list.innerHTML!==markup){const focused=document.activeElement?.dataset?.directoryRoom;list.innerHTML=markup;bindDirectory(list,()=>wrap.querySelector('[data-feature-close]').click());if(focused)[...list.querySelectorAll('[data-directory-room]')].find(button=>button.dataset.directoryRoom===focused)?.focus();}
    wrap.querySelector('[data-directory-count]').textContent=`${counted(directory.length,'комната','комнаты','комнат')} · ${counted(directory.reduce((sum,room)=>sum+room.participants,0),'участник','участника','участников')}`;
    wrap.querySelectorAll('[data-directory-filter]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.directoryFilter===directoryFilter)));
  }
  function openDirectory(preserveFilters=false) {
    if(document.querySelector('.room-directory-modal'))return;
    if(preserveFilters!==true){directoryQuery='';directoryFilter='all';}
    const owner=state.phase==='room'&&state.selfId===state.roomOwnerId;
    const view=modal('room-directory-modal','Каталог комнат','Все открытые для каталога комнаты этого сервера.',`<div class="feature-body"><div class="directory-toolbar"><label class="directory-search">${icon('search')}<input data-directory-search type="search" placeholder="Комната, участник или игра" aria-label="Поиск комнат" autocomplete="off"></label><button data-directory-refresh class="secondary-button" aria-label="Обновить комнаты">${icon('refresh')}</button></div><div class="directory-filters" role="group" aria-label="Показать комнаты"><button data-directory-filter="all" aria-pressed="true">Все</button><button data-directory-filter="active" aria-pressed="false">Активные</button><button data-directory-filter="empty" aria-pressed="false">Пустые</button></div><p class="directory-count" data-directory-count role="status"></p><div data-directory-list>${directoryMarkup()}</div><footer class="directory-footer"><span>Обновляется каждые 15 секунд.<br>Скрытые комнаты доступны по ссылке.</span>${owner?'<button data-delete-current-room class="room-delete-link">Удалить текущую комнату</button>':'<span>Удаление — в настройках комнаты,<br>только для её хозяина.</span>'}</footer></div>`);
    view.wrap.querySelector('[data-directory-search]').value=directoryQuery;
    paintDirectory();bindDirectory(view.wrap,view.close);
    view.wrap.querySelector('[data-directory-search]').oninput=event=>{directoryQuery=event.target.value;paintDirectory();};
    view.wrap.querySelectorAll('[data-directory-filter]').forEach(button=>button.onclick=()=>{directoryFilter=button.dataset.directoryFilter;paintDirectory();});
    view.wrap.querySelector('[data-delete-current-room]')?.addEventListener('click',()=>{view.close();openDeleteRoom();});
    view.wrap.querySelector('[data-directory-refresh]').onclick=async event=>{const button=event.currentTarget;button.disabled=true;try{await refreshDirectory();}finally{button.disabled=false;}};
    const interval=setInterval(()=>{if(!document.hidden)refreshDirectory();},15000); view.setCleanup(()=>clearInterval(interval)); refreshDirectory();
  }
  function openDeleteRoom(){
    if(state.phase!=='room'||state.selfId!==state.roomOwnerId)return showToast('Удалить комнату может только хозяин','warn');
    const roomId=state.roomId,session=state.selfId;
    const view=modal('room-delete-modal','Удалить комнату?',state.roomTitle||roomId,`<form class="feature-body" data-delete-form><div class="delete-room-warning">${icon('trash')}<div><b>Все участники будут отключены</b><p>Комната исчезнет из каталога. Чат и трансляции завершатся. Настройки и загруженные звуки останутся в архиве администратора сервера.</p></div></div><label class="feature-field">Введи адрес для подтверждения: <strong>${esc(roomId)}</strong><input data-delete-confirm autocomplete="off" spellcheck="false" aria-label="Адрес удаляемой комнаты" placeholder="${esc(roomId)}"></label><p data-delete-error role="alert"></p><div class="delete-room-actions"><button type="button" data-delete-cancel class="secondary-button">Оставить комнату</button><button type="submit" data-delete-submit class="danger-button" disabled>Удалить комнату</button></div></form>`);
    const input=view.wrap.querySelector('[data-delete-confirm]'),button=view.wrap.querySelector('[data-delete-submit]');
    let busy=false;
    input.oninput=()=>{button.disabled=busy||input.value!==roomId;};
    view.wrap.querySelector('[data-delete-cancel]').onclick=view.close;
    view.wrap.querySelector('[data-delete-form]').onsubmit=async event=>{
      event.preventDefault();if(busy||input.value!==roomId)return;
      if(state.selfId!==session||state.roomId!==roomId){view.close();return;}
      busy=true;button.disabled=true;button.textContent='Удаляем…';
      try{await api('/api/room/delete',{...auth(),confirmRoomId:input.value});view.close();handleRoomDeleted?.({roomId});await refreshDirectory();}
      catch(error){if(view.wrap.isConnected){view.wrap.querySelector('[data-delete-error]').textContent=error.message;busy=false;button.disabled=input.value!==roomId;button.textContent='Удалить комнату';}}
    };
    input.focus();
  }
  function mountLobby() {
    const discovery=document.querySelector('.lobby-discovery-panel');
    if(discovery)discovery.innerHTML=`<div class="server-directory-head"><div><h2>Комнаты сервера</h2><p data-directory-summary>${!directoryLoaded&&!directoryError?'Смотрим, где сейчас разговаривают':directory.length?`${directory.length} на сервере · ${directory.reduce((sum,room)=>sum+room.participants,0)} в разговоре`:'Сервер готов к новой комнате'}</p></div><button data-open-directory aria-label="Все комнаты сервера">Все комнаты ${icon('arrow')}</button></div><div id="serverRoomDirectory">${directoryMarkup(true)}</div>`;
    attachRoomPreview(document.getElementById('serverRoomDirectory'),{esc});
    const card=document.getElementById('lobbyConnectCard');
    if(!state.lobbySelectedRoom)card?.querySelector('.advanced')?.insertAdjacentHTML('beforeend',`<label class="directory-visibility"><input id="newRoomListed" type="checkbox" ${state.roomListed?'checked':''}> Показывать новую комнату в каталоге сервера</label><small class="feature-footnote">Для существующей комнаты видимость меняет только её хозяин в настройках.</small>`);
    document.getElementById('newRoomListed')?.addEventListener('change',event=>{state.roomListed=event.target.checked;});
    const privacy=card?.querySelector('.v55-encryption'); if(privacy&&!state.lobbySelectedRoom&&state.lobbyRoomIntent==='create')privacy.insertAdjacentHTML('beforebegin','<small class="feature-footnote">Видимость новой комнаты задаётся в разделе «Пароль и видимость».</small>');
    document.querySelectorAll('[data-open-directory]').forEach(button=>button.onclick=openDirectory);
    if(discovery)bindDirectory(discovery);
    if(discovery){
      const toolbar=document.createElement('div');toolbar.className='product-directory-tools';
      toolbar.innerHTML=`<label class="product-directory-search">${icon('search')}<input type="search" data-lobby-directory-search placeholder="Комната, участник или игра — нажми /" aria-label="Комната, участник или игра" aria-keyshortcuts="/" title="«/» — сюда, стрелки — по комнатам, Enter — войти" autocomplete="off"></label><div class="product-directory-controls"><div class="directory-filters" role="group" aria-label="Фильтр комнат">${[['all','Все'],['active','Сейчас общаются'],['empty','Пустые']].map(([value,label])=>`<button type="button" data-lobby-directory-filter="${value}" aria-pressed="${lobbyDirectoryFilter===value}">${label}<span data-filter-count="${value}"></span></button>`).join('')}</div><select class="directory-sort" data-lobby-directory-sort aria-label="Порядок комнат" title="Порядок комнат (избранные всегда первыми)"><option value="default">Как на сервере</option><option value="name">По названию</option><option value="people">По числу людей</option></select><button type="button" class="directory-refresh directory-folder-new" data-lobby-folder-new aria-label="Новая папка комнат" title="Новая папка: сгруппировать комнаты в списке">${icon('folder')}<span>Папка</span></button><button type="button" class="directory-refresh" data-lobby-directory-refresh aria-label="Обновить каталог">${icon('refresh')}<span>Обновить</span></button></div><p data-lobby-directory-result role="status" aria-live="polite"></p>`;
      discovery.querySelector('.server-directory-head')?.after(toolbar);
      const search=toolbar.querySelector('input');search.value=lobbyDirectoryQuery;
      search.addEventListener('input',()=>{lobbyDirectoryQuery=search.value;paintLobbyDirectory();});
      toolbar.querySelectorAll('[data-lobby-directory-filter]').forEach(button=>button.onclick=()=>{lobbyDirectoryFilter=button.dataset.lobbyDirectoryFilter;paintLobbyDirectory();});
      toolbar.querySelector('[data-lobby-directory-refresh]').onclick=refreshDirectory;
      toolbar.querySelector('[data-lobby-folder-new]').onclick=event=>folderMenu(event.currentTarget,{});
      const sort=toolbar.querySelector('[data-lobby-directory-sort]');sort.value=lobbySort;sort.onchange=()=>{lobbySort=['name','people'].includes(sort.value)?sort.value:'default';try{localStorage.setItem(SORT_STORE,lobbySort);}catch{}paintLobbyDirectory();};
    }
    paintDirectoryControls();
    document.getElementById('testMic')?.addEventListener('click',openMicCheck);
    refreshDirectory();
  }
  function paintDirectoryControls(){
    const root=document.querySelector('.lobby-discovery-panel');if(!root)return;
    root.querySelector('#serverRoomDirectory')?.setAttribute('aria-busy',String(directoryBusy));
    const refresh=root.querySelector('[data-lobby-directory-refresh]');if(refresh){refresh.disabled=directoryBusy||state.phase==='joining';refresh.setAttribute('aria-label',directoryBusy?'Обновляем каталог':'Обновить каталог');}
    root.querySelectorAll('[data-lobby-directory-filter]').forEach(button=>{const filter=button.dataset.lobbyDirectoryFilter;button.setAttribute('aria-pressed',String(filter===lobbyDirectoryFilter));button.querySelector('[data-filter-count]').textContent=directoryLoaded?String(filterRoomDirectory(directory,'',filter).length):'—';});
    const result=root.querySelector('[data-lobby-directory-result]');
    if(result)result.textContent=directoryError?'Не удалось обновить список':!directoryLoaded?'Получаем комнаты…':`Показано ${filterRoomDirectory(directory,lobbyDirectoryQuery,lobbyDirectoryFilter).length} из ${directory.length}`;
  }
  function paintLobbyDirectory(){const list=document.getElementById('serverRoomDirectory');if(list){list.innerHTML=directoryMarkup(true);bindDirectory(list);}paintDirectoryControls();}

  function activityMarkup(peer) {
    const activity=peer?.activity;if(!activity?.enabled||!activity.name)return '';
    const count=[...state.participants.values()].filter(person=>person.activity?.enabled&&person.activity.name===activity.name).length;
    const started=Number(activity.startedAt)||0,image=String(activity.icon||'');
    return `<div class="person-activity" title="${activity.source==='automatic'?'Определено ПК-клиентом участника':'Указано участником вручную'}">${/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$/.test(image)&&image.length<=22050?`<img class="game-icon" src="${image}" alt="">`:icon('game')}<span>Играет в <b>${esc(activity.name)}</b><small>${started?`<span data-game-start="${started}">${gameTime(started)}</span> · `:''}${count} в этой комнате</small></span></div>`;
  }
  function gameTime(started){const minutes=Math.max(0,Math.floor((Date.now()-started)/60000));return minutes<1?'только запущена':minutes<60?`${minutes} мин с запуска`:`${Math.floor(minutes/60)} ч ${minutes%60} мин с запуска`;}
  setInterval(()=>{document.querySelectorAll('[data-game-start]').forEach(el=>el.textContent=gameTime(Number(el.dataset.gameStart)));},30000);
  function mountSettings(wrap) {
    wrap.querySelector('.device-actions')?.insertAdjacentHTML('afterbegin','<button data-mic-listen class="secondary-button">Слышать свой микрофон</button>');
    wrap.querySelector('[data-mic-listen]')?.addEventListener('click',()=>{wrap.querySelector('#closeModal')?.click();openMicCheck();});
    const room=wrap.querySelector('.room-identity-settings');
    room?.insertAdjacentHTML('beforeend',`<div class="room-danger-zone"><div><b>Удаление комнаты</b><span>Отключает всех участников и убирает комнату с сервера.</span></div><button data-delete-room class="room-delete-link">Удалить комнату…</button></div>`);
    wrap.querySelector('[data-delete-room]')?.addEventListener('click',()=>{wrap.querySelector('#closeModal')?.click();openDeleteRoom();});
    room?.insertAdjacentHTML('beforeend',`<label class="toggle-row"><div><b>Комната в каталоге</b><span>Название и число участников видны на сервере. В комнате без пароля также видны имена и включённая игровая активность. Пароль сохраняется и у пустой комнаты.</span></div><input id="roomListed" type="checkbox" ${state.roomListed?'checked':''}><i></i></label>`);
    wrap.querySelector('#roomListed')?.addEventListener('change',async event=>{
      const toggle=event.target;toggle.disabled=true;
      try{const data=await api('/api/room/options',{...auth(),listed:toggle.checked});state.roomListed=data.room.listed;showToast(state.roomListed?'Комната видна в каталоге':'Комната скрыта из каталога','good');}
      catch(error){toggle.checked=state.roomListed;showToast(error.message,'warn');}finally{toggle.disabled=false;}
    });
  }
  async function syncAutomaticActivity(){
    const bridge=window.voxoraDesktop;
    if(!bridge?.getAutomaticActivity||state.phase!=='room'||activitySyncBusy)return;
    const session=state.selfId;activitySyncBusy=true;
    try{
      const detected=await bridge.getAutomaticActivity();
      if(state.selfId!==session||state.phase!=='room')return;
      const current=state.participants.get(session)?.activity;
      if(!detected.enabled&&current?.source!=='automatic')return;
      const name=detected.enabled?detected.name:'';
      if((current?.name||'')===name&&(!name||current?.source==='automatic')&&(current?.startedAt||0)===(detected.startedAt||0)&&(current?.icon||'')===(detected.icon||''))return;
      const data=await api('/api/activity',{...auth(),activity:{enabled:Boolean(name),name,source:'automatic',startedAt:detected.startedAt,icon:detected.icon}});
      if(state.selfId===session){const peer=state.participants.get(session);if(peer)peer.activity=data.activity;refreshParticipantGrid();activityPublishError='';}
    }catch{activityPublishError='Не удалось обновить статус в комнате. Повторим автоматически.';}finally{activitySyncBusy=false;}
  }
  async function openActivity() {
    const current=state.participants.get(state.selfId)?.activity;
    const bridge=window.voxoraDesktop,capability=await bridge?.getMediaCapabilities?.().catch(()=>null);
    const automatic=await bridge?.getAutomaticActivity?.().catch(()=>null);
    const view=modal('game-activity-modal','Игровая активность','Играй. VEYNELO обновит статус в комнате автоматически.',`<div class="feature-body"><label class="toggle-row"><div><b>Определять игру автоматически</b><span>${capability?.automaticActivity?'Проверка раз в несколько секунд, только пока ты в комнате. На сервер отправляются название, значок игры и время запуска, не список процессов и не пути.':'Нужен Windows-клиент VEYNELO Desktop. Сайт в браузере и запуск через CMD не могут распознавать игры.'}</span></div><input id="activityAutomatic" type="checkbox" ${automatic?.enabled?'checked':''} ${!capability?.automaticActivity?'disabled':''}><i></i></label><div class="activity-detection-status" role="status"><span class="activity-status-dot"></span><div><b data-auto-status>Проверяем состояние…</b><small data-auto-detail></small></div></div>${capability?.automaticActivity?`<button id="activityCheck" class="secondary-button">Проверить сейчас</button><section class="activity-rule-editor"><h4>Не видит твою игру?</h4><p>Steam-игры определяются по установленной библиотеке, даже с неизвестным EXE. Для других игр добавь EXE самой игры, не лаунчера. Общие процессы javaw и electron не подходят.</p><label class="feature-field">Название для участников<input id="activityRuleName" maxlength="64" placeholder="Например, моя игра" autocomplete="off"></label><button id="activityAddRule" class="secondary-button">Выбрать EXE игры</button><div class="activity-rules" data-activity-rules></div></section>`:''}<fieldset data-manual-activity ${automatic?.enabled?'disabled':''}><legend>Ручной статус</legend><label class="feature-field">Название игры<input id="activityGame" maxlength="64" value="${esc(current?.name||'')}" placeholder="Например, Minecraft" autocomplete="off"></label><label class="toggle-row"><div><b>Показывать ручной статус</b><span>Используется, когда автоматический режим выключен.</span></div><input id="activityEnabled" type="checkbox" ${current?.enabled?'checked':''}><i></i></label><button id="activitySave" class="primary compact-primary">Сохранить статус</button></fieldset><p data-activity-error role="status"></p></div>`);
    view.wrap.querySelector('.activity-rule-editor p')?.replaceChildren(document.createTextNode('Игры Steam и Epic распознаются по локальной библиотеке, в том числе с неизвестным EXE. Для остальных выбери EXE самой игры, не лаунчера. Общие процессы javaw и electron не подходят.'));
    if(capability?.automaticActivity)view.wrap.querySelector('.activity-detection-status').insertAdjacentHTML('afterend','<div class="activity-library-grid"><div><b>Steam</b><span data-steam-library></span></div><div><b>Epic Games</b><span data-epic-library></span></div><div><b>EA App</b><span data-ea-library></span></div><div><b>Ubisoft Connect</b><span data-ubisoft-library></span></div></div>');
    let closed=false,polling=false,rulesMarkup='',editingKey='',draftIcon='',editorDirty=false,iconBusy=false,iconEpoch=0,lastResult=null;
    const errorLine=view.wrap.querySelector('[data-activity-error]');
    let editor=null;
    if(bridge?.updateGameOverride&&capability?.automaticActivity){
      editor=document.createElement('section');editor.className='settings-section';editor.hidden=true;
      editor.innerHTML='<h4>Исправить обнаруженную игру</h4><p data-game-exe></p><label class="feature-field">Название<input data-game-name maxlength="64"></label><div class="device-actions"><button type="button" class="secondary-button" data-game-icon>Выбрать иконку</button><button type="button" class="secondary-button" data-game-icon-auto>Иконка из EXE</button><button type="button" class="secondary-button" data-game-apply>Сохранить исправление</button><button type="button" class="secondary-button" data-game-hide>Скрыть программу</button></div><img data-game-icon-preview alt="Иконка игры" width="32" height="32" hidden><input data-game-icon-file type="file" accept="image/png,image/jpeg,image/webp" hidden><small>Исправление хранится на этом компьютере и применяется при следующем запуске.</small>';
      view.wrap.querySelector('.activity-detection-status')?.after(editor);
      const revert=document.createElement('button');revert.type='button';revert.className='secondary-button';revert.dataset.gameRevert='';revert.textContent='Отменить изменения';editor.querySelector('.device-actions').append(revert);
      revert.onclick=()=>{iconEpoch++;iconBusy=false;editorDirty=false;editingKey='';paint(lastResult);};
      editor.querySelector('[data-game-name]').oninput=()=>{editorDirty=true;};
      editor.querySelector('[data-game-apply]').onclick=e=>action(e.currentTarget,async()=>{if(iconBusy)throw Error('Дождись подготовки иконки.');const name=editor.querySelector('[data-game-name]').value.trim();if(!name)throw Error('Укажи название игры.');const result=await bridge.updateGameOverride(editingKey,{name,icon:draftIcon,hidden:false});editorDirty=false;return result;});
      editor.querySelector('[data-game-hide]').onclick=e=>action(e.currentTarget,async()=>{const result=await bridge.updateGameOverride(editingKey,{name:editor.querySelector('[data-game-name]').value,icon:draftIcon,hidden:true});editorDirty=false;iconEpoch++;return result;});
      const image=editor.querySelector('[data-game-icon-preview]'),file=editor.querySelector('[data-game-icon-file]');
      editor.querySelector('[data-game-icon]').onclick=()=>{file.value='';file.click();};
      editor.querySelector('[data-game-icon-auto]').onclick=()=>{iconEpoch++;iconBusy=false;editorDirty=true;draftIcon='';image.hidden=true;errorLine.textContent='При сохранении будет использована найденная иконка EXE.';};
      file.onchange=async()=>{const f=file.files?.[0];if(!f)return;const key=editingKey,request=++iconEpoch;editorDirty=true;iconBusy=true;let bitmap;try{if(f.size>5*1024*1024)throw Error('Иконка должна быть до 5 МБ.');bitmap=await createImageBitmap(f);const canvas=document.createElement('canvas');canvas.width=canvas.height=32;const ctx=canvas.getContext('2d'),scale=Math.min(32/bitmap.width,32/bitmap.height);ctx.drawImage(bitmap,(32-bitmap.width*scale)/2,(32-bitmap.height*scale)/2,bitmap.width*scale,bitmap.height*scale);const icon=canvas.toDataURL('image/png');if(closed||key!==editingKey||request!==iconEpoch)return;draftIcon=icon;image.src=icon;image.hidden=false;image.dataset.custom='1';}catch(error){if(!closed&&request===iconEpoch)errorLine.textContent=error.message;}finally{bitmap?.close();if(request===iconEpoch)iconBusy=false;}};
    }
    function paint(result){
      if(closed||!result)return;
      lastResult=result;
      if(editor&&!editorDirty){if(result.key){editingKey=result.key;draftIcon=result.overrides?.[editingKey]?.icon||'';editor.hidden=false;editor.querySelector('[data-game-exe]').textContent=editingKey+'.exe';const input=editor.querySelector('[data-game-name]');if(input.value!==(result.name||''))input.value=result.name||'';const img=editor.querySelector('[data-game-icon-preview]');img.src=draftIcon||result.icon||'';img.hidden=!draftIcon&&!result.icon;img.dataset.custom=draftIcon?'1':'0';}else{editor.hidden=true;editingKey='';}}
      const enabled=Boolean(result.enabled),status=result.status||(!enabled?'disabled':'waiting');
      view.wrap.querySelector('#activityAutomatic').checked=enabled;
      view.wrap.querySelector('[data-manual-activity]').disabled=enabled;
      view.wrap.querySelector('.activity-detection-status').dataset.status=status;
      view.wrap.querySelector('[data-auto-status]').textContent=({disabled:'Автоопределение выключено','outside-room':'Зайди в голосовую комнату',waiting:'Ожидаем проверку',scanning:'Проверяем запущенные игры…',error:result.error,ready:result.name?`Играешь в ${result.name}`:'Запущенная игра не распознана'})[status]||'Нет данных';
      view.wrap.querySelector('[data-auto-detail]').textContent=result.checkedAt?`Проверено в ${new Date(result.checkedAt).toLocaleTimeString()}. EXE-каталог: ${result.catalogSize||0}. Проверка библиотек — локально, без передачи путей на сервер.`:capability?.automaticActivity?'Включи определение: Steam и Epic проверяются только во время разговора.':bridge?'Компонент определения игр недоступен. Нужен актуальный Windows Desktop.':'Автоматическая активность недоступна в браузере.';
      for(const source of ['steam','epic','ea','ubisoft']){
        const label=view.wrap.querySelector(`[data-${source}-library]`);if(!label)continue;
        label.textContent=({ready:`Найдено игр: ${result[source+'Games']||0}`,partial:`Найдено: ${result[source+'Games']||0} · часть данных недоступна`,error:'Не удалось прочитать библиотеку','not-installed':'Библиотека не найдена'})[result[source+'Status']||(['ea','ubisoft'].includes(source)?result.installedStatus:'')]||'Ещё не проверена';
      }
      const target=view.wrap.querySelector('[data-activity-rules]');
      const markup=Object.entries(result.rules||{}).map(([exe,name])=>`<div><span><b>${esc(name)}</b><small>${esc(exe)}.exe</small></span><button class="secondary-button" data-remove-rule="${esc(exe)}" aria-label="Удалить ${esc(name)}">Удалить</button></div>`).join('')+Object.entries(result.overrides||{}).map(([key,item])=>`<div><span><b>${esc(item.name||key)}</b><small>${esc(key)} · ${item.hidden?'скрыта':'исправлено'}</small></span>${item.hidden?`<button type="button" class="secondary-button" data-game-unhide="${esc(key)}">Показывать</button>`:''}<button type="button" class="secondary-button" data-game-reset="${esc(key)}">Сбросить исправление</button></div>`).join('');
      if(target&&rulesMarkup!==markup){target.innerHTML=markup;rulesMarkup=markup;target.querySelectorAll('[data-remove-rule]').forEach(button=>button.onclick=()=>action(button,()=>bridge.removeGameRule(button.dataset.removeRule)));target.querySelectorAll('[data-game-reset]').forEach(button=>button.onclick=()=>action(button,()=>bridge.updateGameOverride(button.dataset.gameReset,{reset:true})));target.querySelectorAll('[data-game-unhide]').forEach(button=>button.onclick=()=>action(button,()=>bridge.updateGameOverride(button.dataset.gameUnhide,{...result.overrides[button.dataset.gameUnhide],hidden:false})));}
    }
    async function action(button,work){
      const controls=editor?[...editor.querySelectorAll('input,button')].map(el=>[el,el.disabled]):[];
      controls.forEach(([el])=>el.disabled=true);
      button.disabled=true;errorLine.textContent='';
      try{const result=await work();if(closed)return;paint(result);await syncAutomaticActivity();}
      catch(error){if(!closed)errorLine.textContent=error.message;}
      finally{if(!closed){controls.forEach(([el,disabled])=>el.disabled=disabled);button.disabled=false;}}
    }
    async function refresh(){
      if(polling||closed||!capability?.automaticActivity)return;polling=true;
      try{paint(await bridge.getAutomaticActivity());if(activityPublishError)errorLine.textContent=activityPublishError;}
      catch{if(!closed)errorLine.textContent='Связь с Desktop-компонентом прервана.';}
      finally{polling=false;}
    }
    paint(automatic||{enabled:false});
    const timer=setInterval(refresh,3000);view.setCleanup(()=>{closed=true;clearInterval(timer);});
    const check=view.wrap.querySelector('#activityCheck');if(check)check.onclick=()=>action(check,()=>bridge.checkActivity());
    const add=view.wrap.querySelector('#activityAddRule');if(add)add.onclick=()=>action(add,async()=>{
      const name=view.wrap.querySelector('#activityRuleName').value.trim();
      if(!name)throw new Error('Сначала укажи название игры.');
      const result=await bridge.addGameRule(name);if(!result.canceled)view.wrap.querySelector('#activityRuleName').value='';
      return result.canceled?null:result;
    });
    view.wrap.querySelector('#activityAutomatic').onchange=async event=>{
      const toggle=event.target;toggle.disabled=true;
      try{
        const result=await bridge.setAutomaticActivity(toggle.checked);toggle.checked=result.enabled;
        paint(result);
        await syncAutomaticActivity();
      }catch(error){toggle.checked=!toggle.checked;view.wrap.querySelector('[data-activity-error]').textContent=error.message;}finally{toggle.disabled=false;}
    };
    view.wrap.querySelector('#activitySave').onclick=async event=>{
      const name=view.wrap.querySelector('#activityGame').value.trim(), enabled=view.wrap.querySelector('#activityEnabled').checked;
      if(enabled&&!name){view.wrap.querySelector('[data-activity-error]').textContent='Укажи название игры или отключи показ.';return;}
      event.target.disabled=true;
      try { const data=await api('/api/activity',{...auth(),activity:{enabled,name,source:'manual'}}); const peer=state.participants.get(state.selfId); if(peer)peer.activity=data.activity; refreshParticipantGrid(); view.close(); }
      catch(error){view.wrap.querySelector('[data-activity-error]').textContent=error.message;event.target.disabled=false;}
    };
  }

  async function pickDesktopScreen(options) {
    const sources=await window.voxoraDesktop.getScreenSources();
    if(!Array.isArray(sources)||!sources.length)throw new Error('Нет доступных экранов или окон');
    return new Promise(resolve=>{
      const choices=options.audio?sources.filter(source=>source.id.startsWith('window:')):sources;
      const view=modal('screen-picker-modal','Что показать участникам?',options.audio?'Только звук приложения выбранного окна. Звук других приложений не передаётся.':'Изображение окна или монитора, без звука.',`<div class="feature-body screen-source-grid">${choices.length?choices.map(source=>`<button data-screen-source="${esc(source.id)}"><img src="${esc(source.thumbnail)}" alt=""><b>${esc(source.name)}</b><small>${source.id.startsWith('window:')?'Приложение':'Монитор'}${options.audio?' · изолированный звук':''}</small></button>`).join(''):'<p>Нет доступных окон. Открой приложение и повтори выбор.</p>'}</div>`);
      sourcePickerClose=view.close;
      let selected=false;
      view.setCleanup(()=>{sourcePickerClose=null;if(!selected)resolve(null);});
      view.wrap.querySelectorAll('[data-screen-source]').forEach(button=>button.onclick=async()=>{
        button.disabled=true;
        try {
          await window.voxoraDesktop.selectScreenSource(button.dataset.screenSource,options.audio);
          // Capture is explicitly initiated by this source-selection click.
          const promise=navigator.mediaDevices.getDisplayMedia(screenCaptureOptions({...options,audio:false}));
          selected=true; view.close(); resolve(promise);
        } catch(error){button.disabled=false;showToast(error.message,'warn');}
      });
    });
  }
  // Real numbers under the player, once a second: what the viewer receives / what the presenter sends.
  let statsTimer=0,statsFor=null,statsPrev=null;
  function watchScreenStats(slot,ownerId,isSelf){
    statsFor={slot,ownerId,isSelf};
    if(statsTimer)return;
    statsTimer=setInterval(async()=>{
      const t=statsFor,label=t?.slot?.isConnected?t.slot.querySelector('[data-screen-audio-status]'):null;
      if(!label){clearInterval(statsTimer);statsTimer=0;statsPrev=null;return;}
      try{
        const link=t.isSelf?[...state.peers.values()].find(p=>p.screenSender?.track):state.peers.get(t.ownerId);
        const report=t.isSelf?await link?.screenSender?.getStats():await link?.pc?.getStats();if(!report)return;
        const all=[...report.values()],rtp=all.find(x=>x.kind==='video'&&x.type===(t.isSelf?'outbound-rtp':'inbound-rtp')&&(x.bytesSent||x.bytesReceived));if(!rtp)return;
        const bytes=t.isSelf?rtp.bytesSent:rtp.bytesReceived,frames=t.isSelf?rtp.framesEncoded:rtp.framesDecoded,now=performance.now();
        const codec=(all.find(x=>x.id===rtp.codecId)?.mimeType||'').replace('video/','').replace('H265','HEVC');
        if(statsPrev&&statsPrev.key===t.ownerId+t.isSelf){
          const dt=(now-statsPrev.at)/1000,fps=Math.max(0,(frames-statsPrev.frames)/dt),mbps=Math.max(0,(bytes-statsPrev.bytes)*8/dt/1e6);
          const limit={cpu:' · не хватает процессора',bandwidth:' · не хватает канала'}[rtp.qualityLimitationReason]||'';
          const why=t.isSelf&&codec?screenCodecReason(codec.replace('HEVC','H265'),screenCodec,screenQuality.priority,hardwareEncoders):'';
          const text=` · ${rtp.frameWidth||'—'}×${rtp.frameHeight||'—'} · ${fps.toFixed(0)} к/с · ${mbps.toFixed(1)} Мбит/с${codec?' · '+codec:''}${why?' ('+why+')':''}${limit}`;
          let live=label.querySelector('[data-screen-live]');if(!live){live=document.createElement('span');live.dataset.screenLive='';label.append(live);}
          if(live.textContent!==text)live.textContent=text;
        }
        statsPrev={key:t.ownerId+t.isSelf,at:now,bytes,frames};
      }catch{}
    },1000);
  }
  // While sharing: if encoders report a CPU limit for several seconds, or a chosen codec produces no frames, the share
  // steps down by itself (60 → 30 FPS, then 1080p → 720p; HEVC/AV1 → H.264) and says so.
  let healthTimer=0,cpuSeconds=0,stalledSeconds=0;const encoded=new Map();
  let stopBlackWatch=null;
  function watchScreenHealth(){
    clearInterval(healthTimer);cpuSeconds=stalledSeconds=clearSeconds=0;encoded.clear();lastStepAt=Date.now();
    healthTimer=setInterval(async()=>{
      if(!screenStream){clearInterval(healthTimer);healthTimer=0;return;}
      let cpu=false,stalled=false,codec='';
      for(const [id,link] of state.peers){
        if(!link.screenSender?.track)continue;
        try{const all=[...(await link.screenSender.getStats()).values()],o=all.find(x=>x.type==='outbound-rtp'&&x.kind==='video');if(!o)continue;
          if(o.qualityLimitationReason==='cpu')cpu=true;
          const before=encoded.get(id);encoded.set(id,o.framesEncoded||0);
          if(before!=null&&(o.framesEncoded||0)===before&&link.pc?.connectionState==='connected'){stalled=true;codec=(all.find(x=>x.id===o.codecId)?.mimeType||'').replace('video/','')||screenCodec;}
        }catch{}
      }
      cpuSeconds=cpu?cpuSeconds+2:0;stalledSeconds=stalled?stalledSeconds+2:0;clearSeconds=cpu||stalled?0:clearSeconds+2;
      const next=screenAdaptNext(screenQuality,screenWanted,{cpuSeconds,stalledSeconds,clearSeconds,sinceStep:(Date.now()-lastStepAt)/1000,codec});if(!next)return;
      cpuSeconds=stalledSeconds=clearSeconds=0;encoded.clear();lastStepAt=Date.now();
      screenQuality=screenQualityProfile(next);if(next.codec)screenCodec=next.codec;
      try{await screenStream.getVideoTracks()[0]?.applyConstraints({frameRate:{max:screenQuality.fps},width:{max:screenQuality.width},height:{max:screenQuality.height}});}catch{}
      for(const link of state.peers.values())await configureScreenSender(link).catch(()=>{});
      showToast(next.reason==='codec'?'Выбранный кодек не выдаёт кадры на этом компьютере — трансляция переключена на H.264.':next.dir==='up'?`Нагрузка спала — трансляция снова ${screenQuality.height}p / ${screenQuality.fps} FPS.`:`Компьютер не успевает кодировать трансляцию — снижено до ${screenQuality.height}p / ${screenQuality.fps} FPS. Вернётся само, когда нагрузка спадёт.`,next.dir==='up'?'good':'warn',{key:'screen-adapt'});
      refreshScreenStage?.();
    },2000);
  }
  // The captured window was closed (or the system stopped the capture): say so instead of a silent stop.
  function sourceEnded(){if(!screenStream)return;showToast('Окно, которое ты показывал, закрыто — трансляция остановлена.','warn',{key:'screen-source'});stopScreen();}
  // A viewer asked for less traffic (or back to full quality): only their own stream changes.
  function setViewerPreference(peerId,value){const link=state.peers.get(peerId);if(!link)return;link.screenPrefer=value==='low'?'low':'';if(screenStream)configureScreenSender(link).catch(()=>{});}
  // «Сменить окно»: a new source goes into the same share — viewers keep watching, nothing is renegotiated.
  async function changeScreenSource(){
    if(!screenStream||screenBusy)return false;
    stopRegion(true);
    const options={quality:screenQuality.height,fps:screenQuality.fps,priority:screenQuality.priority,codec:screenCodec,audio:false};
    let stream=null;
    try{stream=captureScreen?await captureScreen(options):window.voxoraDesktop?.getScreenSources?await pickDesktopScreen(options):await navigator.mediaDevices.getDisplayMedia(screenCaptureOptions(options));}
    catch(error){showToast(error.name==='NotAllowedError'?'Источник не выбран — трансляция продолжается с прежним окном.':'Не удалось сменить источник: '+error.message,'warn');return false;}
    const next=stream?.getVideoTracks()[0];if(!next||!screenStream){stream?.getTracks().forEach(t=>t.stop());return false;}
    const old=screenStream.getVideoTracks()[0];
    next.contentHint=screenQuality.priority;next.onended=sourceEnded;
    try{await next.applyConstraints({width:{ideal:screenQuality.width,max:screenQuality.width},height:{ideal:screenQuality.height,max:screenQuality.height},frameRate:{ideal:screenQuality.fps,max:screenQuality.fps}});}catch{}
    screenStream.addTrack(next);if(old){old.onended=null;screenStream.removeTrack(old);old.stop();}
    stream.getAudioTracks().forEach(t=>t.stop());
    for(const link of state.peers.values())await configureScreenSender(link).catch(()=>{});
    refreshScreenStage();showToast('Источник трансляции сменён','good',{key:'screen-source'});return true;
  }
  async function configureScreenSender(link) {
    if(!link.screenSender)return;
    await link.screenSender.replaceTrack(screenStream?.getVideoTracks()[0]||null);
    const params=link.screenSender.getParameters();
    if(params.encodings?.length){const e=params.encodings[0];e.maxBitrate=screenQuality.bitrate;e.maxFramerate=screenQuality.fps;e.scaleResolutionDownBy=1;e.priority='high';e.networkPriority='high';
      // A chosen codec applies to this share only; «Авто» takes the first negotiated one (HEVC → AV1 → H.264 → VP9 → VP8).
      const byName=name=>(params.codecs||[]).find(c=>c.mimeType.toLowerCase()==='video/'+name.toLowerCase());
      const chosen=screenCodec==='auto'?autoScreenCodecs(screenQuality.priority,hardwareEncoders).map(byName).find(Boolean):byName(screenCodec)||autoScreenCodecs(screenQuality.priority,hardwareEncoders).map(byName).find(Boolean);
      // A viewer who asked for «Экономия трафика» gets half the resolution and a third of the bitrate; others are untouched.
      if(link.screenPrefer==='low'){e.scaleResolutionDownBy=2;e.maxBitrate=Math.round(screenQuality.bitrate/3);}
      if(chosen)e.codec=chosen;else delete e.codec;
      // «Чёткость» never trades pixels for frames; «Плавность» keeps the frame rate and gives resolution back as soon as it can.
      params.degradationPreference=screenQuality.priority==='detail'?'maintain-resolution':'maintain-framerate';try{await link.screenSender.setParameters(params);}catch(error){console.warn('Screen encoder limits rejected',error.name);showToast('Кодировщик не принял настройки качества. Проверь параметры в трансляции.','warn',{key:'screen-quality'});}}
    if(link.screenAudioSender){
      await link.screenAudioSender.replaceTrack(screenStream?.getAudioTracks()[0]||null);
      const audioParams=link.screenAudioSender.getParameters();
      if(audioParams.encodings?.length){audioParams.encodings[0].maxBitrate=128_000;try{await link.screenAudioSender.setParameters(audioParams);}catch{}}
    }
  }
  async function stopScreen(notify=true) {
    const credentials={...auth()};
    ++screenEpoch; sourcePickerClose?.(); screenBusy=false;
    stopRegion(false);if(rawTrack){rawTrack.onended=null;rawTrack.stop();rawTrack=null;}screenRegion=null;screenPaused=false;regionPick=false;
    const previous=screenStream; screenStream=null;
    nativeAudioStop?.();nativeAudioStop=null;
    previous?.getTracks().forEach(track=>{track.onended=null;track.stop();});
    await Promise.allSettled([...state.peers.values()].map(configureScreenSender));
    const self=state.participants.get(state.selfId); if(self){self.screenSharing=false;self.screenAudio=false;}
    refreshScreenStage();
    if(notify&&credentials.peerId)try{await api('/api/screen',{...credentials,active:false});}catch{showToast('Трансляция остановлена. Серверный статус обновится после восстановления связи.','warn');}
  }
  async function toggleScreen() {
    if(screenStream){await stopScreen();return;}
    if(screenBusy)return;
    if(document.querySelector('.screen-options-modal'))return;
    const desktop=window.voxoraDesktop;
    const capability=desktop?await desktop.getMediaCapabilities?.().catch(()=>null):null;
    const view=modal('screen-options-modal','Показать экран','Выбери, что важнее — чёткость или плавность. Микрофон работает как обычно.',`<div class="feature-body"><div class="screen-config-grid"><label class="feature-field">Чёткость картинки<select data-screen-quality><option value="480">480p · для слабого интернета</option><option value="720" selected>720p · обычная</option><option value="1080">1080p · чёткая</option><option value="1440">1440p (2K) · нужна хорошая видеокарта</option><option value="2160">4K · мощный компьютер и быстрый интернет</option></select></label><label class="feature-field">Плавность<select data-screen-fps><option value="30">30 в секунду · текст, работа</option><option value="60">60 в секунду · игры, видео</option></select></label></div><label class="toggle-row"><div><b>Звук приложения</b><span>${desktop?(capability?.applicationAudio?'Только приложение выбранного окна. Другие программы не слышны.':'Изоляция звука требует Windows 11 / Server build 20348+. На этой системе доступно видео без звука.'):'В браузере — только звук выбранной вкладки. Для звука отдельного приложения используй Windows-клиент.'}</span></div><input data-share-audio type="checkbox" ${desktop&&!capability?.applicationAudio?'disabled':''}><i></i></label><div class="feature-notice">Это верхняя граница: если окно меньше или интернет слабее, картинка будет проще.</div><button data-screen-start class="primary compact-primary">Выбрать источник</button></div>`);
    view.wrap.querySelector('[data-screen-quality]').value=String(screenQuality.height);
    view.wrap.querySelector('[data-screen-fps]').insertAdjacentHTML('beforeend','<option value="120">120 кадров/с · сколько выдаст источник, обычно до 90</option>');
    view.wrap.querySelector('.screen-config-grid').insertAdjacentHTML('beforeend',`<label class="feature-field">Если интернета не хватает<select data-screen-priority><option value="detail">Беречь чёткость · текст и детали</option><option value="motion">Беречь плавность · игры и движение</option></select></label>`);
    view.wrap.querySelector('[data-screen-priority]').value=screenQuality.priority;
    const canSend=new Set((globalThis.RTCRtpSender?.getCapabilities?.('video')?.codecs||[]).map(c=>c.mimeType.split('/')[1].toUpperCase()));
    view.wrap.querySelector('.screen-config-grid').insertAdjacentHTML('beforeend',`<label class="feature-field">Способ сжатия<select data-screen-codec>${SCREEN_CODECS.filter(([id])=>id==='auto'||canSend.has(id)).map(([id,label])=>`<option value="${id}">${label}</option>`).join('')}</select></label>`);
    // Three ready-made setups and an honest note about the uplink they need.
    view.wrap.querySelector('.screen-config-grid').insertAdjacentHTML('beforebegin',`<div class="screen-presets" role="group" aria-label="Готовые настройки"><button type="button" data-screen-preset="1080,60,motion"><b>Игра</b><small>1080p · 60 кадров · плавность</small></button><button type="button" data-screen-preset="1080,30,detail"><b>Работа и текст</b><small>1080p · 30 кадров · чёткость</small></button><button type="button" data-screen-preset="720,30,motion"><b>Экономия</b><small>720p · 30 кадров · слабый интернет</small></button></div>`);
    const notice=view.wrap.querySelector('.feature-notice'),pick=name=>view.wrap.querySelector(`[data-screen-${name}]`);
    const describe=()=>{const p=screenQualityProfile({quality:Number(pick('quality').value),fps:Number(pick('fps').value),priority:pick('priority').value}),mbit=p.bitrate/1e6;
      notice.textContent=(p.height>1080?`${p.height===2160?'4K':'1440p'} получится, только если сам экран или окно такого размера и видеокарта справляется; иначе VEYNELO сама понемногу упростит картинку. `:'')+`Для такой картинки нужен интернет на отправку около ${mbit.toFixed(0)} Мбит/с на каждого зрителя (на троих — около ${(mbit*3).toFixed(0)}). Если его не хватит, картинка сама станет проще и вернётся, когда связь наладится. Что получается на деле — видно под самим показом.`;
      view.wrap.querySelectorAll('[data-screen-preset]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.screenPreset===[pick('quality').value,pick('fps').value,pick('priority').value].join(','))));};
    view.wrap.querySelectorAll('[data-screen-preset]').forEach(b=>b.onclick=()=>{const [q,f,pr]=b.dataset.screenPreset.split(',');pick('quality').value=q;pick('fps').value=f;pick('priority').value=pr;describe();});
    for(const name of ['quality','fps','priority'])pick(name).addEventListener('change',describe);
    setTimeout(describe,0);
    const codecSelect=view.wrap.querySelector('[data-screen-codec]');codecSelect.value=[...codecSelect.options].some(o=>o.value===screenCodec)?screenCodec:'auto';
    
    view.wrap.querySelector('[data-screen-fps]').value=String(screenQuality.fps);
    view.wrap.querySelector('[data-screen-start]').onclick=()=>{const options={audio:view.wrap.querySelector('[data-share-audio]').checked,quality:Number(view.wrap.querySelector('[data-screen-quality]').value),fps:Number(view.wrap.querySelector('[data-screen-fps]').value),priority:view.wrap.querySelector('[data-screen-priority]').value,codec:view.wrap.querySelector('[data-screen-codec]').value};view.close();startScreen(options);};
  }
  async function startScreen(options={}) {
    if(screenStream||screenBusy)return;
    if(!captureScreen&&!navigator.mediaDevices?.getDisplayMedia){showToast('На этом устройстве можно смотреть трансляции, но запуск захвата экрана недоступен.','warn');return;}
    if([...state.participants.values()].filter(peer=>peer.screenSharing&&peer.id!==state.selfId).length>=3){showToast('В комнате уже три трансляции. Дождись, пока одна закончится.','warn');return;}
    const operation=++screenEpoch, sessionId=state.selfId, credentials={...auth()};screenBusy=true;refreshScreenStage();
    try{
      screenQuality=screenQualityProfile(options);screenWanted=screenQuality;
      if(['H265','AV1'].includes(options.codec)&&hardwareEncoders[options.codec]===false&&warnedSoftware!==options.codec){warnedSoftware=options.codec;showToast(`У этого компьютера нет аппаратного кодировщика ${options.codec==='H265'?'HEVC':'AV1'}: кодировать будет процессор. Если картинка пойдёт рывками — выбери «Авто» или H.264.`,'warn',{key:'screen-codec'});}
      if(SCREEN_CODECS.some(([id])=>id===options.codec))screenCodec=options.codec;
      try{localStorage.setItem(SCREEN_STORE,JSON.stringify({quality:screenQuality.height,fps:screenQuality.fps,priority:screenQuality.priority,codec:screenCodec}));}catch{}
      const stream=captureScreen ? await captureScreen(options) : window.voxoraDesktop?.getScreenSources ? await pickDesktopScreen(options) : await navigator.mediaDevices.getDisplayMedia(screenCaptureOptions(options));
      if(!stream)return;
      if(operation!==screenEpoch||state.selfId!==sessionId||state.phase!=='room'){stream.getTracks().forEach(track=>track.stop());return;}
      const track=stream.getVideoTracks()[0];if(!track){stream.getTracks().forEach(item=>item.stop());throw new Error('Источник не передал видеодорожку');}
      screenStream=stream;track.contentHint=screenQuality.priority;watchScreenHealth();
      stopBlackWatch?.();stopBlackWatch=watchBlackCapture(track,()=>showToast('Картинка трансляции чёрная. Игры в полноэкранном режиме часто не захватываются окном: нажми «Сменить окно» и выбери экран целиком или переключи игру в режим «Окно без рамки».','warn'));
      try{await track.applyConstraints({width:{ideal:screenQuality.width,max:screenQuality.width},height:{ideal:screenQuality.height,max:screenQuality.height},frameRate:{ideal:screenQuality.fps,max:screenQuality.fps}});}catch(error){console.warn('Capture constraints rejected',error.name);showToast('Источник не принял выбранное качество. Используются доступные параметры.','warn');}
      if(!captureScreen&&window.voxoraDesktop&&options.audio){nativeAudioStop=await attachApplicationAudio(stream,window.voxoraDesktop);}
      // Browser hints are not a security guarantee: retain audio ONLY for an identified tab.
      if(!captureScreen&&!window.voxoraDesktop&&track.getSettings().displaySurface!=='browser'){
        stream.getAudioTracks().forEach(audio=>{audio.stop();stream.removeTrack(audio);});
      }
      if(operation!==screenEpoch||state.selfId!==sessionId){nativeAudioStop?.();nativeAudioStop=null;stream.getTracks().forEach(item=>item.stop());return;}
      const audioTrack=stream.getAudioTracks()[0];
      if(audioTrack){audioTrack.contentHint='music';audioTrack.onended=()=>{const self=state.participants.get(state.selfId);if(self)self.screenAudio=false;api('/api/screen',{...credentials,active:true,audio:false}).catch(()=>{});refreshScreenStage();};}
      await api('/api/screen',{...credentials,active:true,audio:Boolean(audioTrack)});
      if(operation!==screenEpoch||state.selfId!==sessionId){stream.getTracks().forEach(item=>item.stop());await api('/api/screen',{...credentials,active:false}).catch(()=>{});return;}
      track.onended=sourceEnded;
      const results=await Promise.allSettled([...state.peers.values()].map(configureScreenSender));
      if(results.some(result=>result.status==='rejected'))throw new Error('Не удалось подключить видеодорожку. Попробуй запустить трансляцию ещё раз.');
      const self=state.participants.get(state.selfId);if(self){self.screenSharing=true;self.screenAudio=Boolean(audioTrack);self.screenPaused=false;self.screenMarks=true;}stageOwner=state.selfId;
      showToast(audioTrack?'Экран и звук передаются участникам':options.audio?'Экран передаётся без звука: источник не предоставил аудиодорожку.':'Экран передаётся участникам комнаты',options.audio&&!audioTrack?'warn':'good');
    }catch(error){await stopScreen();if(error?.name!=='NotAllowedError')showToast(error.message||'Не удалось начать трансляцию','warn');}
    finally{screenBusy=false;refreshScreenStage();}
  }
  function attachScreenTrack(peerId,track){
    let stream=remoteScreens.get(peerId);if(!stream){stream=new MediaStream();remoteScreens.set(peerId,stream);}
    for(const previous of stream.getTracks().filter(item=>item.kind===track.kind))stream.removeTrack(previous);
    stream.addTrack(track);
    track.onunmute=refreshScreenStage;track.onmute=refreshScreenStage;track.onended=()=>{stream.removeTrack(track);refreshScreenStage();};
    refreshScreenStage();
  }
  async function toggleBroadcastAudio(){
    const track=screenStream?.getAudioTracks()[0];if(!track||track.readyState!=='live')return;
    const previous=track.enabled;track.enabled=!previous;
    try{await api('/api/screen',{...auth(),active:true,audio:track.enabled});const self=state.participants.get(state.selfId);if(self)self.screenAudio=track.enabled;}
    catch(error){track.enabled=previous;showToast(error.message,'warn');}
    refreshScreenStage();
  }
  // ---- 12.0: several shares at once, marks over the picture, pause, region, snapshot, own window ----
  let stageOwner='',sideBySide=false,drawMode=false,screenPaused=false,rawTrack=null,cropTimer=0,cropVideo=null,screenRegion=null,regionPick=false,popout=null,marksFrame=0;
  const marks=[],MARK_LIFE=4500;
  const myMarkColor=()=>'hsl('+[...String(state.selfId||'x')].reduce((n,c)=>(n*31+c.charCodeAt(0))%360,7)+' 90% 60%)';
  // Where the picture really is inside the element (object-fit contain / cover).
  function contentRect(video){
    const bw=video.clientWidth,bh=video.clientHeight,vw=video.videoWidth||16,vh=video.videoHeight||9,cover=getComputedStyle(video).objectFit==='cover';
    const k=cover?Math.max(bw/vw,bh/vh):Math.min(bw/vw,bh/vh),w=vw*k,h=vh*k;return {x:(bw-w)/2,y:(bh-h)/2,w,h};
  }
  function drawMarks(){
    marksFrame=0;const slot=document.getElementById('screenStage'),canvas=slot?.querySelector('[data-screen-marks]'),video=slot?.querySelector('.screen-video-wrap video');
    const now=performance.now();for(let i=marks.length-1;i>=0;i--)if(!marks[i].live&&now-marks[i].t>MARK_LIFE)marks.splice(i,1);
    if(!canvas||!video)return;
    const dpr=Math.min(globalThis.devicePixelRatio||1,2),W=video.clientWidth,H=video.clientHeight;
    if(canvas.width!==Math.round(W*dpr)||canvas.height!==Math.round(H*dpr)){canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);}
    const g=canvas.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,W,H);const r=contentRect(video);
    for(const m of marks){
      if(m.owner!==slot.dataset.owner)continue;
      const age=m.live?0:(now-m.t)/MARK_LIFE;g.globalAlpha=Math.max(0,1-age*age);g.strokeStyle=m.color;g.fillStyle=m.color;g.lineWidth=3;g.lineCap='round';g.lineJoin='round';g.shadowColor='#000a';g.shadowBlur=3;
      if(m.pts.length<=2){const x=r.x+m.pts[0]*r.w,y=r.y+m.pts[1]*r.h,pulse=8+18*Math.min(1,(now-m.t)/600);g.beginPath();g.arc(x,y,5,0,7);g.fill();g.beginPath();g.arc(x,y,pulse,0,7);g.stroke();}
      else{g.beginPath();for(let i=0;i<m.pts.length;i+=2){const x=r.x+m.pts[i]*r.w,y=r.y+m.pts[i+1]*r.h;i?g.lineTo(x,y):g.moveTo(x,y);}g.stroke();}
    }
    g.globalAlpha=1;g.shadowBlur=0;if(marks.length)marksFrame=requestAnimationFrame(drawMarks);
  }
  function addMark(mark){const item={...mark,t:performance.now()};marks.push(item);if(marks.length>80)marks.shift();if(!marksFrame)marksFrame=requestAnimationFrame(drawMarks);return item;}
  // A mark from someone else: only for a live share, and only if its presenter allows marks (the presenter always may).
  function receiveMark(fromId,data){
    const owner=state.participants.get(String(data?.o||''));if(!owner?.screenSharing)return false;
    if(owner.screenMarks===false&&fromId!==owner.id)return false;
    const pts=Array.isArray(data.p)?data.p.slice(0,400).map(Number):[];if(pts.length<2||pts.length%2||pts.some(n=>!(n>=0&&n<=1)))return false;
    addMark({owner:owner.id,pts,color:/^hsl\(\d{1,3} 90% 60%\)$/.test(data.c)?data.c:'hsl(20 90% 60%)'});return true;
  }
  function sendMark(ownerId,pts){
    if(!sendSignal)return;const payload={screenMark:{o:ownerId,c:myMarkColor(),p:pts.map(n=>Math.round(n*1e4)/1e4)}};
    for(const id of state.peers.keys())Promise.resolve(sendSignal(id,payload)).catch(()=>{});
  }
  function bindMarks(slot){
    const canvas=slot.querySelector('[data-screen-marks]'),video=slot.querySelector('.screen-video-wrap video');let live=null,sent=0,lastSend=0;
    const at=e=>{const b=video.getBoundingClientRect(),r=contentRect(video);return [Math.min(1,Math.max(0,(e.clientX-b.left-r.x)/r.w)),Math.min(1,Math.max(0,(e.clientY-b.top-r.y)/r.h))];};
    const flush=final=>{if(!live)return;const part=live.pts.slice(Math.max(0,sent-2));if(part.length>=4||final&&live.pts.length<=2){sendMark(live.owner,final&&live.pts.length<=2?live.pts.slice(0,2):part);sent=live.pts.length;lastSend=performance.now();}};
    canvas.onpointerdown=e=>{if(!drawMode||e.button)return;e.preventDefault();canvas.setPointerCapture(e.pointerId);live=addMark({owner:slot.dataset.owner,pts:at(e),color:myMarkColor(),live:true});sent=0;lastSend=performance.now();};
    canvas.onpointermove=e=>{if(!live)return;const p=at(e),n=live.pts.length;if(Math.hypot(p[0]-live.pts[n-2],p[1]-live.pts[n-1])<.004)return;if(live.pts.length<396)live.pts.push(...p);if(performance.now()-lastSend>450)flush(false);if(!marksFrame)marksFrame=requestAnimationFrame(drawMarks);};
    const end=()=>{if(!live)return;flush(true);live.live=false;live.t=performance.now();live=null;};
    canvas.onpointerup=end;canvas.onpointercancel=end;
  }
  async function togglePause(){
    if(!screenStream)return;const next=!screenPaused,track=screenStream.getVideoTracks()[0],self=state.participants.get(state.selfId);
    try{
      if(next){await api('/api/screen',{...auth(),active:true,audio:Boolean(self?.screenAudio),paused:true});screenPaused=true;setTimeout(()=>{if(screenPaused&&track)track.enabled=false;},400);}   // viewers freeze their last frame first
      else{if(track)track.enabled=true;screenPaused=false;await api('/api/screen',{...auth(),active:true,audio:Boolean(self?.screenAudio),paused:false});}
      if(self)self.screenPaused=screenPaused;
    }catch(error){showToast(error.message,'warn');}
    refreshScreenStage();
  }
  async function toggleMarksAllowed(){
    const self=state.participants.get(state.selfId);if(!self||!screenStream)return;const next=self.screenMarks===false;
    try{await api('/api/screen',{...auth(),active:true,audio:Boolean(self.screenAudio),paused:screenPaused,marks:next});self.screenMarks=next;showToast(next?'Зрители могут ставить метки и рисовать поверх твоего экрана':'Метки зрителей выключены','good',{key:'screen-marks'});}
    catch(error){showToast(error.message,'warn');}
    refreshScreenStage();
  }
  // «Область»: only a part of the captured picture is sent. The capture goes on; a canvas cuts the part out.
  function startRegion(region){
    if(!screenStream)return false;const source=rawTrack||screenStream.getVideoTracks()[0];if(!source)return false;
    stopRegion(false);rawTrack=source;
    const set=source.getSettings(),sw=set.width||1920,sh=set.height||1080;
    const canvas=document.createElement('canvas');canvas.width=Math.max(160,Math.round(sw*region.w/2)*2);canvas.height=Math.max(90,Math.round(sh*region.h/2)*2);
    const g=canvas.getContext('2d',{alpha:false}),fps=Math.min(60,screenQuality.fps||30);
    cropVideo=document.createElement('video');cropVideo.muted=true;cropVideo.playsInline=true;cropVideo.srcObject=new MediaStream([source]);cropVideo.play().catch(()=>{});
    const paint=()=>{if(cropVideo&&cropVideo.readyState>=2){const vw=cropVideo.videoWidth,vh=cropVideo.videoHeight;g.drawImage(cropVideo,region.x*vw,region.y*vh,region.w*vw,region.h*vh,0,0,canvas.width,canvas.height);}};
    paint();cropTimer=setInterval(paint,1000/fps);
    const cropped=canvas.captureStream(fps).getVideoTracks()[0];cropped.contentHint=screenQuality.priority;
    const current=screenStream.getVideoTracks()[0];screenStream.addTrack(cropped);if(current){screenStream.removeTrack(current);if(current!==rawTrack)current.stop();}
    for(const link of state.peers.values())configureScreenSender(link).catch(()=>{});
    screenRegion=region;refreshScreenStage();showToast('Зрители видят только выбранную область','good',{key:'screen-source'});return true;
  }
  function stopRegion(restore=true){
    if(cropTimer){clearInterval(cropTimer);cropTimer=0;}if(cropVideo){cropVideo.srcObject=null;cropVideo=null;}
    if(!restore)return;
    if(rawTrack&&screenStream){const current=screenStream.getVideoTracks()[0];if(current!==rawTrack){screenStream.addTrack(rawTrack);if(current){screenStream.removeTrack(current);current.stop();}for(const link of state.peers.values())configureScreenSender(link).catch(()=>{});}}
    const had=Boolean(screenRegion);rawTrack=null;screenRegion=null;if(had){refreshScreenStage();showToast('Снова показывается весь экран','good',{key:'screen-source'});}
  }
  function bindRegionPick(slot){
    const layer=slot.querySelector('[data-screen-region-pick]'),video=slot.querySelector('.screen-video-wrap video'),box=layer.querySelector('i');let from=null;
    const at=e=>{const b=video.getBoundingClientRect(),r=contentRect(video);return [Math.min(1,Math.max(0,(e.clientX-b.left-r.x)/r.w)),Math.min(1,Math.max(0,(e.clientY-b.top-r.y)/r.h)),r];};
    const show=(a,b,r)=>{const x=Math.min(a[0],b[0]),y=Math.min(a[1],b[1]),w=Math.abs(a[0]-b[0]),h=Math.abs(a[1]-b[1]);box.style.cssText='left:'+(r.x+x*r.w)+'px;top:'+(r.y+y*r.h)+'px;width:'+(w*r.w)+'px;height:'+(h*r.h)+'px;display:block';return {x,y,w,h};};
    layer.onpointerdown=e=>{if(e.button)return;e.preventDefault();layer.setPointerCapture(e.pointerId);from=at(e);};
    layer.onpointermove=e=>{if(from){const p=at(e);show(from,p,p[2]);}};
    layer.onpointerup=e=>{if(!from)return;const p=at(e),region=show(from,p,p[2]);from=null;box.style.display='none';regionPick=false;
      if(region.w<.08||region.h<.08){showToast('Область слишком маленькая — обведи участок побольше','warn');refreshScreenStage();return;}
      startRegion(region);};
  }
  async function snapshot(slot,toChat){
    const video=slot.querySelector('.screen-video-wrap video');if(!video?.videoWidth){showToast('Картинки ещё нет — подожди секунду','warn');return false;}
    const c=document.createElement('canvas');c.width=video.videoWidth;c.height=video.videoHeight;c.getContext('2d').drawImage(video,0,0);
    const blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'));if(!blob)return false;
    if(toChat){if(!shareImage)return false;await shareImage(new File([blob],'voxora-kadr-'+Date.now()+'.png',{type:'image/png'}));return true;}
    try{await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);showToast('Кадр скопирован — вставь его куда нужно (Ctrl+V)','good',{key:'screen-shot'});return true;}
    catch{showToast('Не удалось скопировать кадр в буфер обмена','warn');return false;}
  }
  // The player in a window of its own: second monitor, on top of other windows. Sound stays in the main window.
  function togglePopout(owner,stream){
    if(popout&&!popout.closed){popout.close();popout=null;refreshScreenStage();return;}
    if(!stream){showToast('Картинки ещё нет','warn');return;}
    const w=window.open('about:blank','voxora-screen','width=960,height=560');if(!w){showToast('Не удалось открыть отдельное окно','warn');return;}
    popout=w;popout.ownerId=owner.id;
    const fill=()=>{try{w.document.title='VEYNELO — '+(owner.id===state.selfId?'твой экран':owner.name);w.document.body.style.cssText='margin:0;background:#000;overflow:hidden';
      const v=w.document.createElement('video');v.autoplay=true;v.muted=true;v.playsInline=true;v.style.cssText='width:100vw;height:100vh;object-fit:contain;display:block';v.srcObject=stream;w.document.body.replaceChildren(v);v.play().catch(()=>{});
      v.ondblclick=()=>{w.document.fullscreenElement?w.document.exitFullscreen():v.requestFullscreen().catch(()=>{});};
      w.addEventListener('pagehide',()=>{if(popout===w){popout=null;refreshScreenStage();}});}catch{}};
    fill();setTimeout(fill,60);refreshScreenStage();
  }
  function refreshScreenStage(){
    const button=document.getElementById('shareScreen');
    if(button){button.classList.toggle('active',Boolean(screenStream));button.disabled=screenBusy;button.innerHTML=`${icon('screen')}<small>${screenBusy?'Выбор…':screenStream?'Остановить':'Экран'}</small>`;button.setAttribute('aria-label',screenStream?'Остановить трансляцию':'Показать экран');}
    const slot=document.getElementById('screenStage');if(!slot)return;
    const owners=[...state.participants.values()].filter(peer=>peer.screenSharing);
    const owner=owners.find(peer=>peer.id===stageOwner)||owners.find(peer=>peer.id!==state.selfId)||owners[0];
    stageOwner=owner?.id||'';
    if(popout&&!popout.closed&&(!owner||popout.ownerId!==owner.id)){popout.close();popout=null;}
    if(!owner){drawMode=false;regionPick=false;releasePlayer(slot);slot.hidden=true;slot.classList.remove('screen-mini','screen-pip','screen-collapsed','screen-expanded');slot.replaceChildren();return;}
    slot.hidden=false;
    if(slot.dataset.owner!==owner.id||!slot.querySelector('video')){
      slot.dataset.owner=owner.id;
      releasePlayer(slot);
      slot.innerHTML=`<header class="screen-heading"><div><span class="screen-live">В ЭФИРЕ</span><b data-screen-owner></b><small data-screen-audio-status></small></div><button data-screen-watch></button></header><div class="screen-collapsed-copy"><span>${icon('screen')}</span><div><b>Трансляция доступна</b><p data-screen-collapsed-copy></p></div><button data-screen-start class="secondary-button">Смотреть трансляцию</button></div><div class="screen-video-wrap"><video autoplay playsinline muted></video><p class="screen-waiting">Ожидаем видеопоток…</p><p class="screen-pip-notice">Видео открыто в отдельном окне</p></div><div class="screen-view-controls"><button data-screen-fullscreen aria-label="На весь экран">На весь экран</button><button data-screen-pip>Картинка в картинке</button><button data-screen-mini>Мини-плеер</button></div><footer class="screen-audio-controls"><button data-screen-sound></button><label>Громкость <input data-screen-volume aria-label="Громкость трансляции" type="range" min="0" max="100" value="${screenVolume}"></label><button data-screen-play hidden>Включить просмотр</button></footer>`;
      const setWatching=watching=>{const view=viewFor(owner.id);view.watching=watching;view.mini=false;if(!watching)releasePlayer(slot);refreshScreenStage();};
      slot.querySelector('[data-screen-watch]').onclick=()=>setWatching(!viewFor(owner.id).watching);
      slot.querySelector('[data-screen-start]').onclick=()=>setWatching(true);
      slot.querySelector('[data-screen-fullscreen]').onclick=async()=>{
        if(presentation.active()){await presentation.exit();return;}
        if(document.pictureInPictureElement===slot.querySelector('video')){
          try{await document.exitPictureInPicture();}catch{showToast('Закрой отдельное окно видео перед полноэкранным просмотром.','warn');return;}
        }
        await presentation.enter(slot);
      };
      const fit=document.createElement('button');fit.dataset.screenFit='';fit.type='button';
      slot.querySelector('.screen-view-controls').prepend(fit);
      fit.onclick=()=>{const view=viewFor(owner.id);view.fit=view.fit==='cover'?'contain':'cover';refreshScreenStage();presentation.reveal();};
      const eco=document.createElement('button');eco.dataset.screenEconomy='';eco.type='button';slot.querySelector('.screen-view-controls').append(eco);
      eco.onclick=()=>{const view=viewFor(owner.id);view.economy=!view.economy;sendSignal?.(owner.id,{screenPrefer:view.economy?'low':'full'})?.catch?.(()=>{});refreshScreenStage();};
      const source=document.createElement('button');source.dataset.screenSourceChange='';source.type='button';source.textContent='Сменить окно';source.title='Показать другое окно или экран, не останавливая трансляцию';slot.querySelector('.screen-view-controls').append(source);
      source.onclick=()=>changeScreenSource();
      // 12.0 controls
      const controls=slot.querySelector('.screen-view-controls'),wrap=slot.querySelector('.screen-video-wrap'),add=(name,handler)=>{const b=document.createElement('button');b.type='button';b.dataset[name]='';b.onclick=handler;controls.append(b);return b;};
      wrap.insertAdjacentHTML('beforeend','<canvas data-screen-freeze hidden></canvas><p class="screen-paused-note" hidden>Пауза — ведущий остановил показ</p><canvas data-screen-marks></canvas><div data-screen-region-pick hidden><i></i><span>Обведи область, которую увидят зрители</span></div>');
      slot.querySelector('.screen-heading').insertAdjacentHTML('afterend','<nav class="screen-tabs" data-screen-tabs hidden aria-label="Трансляции в комнате"></nav>');
      wrap.insertAdjacentHTML('afterend','<div class="screen-side" data-screen-side-list hidden></div>');
      add('screenDraw',()=>{drawMode=!drawMode;refreshScreenStage();});
      add('screenMarksAllow',()=>toggleMarksAllowed());
      add('screenPause',()=>togglePause());
      add('screenRegion',()=>{if(screenRegion){stopRegion(true);return;}regionPick=!regionPick;drawMode=false;refreshScreenStage();});
      add('screenShot',()=>snapshot(slot,false)).textContent='Снимок кадра';
      add('screenShotChat',()=>snapshot(slot,true)).textContent='Кадр в чат';
      add('screenPopout',()=>togglePopout(owner,owner.id===state.selfId?screenStream:remoteScreens.get(owner.id)));
      // Four things stay at hand; the rest lives in «Ещё» (the buttons keep their own hidden state — the menu only shows or hides them).
      const more=document.createElement('div');more.className='screen-more';more.dataset.screenMore='';more.hidden=true;more.setAttribute('role','menu');
      for(const sel of ['[data-screen-fit]','[data-screen-pip]','[data-screen-economy]','[data-screen-source-change]','[data-screen-region]','[data-screen-marks-allow]','[data-screen-shot]','[data-screen-shot-chat]','[data-screen-popout]']){const b=controls.querySelector(sel);if(b){b.setAttribute('role','menuitem');more.append(b);}}
      const moreToggle=document.createElement('button');moreToggle.type='button';moreToggle.dataset.screenMoreToggle='';moreToggle.setAttribute('aria-haspopup','menu');moreToggle.setAttribute('aria-expanded','false');moreToggle.textContent='Ещё';
      controls.append(moreToggle,more);
      const closeMore=()=>{if(more.hidden)return;more.hidden=true;moreToggle.setAttribute('aria-expanded','false');document.removeEventListener('pointerdown',awayMore,true);};
      const awayMore=e=>{if(!more.contains(e.target)&&e.target!==moreToggle)closeMore();};
      moreToggle.onclick=()=>{if(!more.hidden)return closeMore();more.hidden=false;moreToggle.setAttribute('aria-expanded','true');document.addEventListener('pointerdown',awayMore,true);more.querySelector('button:not([hidden]):not(:disabled)')?.focus();};
      more.addEventListener('click',e=>{if(e.target.closest('button'))setTimeout(closeMore,0);});
      more.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeMore();moreToggle.focus();}});
      bindMarks(slot);bindRegionPick(slot);
      slot.querySelector('[data-screen-pip]').onclick=async()=>{const target=slot.querySelector('video');try{if(document.pictureInPictureElement===target)await document.exitPictureInPicture();else{if(presentation.active())await presentation.exit();await target.requestPictureInPicture();}}catch{showToast('Не удалось открыть отдельное окно. Попробуй мини-плеер или дождись изображения.','warn');}};
      slot.querySelector('[data-screen-mini]').onclick=()=>{const view=viewFor(owner.id);view.mini=!view.mini;refreshScreenStage();};
      const target=slot.querySelector('video');target.ondblclick=()=>slot.querySelector('[data-screen-fullscreen]').click();target.onloadedmetadata=refreshScreenStage;target.onresize=refreshScreenStage;target.addEventListener('enterpictureinpicture',refreshScreenStage);target.addEventListener('leavepictureinpicture',refreshScreenStage);
      slot.querySelector('[data-screen-sound]').onclick=()=>{if(owner.id===state.selfId)toggleBroadcastAudio();else{screenListenMuted=!screenListenMuted;refreshScreenStage();}};
      slot.querySelector('[data-screen-volume]').oninput=event=>{screenVolume=Number(event.target.value);try{localStorage.setItem('voxora-screen-volume',String(screenVolume));}catch{}refreshScreenStage();};
      slot.querySelector('[data-screen-play]').onclick=()=>{const video=slot.querySelector('video');video.play().then(()=>{slot.querySelector('[data-screen-play]').hidden=true;}).catch(()=>showToast('Браузер не разрешил воспроизведение. Проверь разрешения звука.','warn'));};
    }
    slot.querySelector('[data-screen-owner]').textContent=owner.id===state.selfId?'Твой экран':owner.name;
    const video=slot.querySelector('video'),stream=owner.id===state.selfId?screenStream:remoteScreens.get(owner.id);
    const isSelf=owner.id===state.selfId;
    const view=viewFor(owner.id),pip=document.pictureInPictureElement===video;
    slot.dataset.fit=view.fit==='cover'?'cover':'contain';
    const fit=slot.querySelector('[data-screen-fit]');fit.textContent=view.fit==='cover'?'Вписать целиком':'Заполнить экран';fit.title=view.fit==='cover'?'Показать весь кадр без обрезки':'Заполнить область без полос: края изображения могут быть обрезаны';fit.setAttribute('aria-pressed',String(view.fit==='cover'));
    slot.classList.toggle('screen-collapsed',!view.watching);slot.classList.toggle('screen-mini',view.watching&&view.mini&&!pip);slot.classList.toggle('screen-pip',pip);
    slot.querySelector('[data-screen-watch]').textContent=view.watching?(isSelf?'Скрыть превью':'Не смотреть'):(isSelf?'Показать превью':'Смотреть');
    slot.querySelector('[data-screen-collapsed-copy]').textContent=isSelf?'Ты продолжаешь передавать экран. Скрыто только локальное превью.':'Просмотр и звук выключены у тебя. Голосовой канал продолжает работать.';
    slot.querySelector('[data-screen-start]').textContent=isSelf?'Показать превью':'Смотреть трансляцию';
    slot.querySelector('[data-screen-mini]').textContent=view.mini?'Вернуть в комнату':'Мини-плеер';
    {const e0=slot.querySelector('[data-screen-economy]');if(e0&&!isSelf&&sendSignal&&!view.economy&&!view.ecoAuto&&(()=>{try{return localStorage.getItem('voxora-screen-view-low')==='1';}catch{return false;}})()){view.ecoAuto=true;setTimeout(()=>e0.click(),0);}}
      const eco=slot.querySelector('[data-screen-economy]');if(eco){eco.hidden=isSelf||!sendSignal;eco.textContent=view.economy?'Полное качество':'Экономия трафика';eco.title=view.economy?'Вернуть полное разрешение':'Получать картинку в половинном разрешении — меньше трафика, остальным зрителям без изменений';eco.setAttribute('aria-pressed',String(Boolean(view.economy)));}
    const src=slot.querySelector('[data-screen-source-change]');if(src)src.hidden=!isSelf;
    const pipButton=slot.querySelector('[data-screen-pip]');const pipSupported=Boolean(document.pictureInPictureEnabled&&video.requestPictureInPicture);
    pipButton.textContent=pip?'Вернуть из PiP':'Картинка в картинке';pipButton.disabled=!pipSupported||!view.watching||video.readyState<1;pipButton.title=pipSupported?'Отдельное окно поверх других приложений':'Браузер не поддерживает PiP; используй мини-плеер';
    slot.querySelector('[data-screen-fullscreen]').disabled=!view.watching;onStageFullscreen();
    video.muted=isSelf||Boolean(state.deafened)||screenListenMuted||!owner.screenAudio;video.volume=screenVolume/100;
    if(routeOutput)routeOutput(video).catch(()=>showToast('Не удалось выбрать аудиовыход трансляции','warn',{key:'audio-output'}));
    else if(typeof video.setSinkId==='function'&&video.sinkId!==(state.selectedOutput||''))video.setSinkId(state.selectedOutput||'').catch(()=>{});
    const sound=slot.querySelector('[data-screen-sound]');sound.textContent=isSelf?(owner.screenAudio?'Выключить передачу звука':'Включить передачу звука'):(screenListenMuted?'Слушать трансляцию':'Заглушить трансляцию');
    sound.disabled=isSelf?!stream?.getAudioTracks().some(track=>track.readyState==='live'):!owner.screenAudio;
    sound.hidden=sound.disabled;
    sound.setAttribute('aria-pressed',String(isSelf?Boolean(owner.screenAudio):!screenListenMuted));
    slot.querySelector('[data-screen-volume]').closest('label').hidden=isSelf||!owner.screenAudio;
    const capture=stream?.getVideoTracks()[0]?.getSettings?.()||{};
    const audioStatus=slot.querySelector('[data-screen-audio-status]');
    let statusCopy=audioStatus.querySelector('[data-screen-status-copy]');
    if(!statusCopy){statusCopy=document.createElement('span');statusCopy.dataset.screenStatusCopy='';const live=audioStatus.querySelector('[data-screen-live]');audioStatus.replaceChildren(statusCopy,...(live?[live]:[]));}
    statusCopy.textContent=`${owner.screenAudio?'Со звуком':'Без звука'} · ${video.videoWidth||capture.width||'—'} × ${video.videoHeight||capture.height||'—'}${isSelf?` · захват ${Math.round(capture.frameRate||0)} FPS / цель ${screenQuality.fps}`:''}`;
    watchScreenStats(slot,owner.id,isSelf);
    { const t=slot.querySelector('[data-screen-more-toggle]'),m=slot.querySelector('[data-screen-more]'); if(t&&m){ t.hidden=!view.watching; if(!view.watching)m.hidden=true; } }
    {
      // Tabs: whose screen is on the stage; «Рядом» puts the others next to it.
      const tabs=slot.querySelector('[data-screen-tabs]'),key=owners.map(p=>p.id+':'+p.name).join('|')+'|'+owner.id+'|'+sideBySide;
      tabs.hidden=owners.length<2;
      if(tabs.dataset.key!==key){tabs.dataset.key=key;tabs.innerHTML=owners.map(p=>'<button type="button" data-screen-tab="'+esc(p.id)+'" aria-pressed="'+(p.id===owner.id)+'">'+icon('screen')+'<span>'+(p.id===state.selfId?'Твой экран':esc(p.name))+'</span></button>').join('')+'<button type="button" data-screen-side aria-pressed="'+sideBySide+'" title="Показать остальные трансляции рядом с выбранной">Рядом</button>';
        tabs.querySelectorAll('[data-screen-tab]').forEach(b=>b.onclick=()=>{stageOwner=b.dataset.screenTab;drawMode=false;regionPick=false;viewFor(stageOwner).watching=true;refreshScreenStage();});
        tabs.querySelector('[data-screen-side]').onclick=()=>{sideBySide=!sideBySide;refreshScreenStage();};}
      const side=slot.querySelector('[data-screen-side-list]'),others=sideBySide&&view.watching?owners.filter(p=>p.id!==owner.id):[];
      side.hidden=!others.length;slot.classList.toggle('screen-has-side',others.length>0);
      const sideKey=others.map(p=>p.id).join('|');
      if(side.dataset.key!==sideKey){side.dataset.key=sideKey;side.replaceChildren(...others.map(p=>{const b=document.createElement('button');b.type='button';b.className='screen-side-item';b.dataset.screenSideOwner=p.id;b.title='Показать крупно';b.innerHTML='<video autoplay playsinline muted></video><span></span>';b.onclick=()=>{stageOwner=p.id;refreshScreenStage();};return b;}));}
      for(const b of side.children){const p=state.participants.get(b.dataset.screenSideOwner),st=p?.id===state.selfId?screenStream:remoteScreens.get(p?.id),v=b.querySelector('video');b.querySelector('span').textContent=p?.id===state.selfId?'Твой экран':p?.name||'';if(v.srcObject!==(st||null)){v.srcObject=st||null;if(st)v.play().catch(()=>{});}}
      // Marks.
      const allowed=isSelf||owner.screenMarks!==false,draw=slot.querySelector('[data-screen-draw]'),canvas=slot.querySelector('[data-screen-marks]');
      if(!allowed||!view.watching||regionPick)drawMode=false;
      draw.hidden=!view.watching||!sendSignal;draw.disabled=!allowed;draw.textContent=drawMode?'Закончить рисовать':'Указка и рисование';draw.setAttribute('aria-pressed',String(drawMode));
      draw.title=allowed?'Щёлкни по картинке — метка, проведи — линия. Видят все, исчезает через несколько секунд':'Ведущий выключил метки зрителей';
      canvas.classList.toggle('is-drawing',drawMode);slot.classList.toggle('screen-drawing',drawMode);
      const allow=slot.querySelector('[data-screen-marks-allow]');allow.hidden=!isSelf;allow.textContent=owner.screenMarks===false?'Разрешить метки зрителей':'Запретить метки зрителей';allow.setAttribute('aria-pressed',String(owner.screenMarks!==false));
      // Pause: the presenter's button; viewers keep the last frame under a note.
      const pause=slot.querySelector('[data-screen-pause]');pause.hidden=!isSelf;pause.textContent=screenPaused?'Продолжить показ':'Пауза';pause.setAttribute('aria-pressed',String(screenPaused));
      const freeze=slot.querySelector('[data-screen-freeze]'),note=slot.querySelector('.screen-paused-note'),paused=Boolean(owner.screenPaused);
      if(paused&&freeze.hidden&&!isSelf&&video.videoWidth){freeze.width=video.videoWidth;freeze.height=video.videoHeight;freeze.getContext('2d').drawImage(video,0,0);}
      freeze.hidden=!paused||isSelf||!freeze.width;note.hidden=!paused;note.textContent=isSelf?'Пауза — зрители видят последний кадр':'Пауза — ведущий остановил показ';
      slot.classList.toggle('screen-paused',paused);
      // Region.
      const region=slot.querySelector('[data-screen-region]');region.hidden=!isSelf;region.textContent=screenRegion?'Показать весь экран':regionPick?'Отменить выбор области':'Показать область';region.setAttribute('aria-pressed',String(Boolean(screenRegion)));
      slot.querySelector('[data-screen-region-pick]').hidden=!(isSelf&&regionPick&&view.watching);
      // Snapshot and the window of its own.
      slot.querySelector('[data-screen-shot]').hidden=!view.watching;
      slot.querySelector('[data-screen-shot-chat]').hidden=!view.watching||!shareImage;
      const pop=slot.querySelector('[data-screen-popout]');pop.hidden=!view.watching;pop.textContent=popout&&!popout.closed?'Закрыть отдельное окно':'В отдельном окне';pop.title='Плеер в своём окне: его можно перенести на второй монитор, оно остаётся поверх других окон';
      if(marks.length&&!marksFrame)marksFrame=requestAnimationFrame(drawMarks);
    }
    const playbackStream=view.watching?stream:null;
    if(video.srcObject!==playbackStream){video.srcObject=playbackStream||null;}
    if(!view.watching){video.muted=true;video.pause();}
    if(playbackStream&&video.paused)video.play().then(()=>{const button=slot.querySelector('[data-screen-play]');if(button)button.hidden=true;}).catch(()=>{const button=slot.querySelector('[data-screen-play]');if(button)button.hidden=!view.watching;});
    const track=stream?.getVideoTracks()[0];slot.classList.toggle('screen-ready',Boolean(track&&track.readyState==='live'&&!track.muted));
  }
  function mountRoom(retainedStage=null){
    if(!stageListener){document.addEventListener('fullscreenchange',onStageFullscreen);document.addEventListener('keydown',onScreenEscape);stageListener=true;}
    syncAutomaticActivity();
    const self=state.participants.get(state.selfId);
    if(self?.screenSharing&&!screenStream&&!screenBusy){self.screenSharing=false;api('/api/screen',{...auth(),active:false}).catch(()=>{});}
    const controls=document.querySelector('.main-controls');
    {const shareHtml=`<button id="shareScreen" data-dock-group="voice" class="round-control" aria-label="Показать экран">${icon('screen')}<small>Экран</small></button>`,after=controls?.querySelector('#deafen');if(after)after.insertAdjacentHTML('afterend',shareHtml);else controls?.insertAdjacentHTML('beforeend',shareHtml);}   // 14.0: third in the bar, by how often it is used
    document.getElementById('shareScreen')?.addEventListener('click',toggleScreen);
    if(retainedStage)document.querySelector('.room-content')?.prepend(retainedStage);
    else document.querySelector('.room-content')?.insertAdjacentHTML('afterbegin','<section id="screenStage" class="screen-stage" hidden></section>');
    const management=document.querySelector('.room-control-category');
    management?.insertAdjacentHTML('beforebegin',`<button id="roomDirectory" class="andu-channel"><span>${icon('users')}</span><b>Комнаты сервера</b></button><button id="gameActivity" class="andu-channel"><span>${icon('game')}</span><b>Игровая активность</b></button>`);
    document.getElementById('roomDirectory')?.addEventListener('click',openDirectory);document.getElementById('gameActivity')?.addEventListener('click',openActivity);
    document.getElementById('roomDirectory')?.insertAdjacentHTML('afterend','<nav id="inlineServerRooms" class="desk-room-navigation" aria-label="Голосовые комнаты сервера"></nav>');void refreshDirectory();
    refreshScreenStage();
  }
  function closePeer(peerId){const stream=remoteScreens.get(peerId);stream?.getTracks().forEach(track=>{track.onmute=null;track.onunmute=null;track.onended=null;});remoteScreens.delete(peerId);refreshScreenStage();}
  function cleanup(){roomSwitchClose?.(false);releasePlayer(document.getElementById('screenStage'));screenViews.clear();document.removeEventListener('fullscreenchange',onStageFullscreen);document.removeEventListener('keydown',onScreenEscape);stageListener=false;micClose?.();stopScreen(false);for(const id of remoteScreens.keys())closePeer(id);document.querySelectorAll('.game-activity-modal [data-feature-close],.room-directory-modal [data-feature-close],.screen-options-modal [data-feature-close]').forEach(button=>button.click());}
  setInterval(()=>{if(state.phase==='lobby'&&!document.hidden)refreshDirectory();},15000);
  setInterval(syncAutomaticActivity,5000);
  return {adaptStep:screenAdaptStep,prepareScreenTransceiver:(transceiver,_preset,options={})=>preferScreenCodecs(transceiver,options.order),tuneScreenSdp:sdp=>tuneVideoSdp(sdp,screenStartBitrate(screenQuality)),adaptNext:screenAdaptNext,rooms:()=>directory.slice(),openRoom:id=>selectRoom(id),setViewerPreference,changeScreenSource,receiveMark,startRegion,stopRegion,togglePause,hardwareEncoders:()=>({...hardwareEncoders}),mountLobby,mountRoom,mountSettings,openMicCheck,openDirectory,openActivity,activityMarkup,configureScreenSender,attachScreenTrack,refreshScreenStage,toggleScreen,startScreen,stopScreen,closePeer,cleanup,refreshDirectory,outputTargets:()=>[...micOutputs,document.querySelector('#screenStage video')]};
}

import {createMicrophoneMonitor,createCollaborationFeatures,bindAnswerMedia,screenCaptureOptions,screenQualityProfile} from '/collaboration.js';
const result=document.getElementById('results');
const log=text=>{result.textContent+=`${text}\n`;};
const check=(condition,label)=>{if(!condition)throw new Error(label);log(`PASS · ${label}`);};
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(test,label){for(let i=0;i<80;i++){if(await test())return;await wait(100);}throw new Error(`Timeout: ${label}`);}
function speech(pc,track,stream){const t=pc.addTransceiver(track,{direction:'sendrecv',streams:[stream]});const codecs=RTCRtpReceiver.getCapabilities('audio').codecs;const opus=codecs.filter(codec=>codec.mimeType.toLowerCase()==='audio/opus');if(opus.length)t.setCodecPreferences(opus);}
async function negotiate(a,b,stream){const qa=[],qb=[];a.onicecandidate=({candidate})=>{if(candidate)b.remoteDescription?b.addIceCandidate(candidate).catch(()=>{}):qb.push(candidate);};b.onicecandidate=({candidate})=>{if(candidate)a.remoteDescription?a.addIceCandidate(candidate).catch(()=>{}):qa.push(candidate);};await a.setLocalDescription(await a.createOffer());await b.setRemoteDescription(a.localDescription);await bindAnswerMedia(b,stream.getAudioTracks()[0],stream);await b.setLocalDescription(await b.createAnswer());await a.setRemoteDescription(b.localDescription);await Promise.all([...qa.map(c=>a.addIceCandidate(c)),...qb.map(c=>b.addIceCandidate(c))]);await until(()=>a.connectionState==='connected','Peer connection');}
async function incoming(pc,kind){const stats=await pc.getStats();return [...stats.values()].find(stat=>stat.type==='inbound-rtp'&&stat.kind===kind)||{};}
document.getElementById('runTests').onclick=async event=>{
  event.target.disabled=true;result.textContent='';let context,monitor,features,viewer,a,b,paint,receiveContext;const receivers=[];
  try{
    context=new AudioContext();await context.resume();const oscillator=context.createOscillator(),gain=context.createGain(),destination=context.createMediaStreamDestination();oscillator.frequency.value=330;gain.gain.value=.12;oscillator.connect(gain);gain.connect(destination);oscillator.start();
    let peak=0;
    monitor=await createMicrophoneMonitor({stream:destination.stream.clone(),addSpeechTransceiver:speech,bitrate:64000,initialVolume:0,onLevel:value=>{peak=Math.max(peak,value);}});
    await until(()=>peak>.1,'decoded microphone audio');const micStats=await incoming(monitor.receiver,'audio');
    check(micStats.bytesReceived>0&&peak>.1,'WebRTC/Opus loopback receives and decodes audio');
    const monitorTrack=monitor.sender.getSenders()[0].track;monitor.stop();
    check(monitor.sender.connectionState==='closed'&&monitor.receiver.connectionState==='closed'&&monitorTrack.readyState==='ended','Microphone check releases tracks and both connections');
    const abortedStream=destination.stream.clone(),controller=new AbortController();controller.abort();
    try{await createMicrophoneMonitor({stream:abortedStream,addSpeechTransceiver:speech,bitrate:64000,signal:controller.signal});throw new Error('Abort not enforced');}catch(error){check(abortedStream.getTracks().every(track=>track.readyState==='ended'),'Cancelled microphone check releases capture');}
    check(screenCaptureOptions().audio===false&&screenCaptureOptions({audio:true}).systemAudio==='exclude','System-wide audio is excluded, never a fallback');
    for(const quality of [480,720,1080])for(const fps of [30,60]){const value=screenCaptureOptions({quality,fps});check(value.video.height.max===quality&&value.video.frameRate.max===fps&&screenQualityProfile({quality,fps}).fps===fps,`Capture configuration ${quality}p / ${fps}`);}
    a=new RTCPeerConnection({iceServers:[]});b=new RTCPeerConnection({iceServers:[]});speech(a,destination.stream.getAudioTracks()[0],destination.stream);const screenSender=a.addTransceiver('video',{direction:'sendrecv'}).sender;const screenAudioSender=a.addTransceiver('audio',{direction:'sendrecv'}).sender;
    b.ontrack=event=>{if(event.track.kind==='audio'){const audio=new Audio();audio.autoplay=true;audio.volume=0;audio.srcObject=new MediaStream([event.track]);receivers.push(audio);audio.play().catch(error=>log(`playback: ${error.message}`));}};await negotiate(a,b,destination.stream.clone());
    await until(async()=>Number((await incoming(a,'audio')).bytesReceived)>0&&Number((await incoming(b,'audio')).bytesReceived)>0,'bidirectional voice');
    check(a.getTransceivers().length===3&&b.getTransceivers().length===3&&[...a.getTransceivers(),...b.getTransceivers()].every(t=>t.currentDirection==='sendrecv'),'Three negotiated slots: voice, video, independent presentation audio');
    const originalSdp=a.localDescription.sdp,voiceTrack=a.getSenders()[0].track;
    const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=720;const ctx=canvas.getContext('2d');let frame=0;
    paint=setInterval(()=>{ctx.fillStyle=frame%2?'#303a78':'#334e69';ctx.fillRect(0,0,1280,720);ctx.fillStyle='#fff';ctx.font='40px sans-serif';ctx.fillText(`Voxora screen test · ${frame++}`,70,120);},50);
    const session={phase:'room',selfId:'self',participants:new Map([['self',{id:'self',name:'QA presenter',screenSharing:false}]]),peers:new Map([['viewer',{pc:a,screenSender,screenAudioSender}]])};
    const calls=[];const deps={state:session,esc:value=>String(value).replace(/[&<>\"]/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[char])),icon:()=>'',api:async(path,body)=>{calls.push({path,body});return{ok:true};},auth:()=>({peerId:'self',token:'test'}),showToast:()=>{},openMicrophone:()=>{},addSpeechTransceiver:speech,audioBitrateTarget:()=>64000,renderLobby:()=>{},leaveRoom:()=>{},refreshParticipantGrid:()=>{},captureScreen:async()=>canvas.captureStream(20)};
    deps.captureScreen=async()=>new MediaStream([...canvas.captureStream(20).getVideoTracks(),...destination.stream.clone().getAudioTracks()]);
    features=createCollaborationFeatures(deps);features.mountRoom();await features.startScreen({audio:true});
    await until(async()=>Number((await incoming(b,'video')).framesDecoded)>5,'screen frames');
    check(Number((await incoming(b,'video')).framesDecoded)>5,'Screen track produces decoded video on receiving peer');
    const presentationMid=b.getTransceivers().filter(t=>t.receiver.track.kind==='audio')[1].mid;
    const presentationStats=async()=>[...(await b.getStats()).values()].find(s=>s.type==='inbound-rtp'&&s.kind==='audio'&&s.mid===presentationMid);
    receiveContext=new AudioContext();await receiveContext.resume();const receivedTrack=b.getTransceivers().filter(t=>t.receiver.track.kind==='audio')[1].receiver.track;
    const audioSource=receiveContext.createMediaStreamSource(new MediaStream([receivedTrack])),meter=receiveContext.createAnalyser();audioSource.connect(meter);const samples=new Float32Array(meter.fftSize);
    const decodedLevel=()=>{meter.getFloatTimeDomainData(samples);return Math.sqrt(samples.reduce((sum,x)=>sum+x*x,0)/samples.length);};
    await until(()=>decodedLevel()>.01,'decoded independent screen audio');
    voiceTrack.enabled=false;const bytesBefore=(await presentationStats()).bytesReceived;await wait(400);
    check(decodedLevel()>.01&&(await presentationStats()).bytesReceived>bytesBefore&&screenAudioSender.track.enabled,'Decoded screen audio remains audible while microphone is muted');voiceTrack.enabled=true;
    check(document.querySelector('#screenStage video').muted,'Presenter preview never plays back its own system audio');
    const voiceBefore=Number((await incoming(b,'audio')).bytesReceived||0);await features.stopScreen();await wait(250);
    check(a.localDescription.sdp===originalSdp&&voiceTrack.readyState==='live'&&voiceTrack.enabled,'Stopping screen preserves voice and avoids renegotiation');
    check(!screenSender.track&&!screenAudioSender.track&&!session.participants.get('self').screenSharing&&calls.at(-1).body.active===false,'Screen stop clears both senders, UI and server status');
    for(const quality of [480,720,1080])for(const fps of [30,60]){
      await features.startScreen({audio:true,quality,fps});const encoding=screenSender.getParameters().encodings[0];
      check(encoding.maxFramerate===fps&&encoding.maxBitrate===screenQualityProfile({quality,fps}).bitrate,`Live sender applies ${quality}p / ${fps} FPS bitrate and frame limit`);
      await features.stopScreen();
    }
    await features.startScreen({audio:true});const captured=screenSender.track;await wait(400);
    check(Number((await incoming(b,'audio')).bytesReceived)>voiceBefore,'Voice packets continue through screen stop/restart');
    captured.dispatchEvent(new Event('ended'));await until(()=>!screenSender.track,'OS ended event');
    check(!screenSender.track&&captured.readyState==='ended','Native track-ended event stops the presentation');
    const viewerState={phase:'room',selfId:'viewer',participants:new Map([['self',{id:'self',name:'Presenter',screenSharing:true,screenAudio:true}]]),peers:new Map(),deafened:false};
    viewer=createCollaborationFeatures({...deps,state:viewerState});
    viewer.attachScreenTrack('self',receivedTrack);
    viewer.attachScreenTrack('self',b.getTransceivers().find(t=>t.receiver.track.kind==='video').receiver.track);
    const playback=document.querySelector('#screenStage video'),volume=document.querySelector('[data-screen-volume]');
    check(playback.paused&&playback.srcObject===null,'Remote presentation is opt-in, initially paused and detached');
    document.querySelector('[data-screen-start]').click();
    check(Boolean(playback.srcObject),'Watch attaches remote stream');
    volume.value='35';volume.dispatchEvent(new Event('input',{bubbles:true}));
    check(Math.abs(playback.volume-.35)<.001,'Viewer volume slider changes actual media-element volume');
    document.querySelector('[data-screen-sound]').click();check(playback.muted,'Viewer can mute only presentation audio');
    document.querySelector('[data-screen-sound]').click();check(!playback.muted,'Viewer can restore presentation audio');
    document.querySelector('[data-screen-mini]').click();check(document.querySelector('#screenStage').classList.contains('screen-mini'),'Mini player opens');
    viewer.refreshScreenStage();check(document.querySelector('#screenStage video')===playback&&document.querySelector('#screenStage').classList.contains('screen-mini'),'Room refresh retains video identity and mini state');
    document.querySelector('[data-screen-mini]').click();check(!document.querySelector('#screenStage').classList.contains('screen-mini'),'Mini player returns to room');
    const liveTracks=playback.srcObject.getTracks();
    document.querySelector('[data-screen-watch]').click();viewer.refreshScreenStage();
    check(playback.paused&&playback.muted&&playback.srcObject===null,'Not watching remains paused, muted and detached through refresh');
    check(liveTracks.every(track=>track.readyState==='live')&&voiceTrack.readyState==='live','Opt-out preserves media tracks and voice call');
    document.querySelector('[data-screen-start]').click();check(playback.srcObject.getTracks().every(track=>liveTracks.includes(track)),'Resume uses original live tracks');
    viewerState.deafened=true;viewer.refreshScreenStage();check(playback.muted,'Deafen also mutes presentation audio');
    document.documentElement.classList.add('compact-room');
    const ratios=[...document.querySelectorAll('#avatarFixtures .avatar-stage')].map(el=>{const rect=el.getBoundingClientRect();return rect.width/rect.height;});
    check(ratios.every(ratio=>Math.abs(ratio-1)<.02),'Compact/sidebar avatars remain square under flex pressure');
    log('ALL MEDIA CHECKS PASSED');document.body.dataset.result='passed';
  }catch(error){log(`FAIL · ${error.message}`);document.body.dataset.result='failed';console.error(error);}
  finally{clearInterval(paint);viewer?.cleanup();features?.cleanup();monitor?.stop();receivers.forEach(audio=>{audio.pause();audio.srcObject=null;});a?.close();b?.close();receiveContext?.close();context?.close();event.target.disabled=false;}
};

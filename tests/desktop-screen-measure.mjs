// Screen share, measured: a moving 1080p/60 source (scrolling text + motion) goes through the real sender setup
// (collaboration.js startScreen) into a second RTCPeerConnection. For each preset prints what the viewer actually
// gets after 2, 5 and 10 seconds: resolution, frames per second, bitrate, codec, encoder, limitation reason.
// VOXORA_SCREEN_LIMITS=1 fails when the 10-second numbers are below the thresholds.
import {app,BrowserWindow} from 'electron';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-screen-measure-')));
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';let code=1;
const ORDER=process.env.VOXORA_SCREEN_CODEC?process.env.VOXORA_SCREEN_CODEC.split(','):null;
// VOXORA_SCREEN_PRESETS=1440x60,2160x30 measures other sizes; VOXORA_SCREEN_SOURCE=3840x2160 sets the size of the source picture.
const PRESETS=process.env.VOXORA_SCREEN_PRESETS?process.env.VOXORA_SCREEN_PRESETS.split(',').map(x=>{const [q,f]=x.split('x').map(Number);return {quality:q,fps:f,priority:'motion'};}):[{quality:1080,fps:30,priority:'detail'},{quality:1080,fps:60,priority:'motion'},{quality:720,fps:60,priority:'motion'}];
const SRC=(process.env.VOXORA_SCREEN_SOURCE||'1920x1080').split('x').map(Number);
async function run(){try{
 await import('../desktop/main.mjs');let window;
 for(let i=0;i<100;i++){window=BrowserWindow.getAllWindows()[0];if(window&&!window.webContents.isLoading())break;await new Promise(r=>setTimeout(r,100));}
 window.webContents.setBackgroundThrottling(false);window.setOpacity(0);window.setSkipTaskbar(true);window.showInactive();
 const bad=[];
 for(const preset of PRESETS){
  const result=await window.webContents.executeJavaScript(`(async()=>{
   const preset=${JSON.stringify(preset)};const SW=${SRC[0]},SH=${SRC[1]};const ORDER=${JSON.stringify(ORDER)};
   const {createCollaborationFeatures}=await import('/collaboration.js');
   const a=new RTCPeerConnection({iceServers:[]}),b=new RTCPeerConnection({iceServers:[]});const pa=[],pb=[];
   a.onicecandidate=({candidate})=>{if(candidate)b.remoteDescription?b.addIceCandidate(candidate):pb.push(candidate);};
   b.onicecandidate=({candidate})=>{if(candidate)a.remoteDescription?a.addIceCandidate(candidate):pa.push(candidate);};
   const transceiver=a.addTransceiver('video',{direction:'sendonly'}),sender=transceiver.sender;
   const video=document.createElement('video');video.muted=true;video.autoplay=true;video.playsInline=true;
   b.ontrack=({track})=>{video.srcObject=new MediaStream([track]);video.play().catch(()=>{});};
   const canvas=document.createElement('canvas');canvas.width=SW;canvas.height=SH;const ctx=canvas.getContext('2d');let n=0;
   const draw=()=>{n++;ctx.fillStyle='#1b2430';ctx.fillRect(0,0,SW,SH);
     for(let i=0;i<24;i++){ctx.fillStyle='hsl('+((i*15+n*3)%360)+' 70% 55%)';ctx.fillRect((i*83+n*7)%SW,(i*41+n*5)%SH,140*SW/1920,90*SH/1080);}
     ctx.fillStyle='#fff';ctx.font='28px monospace';for(let r=0;r<22;r++)ctx.fillText('VEYNELO screen share line '+r+' frame '+n+' The quick brown fox jumps over the lazy dog 0123456789',40,60+r*46-(n*2%46));};
   const timer=setInterval(draw,1000/60);
   const stream=canvas.captureStream(60),track=stream.getVideoTracks()[0];
   const state={phase:'room',selfId:'qa',participants:new Map([['qa',{id:'qa',name:'QA'}]]),peers:new Map([['remote',{screenSender:sender,pc:a,screenTransceiver:transceiver}]])},warnings=[];
   const features=createCollaborationFeatures({state,esc:String,icon:()=>'',api:async()=>({ok:true}),auth:()=>({}),showToast:(m,t)=>{if(t==='warn')warnings.push(m);},captureScreen:async()=>stream});
   const out={preset,samples:[],warnings};
   try{
    out.caps=[...new Set((RTCRtpReceiver.getCapabilities("video")?.codecs||[]).map(c=>c.mimeType.split("/")[1]))].join(",");out.sendCaps=[...new Set((RTCRtpSender.getCapabilities("video")?.codecs||[]).map(c=>c.mimeType.split("/")[1]))].join(",");features.prepareScreenTransceiver?.(transceiver,preset,""||ORDER?{order:ORDER}:{});
    const offer=await a.createOffer();await a.setLocalDescription(features.tuneScreenSdp?{type:offer.type,sdp:features.tuneScreenSdp(offer.sdp,preset)}:offer);
    await b.setRemoteDescription(a.localDescription);const answer=await b.createAnswer();await b.setLocalDescription(answer);
    await a.setRemoteDescription(features.tuneScreenSdp?{type:answer.type,sdp:features.tuneScreenSdp(b.localDescription.sdp,preset)}:b.localDescription);
    await Promise.all([...pa.map(x=>a.addIceCandidate(x)),...pb.map(x=>b.addIceCandidate(x))]);
    await features.startScreen(preset);
    const read=async()=>{const sr=[...(await sender.getStats()).values()],rr=[...(await b.getStats()).values()];
      const o=sr.find(x=>x.type==='outbound-rtp'&&x.kind==='video')||{},i=rr.find(x=>x.type==='inbound-rtp'&&x.kind==='video')||{},codec=sr.find(x=>x.id===o.codecId)||{};
      return {t:performance.now(),bytes:o.bytesSent||0,framesDecoded:i.framesDecoded||0,w:i.frameWidth||0,h:i.frameHeight||0,sentW:o.frameWidth||0,sentFps:o.framesPerSecond||0,codec:(codec.mimeType||'').replace('video/',''),impl:o.encoderImplementation||'',limit:o.qualityLimitationReason||'',dropped:i.framesDropped||0,target:o.targetBitrate||0};};
    let prev=await read();
    for(const at of [2000,5000,10000]){const wait=at-(out.samples.at(-1)?.at||0);await new Promise(r=>setTimeout(r,wait));const cur=await read(),dt=(cur.t-prev.t)/1000;
      out.samples.push({at,w:cur.w,h:cur.h,fps:+((cur.framesDecoded-prev.framesDecoded)/dt).toFixed(1),mbps:+((cur.bytes-prev.bytes)*8/dt/1e6).toFixed(2),codec:cur.codec,impl:cur.impl,limit:cur.limit,sentFps:cur.sentFps,target:+(cur.target/1e6).toFixed(1)});prev=cur;}
    out.params=sender.getParameters().encodings?.[0];out.hint=track.contentHint;out.degradation=sender.getParameters().degradationPreference;
    await features.stopScreen(false);return out;
   }finally{clearInterval(timer);stream.getTracks().forEach(t=>t.stop());video.pause();video.srcObject=null;a.close();b.close();}
  })()`,true);
  const name=`${preset.quality}p/${preset.fps} ${preset.priority}`;
  for(const s of result.samples)console.log('SCREEN',name.padEnd(18),`${String(s.at/1000).padStart(2)}s`,`${s.w}x${s.h}`,`${s.fps} fps`,`${s.mbps} Mbit/s`,s.codec,s.impl,`limit=${s.limit}`,`target=${s.target}`);
  if(preset===PRESETS[0])console.log('SCREEN codecs receive:',result.caps,'| send:',result.sendCaps);
  console.log('SCREEN',name.padEnd(18),'params',JSON.stringify(result.params),'hint='+result.hint,'degradation='+result.degradation,result.warnings.length?'warnings='+result.warnings.join('; '):'');
  const last=result.samples.at(-1),early=result.samples[0];
  const wantH=preset.quality,wantFps=preset.fps*.8;
  if(last.h<wantH*.95)bad.push(`${name}: ${last.w}x${last.h} after 10 s (want ${wantH}p)`);
  if(last.fps<wantFps)bad.push(`${name}: ${last.fps} fps after 10 s (want ≥ ${wantFps})`);
  if(early.fps<preset.fps*.5)bad.push(`${name}: only ${early.fps} fps in the first 2 s`);
 }
 if(bad.length&&process.env.VOXORA_SCREEN_LIMITS)console.log('FAIL: '+bad.join(' | '));else{console.log('PASS: screen share measured'+(bad.length?' (below target: '+bad.join(' | ')+')':' — every preset reaches its resolution and frame rate'));code=0;}
}catch(error){console.error(error);}finally{app.emit('before-quit');app.exit(code);}}
run();

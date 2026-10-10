// Actual local WebRTC encoder/decoder; synthetic moving 1080p canvas, no desktop capture.
import {app,BrowserWindow} from 'electron';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-screen-quality-')));
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';let code=1;
async function run(){try{
 await import('../desktop/main.mjs');let window;
 for(let i=0;i<100;i++){window=BrowserWindow.getAllWindows()[0];if(window&&!window.webContents.isLoading())break;await new Promise(r=>setTimeout(r,100));}
 window.webContents.setBackgroundThrottling(false);
 const result=await window.webContents.executeJavaScript(`(async()=>{
  const {createCollaborationFeatures,screenQualityProfile}=await import('/collaboration.js');
  const a=new RTCPeerConnection({iceServers:[]}),b=new RTCPeerConnection({iceServers:[]});const pendingA=[],pendingB=[];
  a.onicecandidate=({candidate})=>{if(candidate)b.remoteDescription?b.addIceCandidate(candidate):pendingB.push(candidate);};
  b.onicecandidate=({candidate})=>{if(candidate)a.remoteDescription?a.addIceCandidate(candidate):pendingA.push(candidate);};
  const sender=a.addTransceiver('video',{direction:'sendonly'}).sender;
  const video=document.createElement('video');video.muted=true;video.autoplay=true;video.playsInline=true;
  b.ontrack=({track})=>{video.srcObject=new MediaStream([track]);video.play().catch(()=>{});};
  const canvas=document.createElement('canvas');canvas.width=1920;canvas.height=1080;const ctx=canvas.getContext('2d');let n=0;
  const timer=setInterval(()=>{ctx.fillStyle=n++%2?'#204050':'#305060';ctx.fillRect(0,0,1920,1080);ctx.fillStyle='white';ctx.font='72px sans-serif';ctx.fillText('VEYNELO 1080p '+n,100,300);},33);
  const stream=canvas.captureStream(30),track=stream.getVideoTracks()[0];
  const state={phase:'room',selfId:'qa',participants:new Map([['qa',{id:'qa',name:'QA'}]]),peers:new Map([['remote',{screenSender:sender}]])},warnings=[];
  const features=createCollaborationFeatures({state,esc:String,icon:()=>'',api:async()=>({ok:true}),auth:()=>({}),showToast:(message,tone)=>{if(tone==='warn')warnings.push(message);},captureScreen:async()=>stream});
  try{
   await a.setLocalDescription(await a.createOffer());await b.setRemoteDescription(a.localDescription);await b.setLocalDescription(await b.createAnswer());await a.setRemoteDescription(b.localDescription);await Promise.all([...pendingA.map(x=>a.addIceCandidate(x)),...pendingB.map(x=>b.addIceCandidate(x))]);
   await features.startScreen({quality:1080,fps:120,priority:'detail'});
   for(let i=0;i<100&&(!video.videoWidth||video.videoWidth!==1920);i++)await new Promise(r=>setTimeout(r,100));
   const params=sender.getParameters();const stats=[...(await sender.getStats()).values()].filter(x=>x.type==='outbound-rtp'&&x.kind==='video');
   const out={width:video.videoWidth,height:video.videoHeight,params,warnings,stats,profile:screenQualityProfile({quality:1080,fps:120})};
   await features.stopScreen(false);out.stopped=track.readyState;out.detached=sender.track===null;return out;
  }finally{clearInterval(timer);stream.getTracks().forEach(t=>t.stop());video.pause();video.srcObject=null;a.close();b.close();}
 })()`,true);
 assert.equal(result.width,1920);assert.equal(result.height,1080);assert.equal(result.params.encodings[0].maxFramerate,120);assert.equal(result.params.encodings[0].maxBitrate,25000000);assert.equal(result.params.encodings[0].scaleResolutionDownBy,1);assert.equal(result.params.degradationPreference,'maintain-resolution');assert.equal(result.stopped,'ended');assert(result.detached);assert.deepEqual(result.warnings,[]);
 console.log('PASS: actual local WebRTC receives 1920x1080; encoder accepts 120 FPS ceiling / 25 Mbps / no explicit downscale / resolution priority; stop detaches sender and ends source. Source runs at 30 FPS, not proof of 120 FPS throughput.');code=0;
}catch(error){console.error(error);}finally{app.emit('before-quit');app.exit(code);}}
run();

// Volume above 100% must stay audible — exactly the app's sequence: the element already plays a
// real remote WebRTC voice at 100%, then the slider moves past 100% (updateVoiceVolume, no manual
// play()), then back. Level is measured on the stream the <audio> element plays (its srcObject), plus that it is not paused.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-boost-')));
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,label,tries=100){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 const r=await a.webContents.executeJavaScript(`(async()=>{
  const {setVoicePlayback,updateVoiceVolume,releaseVoicePlayback}=await import('/voice-playback.js');
  const ctx=new AudioContext();await ctx.resume();
  const osc=ctx.createOscillator(),g=ctx.createGain(),dest=ctx.createMediaStreamDestination();osc.frequency.value=440;g.gain.value=.2;osc.connect(g).connect(dest);osc.start();
  const pc1=new RTCPeerConnection(),pc2=new RTCPeerConnection();
  pc1.onicecandidate=e=>e.candidate&&pc2.addIceCandidate(e.candidate);pc2.onicecandidate=e=>e.candidate&&pc1.addIceCandidate(e.candidate);
  const remote=new Promise(r=>pc2.ontrack=e=>r(e.streams[0]||new MediaStream([e.track])));
  pc1.addTrack(dest.stream.getAudioTracks()[0],dest.stream);
  await pc1.setLocalDescription(await pc1.createOffer());await pc2.setRemoteDescription(pc1.localDescription);
  await pc2.setLocalDescription(await pc2.createAnswer());await pc1.setRemoteDescription(pc2.localDescription);
  const stream=await remote;
  // App: new Audio(), autoplay, setVoicePlayback(…,100), play().
  const audio=new Audio();audio.autoplay=true;await setVoicePlayback(audio,stream,100);await audio.play();
  const mctx=new AudioContext();await mctx.resume();
  // One element tap for the whole test (repeated captureStream() calls are not reliable).
  const level=async(from=audio.srcObject)=>{if(!from.getAudioTracks().length)return 0;const src=mctx.createMediaStreamSource(from),an=mctx.createAnalyser();an.fftSize=2048;src.connect(an);
   const buf=new Float32Array(an.fftSize);let peak=0;for(let i=0;i<15;i++){await new Promise(r=>setTimeout(r,60));an.getFloatTimeDomainData(buf);let s=0;for(const v of buf)s+=v*v;peak=Math.max(peak,Math.sqrt(s/buf.length));}
   src.disconnect();return Math.round(peak*1e4)/1e4;};
  const out={};await new Promise(r=>setTimeout(r,600));out.at100=await level();out.paused100=audio.paused;
  // Slider past 100% — the app calls updateVoiceVolume only.
  await updateVoiceVolume(audio,160);await new Promise(r=>setTimeout(r,700));out.at160=await level();out.paused160=audio.paused;
  await updateVoiceVolume(audio,200);await new Promise(r=>setTimeout(r,500));out.at200=await level();
  await updateVoiceVolume(audio,80);await new Promise(r=>setTimeout(r,500));out.at80=await level();out.paused80=audio.paused;
  releaseVoicePlayback(audio);return out;})()`,true);
 console.log('LEVELS',JSON.stringify(r));
 assert(r.at100>0.02,'baseline audible at 100%: '+r.at100);
 assert(!r.paused160&&r.at160>r.at100*0.9,`160% plays and is not quieter (${r.at160} vs ${r.at100}, paused=${r.paused160})`);
 assert(r.at200>=r.at160*0.9,`200% audible (${r.at200})`);
 assert(!r.paused80&&r.at80>0.01,`back to 80% still audible (${r.at80})`);
 console.log('PASS: live remote voice stays audible when the slider moves past 100% and back');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

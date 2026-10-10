// Measurement, not a pass/fail test: how the voice survives packet loss and delay with Opus in-band FEC on and off.
// The loss and delay are produced inside WebRTC itself (field trial WebRTC-FakeNetworkReceiveConfig), both people are
// windows of one machine. VOXORA_LOSS = percent of packets lost, VOXORA_DELAY = one-way delay in ms,
// VOXORA_FEC = 1|0, VOXORA_SECONDS = how long the friend speaks (default 20).
// It prints one line: real loss seen, share of audio that had to be invented (concealed), FEC packets used, delay.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
const LOSS=Number(process.env.VOXORA_LOSS||0),DELAY=Number(process.env.VOXORA_DELAY||0),FEC=process.env.VOXORA_FEC!=='0',SECONDS=Number(process.env.VOXORA_SECONDS||20);
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-loss-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
if(LOSS||DELAY)app.commandLine.appendSwitch('force-fieldtrials',`WebRTC-FakeNetworkReceiveConfig/loss_percent:${LOSS},queue_delay_ms:${DELAY}/`);
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
let a,b,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=(w,s)=>w.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=200){for(let i=0;i<tries;i++){if(await fn())return true;await wait(100);}throw Error('Timeout: '+label);}
const suffix=Math.random().toString(16).slice(2,6);
const fakeMic=`navigator.mediaDevices.getUserMedia=async()=>{const ctx=new AudioContext();await ctx.resume();const dest=ctx.createMediaStreamDestination(),trem=ctx.createGain(),env=ctx.createGain();trem.gain.value=.6;env.gain.value=0;for(const [f,g] of [[180,.5],[360,.25],[540,.12]]){const o=ctx.createOscillator(),k=ctx.createGain();o.frequency.value=f;k.gain.value=g;o.connect(k);k.connect(trem);o.start();}
 const lfo=ctx.createOscillator(),depth=ctx.createGain();lfo.frequency.value=3.2;depth.gain.value=.4;lfo.connect(depth);depth.connect(trem.gain);lfo.start();trem.connect(env);env.connect(dest);
 window.qaVoice=(on,g=.3)=>env.gain.setTargetAtTime(on?g:0,ctx.currentTime,.03);const t=dest.stream.getAudioTracks()[0];t.applyConstraints=async()=>{};return dest.stream;};`;
async function join(w,name){await js(w,`${fakeMic}localStorage.setItem('voxora-fec','${FEC?1:0}');document.querySelector('#lobbyJoinByAddress').click()`);await until(()=>js(w,'Boolean(document.querySelector("#room"))'),'Form '+name);
 await js(w,`for(const [id,v] of [['name',${JSON.stringify(name)}],['room','loss-${suffix}']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js(w,'Boolean(document.querySelector("#leave"))'),'Room '+name);}
const stats=w=>js(w,'window.__voxoraDebug.voiceStats()');
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 const origin=new URL(a.webContents.getURL()).origin;
 b=new BrowserWindow({show:false,width:1280,height:800,webPreferences:{partition:'qa-loss-b',backgroundThrottling:false}});b.setOpacity(0);b.setSkipTaskbar(true);b.showInactive();await b.loadURL(origin+'/');
 for(const w of [a,b]){await until(()=>js(w,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
  await js(w,`for(const k of ['voxora-glass-intro','voxora-field-hint','voxora-first-run-v2'])localStorage.setItem(k,'1');0`);}
 await wait(1200);await js(a,'document.querySelectorAll(".modal-bg").forEach(m=>m.remove())');
 await join(a,'Слушатель');await join(b,'Говорящий');
 await until(async()=>{const s=await stats(a);return s.length===1&&s[0].received>20;},'Voice is arriving',400);
 const fmtp=(await js(b,'window.__voxoraDebug.voice().fmtp'))[0]||'';
 await js(b,'window.qaVoice(true)');await wait(2500);
 const s0=(await stats(a))[0];await wait(SECONDS*1000);const s1=(await stats(a))[0];
 const d=k=>Number(s1[k]||0)-Number(s0[k]||0),pct=(x,y)=>y>0?Math.round(x/y*1000)/10:0;
 const lost=pct(d('lost'),d('lost')+d('received')),concealed=pct(d('concealed'),d('total')),jb=d('jbCount')>0?Math.round(d('jbDelay')/d('jbCount')*1000):0;
 console.log(`RESULT loss ${LOSS}% delay ${DELAY}ms fec ${FEC?'on ':'off'} | lost ${lost}% | concealed ${concealed}% of audio | concealment events ${d('concealEvents')} | fec packets used ${d('fec')-d('fecDiscarded')} | jitter buffer ${jb} ms | round trip ${s1.rtt??'?'} ms | quality ${s1.quality||'?'} | ${fmtp.replace('a=fmtp:111 ','')}`);
 code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

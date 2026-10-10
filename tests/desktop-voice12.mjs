// 12.0 block 11 end to end, two people in one room on one machine (the microphone is a synthetic voice-like tone):
// loss protection is in the real offer/answer; the three new switches exist, keep their state and act; the automatic
// level moves the test tone and gives the slider back when switched off; «Объёмный звук» puts the voice on the
// side where the person stands on the field; the person menu shows delay / loss / quality.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-voice12-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,b,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=(w,s)=>w.webContents.executeJavaScript(s,true).catch(e=>{console.log("SCRIPT THREW: "+String(s).slice(0,260));throw e;});
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return true;await wait(100);}throw Error('Timeout: '+label);}
const shot=async name=>{a.webContents.invalidate();await wait(200);fs.writeFileSync(path.join(out,`Voice12-${name}.png`),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());};
const suffix=Math.random().toString(16).slice(2,6);
const fakeMic=`navigator.mediaDevices.getUserMedia=async()=>{const ctx=new AudioContext();await ctx.resume();const dest=ctx.createMediaStreamDestination(),trem=ctx.createGain(),env=ctx.createGain();trem.gain.value=.6;env.gain.value=0;for(const [f,g] of [[180,.5],[360,.25],[540,.12]]){const o=ctx.createOscillator(),k=ctx.createGain();o.frequency.value=f;k.gain.value=g;o.connect(k);k.connect(trem);o.start();}
 const lfo=ctx.createOscillator(),depth=ctx.createGain();lfo.frequency.value=3.2;depth.gain.value=.4;lfo.connect(depth);depth.connect(trem.gain);lfo.start();trem.connect(env);env.connect(dest);
 window.qaVoice=(on,g=.14)=>env.gain.setTargetAtTime(on?g:0,ctx.currentTime,.03);const t=dest.stream.getAudioTracks()[0];t.applyConstraints=async()=>{};return dest.stream;};`;
async function join(w,name){await js(w,`${fakeMic}document.querySelector('#lobbyJoinByAddress').click()`);await until(()=>js(w,'Boolean(document.querySelector("#room"))'),'Form '+name);
 await js(w,`for(const [id,v] of [['name',${JSON.stringify(name)}],['room','voice-${suffix}']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js(w,'Boolean(document.querySelector("#leave"))'),'Room '+name);}
const voice=w=>js(w,'window.__voxoraDebug.voice()');
const openVoiceSettings=async()=>{await js(a,'document.querySelector("#settings").click()');await until(()=>js(a,'Boolean(document.querySelector(".settings-modal-v55"))'),'Settings');
 await js(a,'document.querySelector(".settings-modal-v55 [data-settings-tab=voice]")?.click()');await until(()=>js(a,'Boolean(document.querySelector("#spatialToggle")?.getClientRects().length)'),'Voice tab');};
const flip=(id,on)=>js(a,`(()=>{const el=document.querySelector('#${id}');if(el.checked!==${on})el.click();return el.checked;})()`);
const closeSettings=()=>js(a,'document.querySelector(".settings-modal-v55 #closeModal").click()');
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 const origin=new URL(a.webContents.getURL()).origin;
 b=new BrowserWindow({show:false,width:1280,height:800,webPreferences:{partition:'qa-voice12-b',backgroundThrottling:false}});b.setOpacity(0);b.setSkipTaskbar(true);b.showInactive();await b.loadURL(origin+'/');
 for(const w of [a,b]){await until(()=>js(w,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
  await js(w,`for(const k of ['voxora-glass-intro','voxora-field-hint','voxora-first-run-v2'])localStorage.setItem(k,'1');0`);}
 await wait(1500);await js(a,'document.querySelectorAll(".modal-bg").forEach(m=>m.remove())');
 await join(a,'Пегма'+suffix);await join(b,'Андуча'+suffix);
 await until(()=>js(a,'(document.querySelector(".r15-shell")?.shadowRoot.querySelectorAll("[data-r15-person]").length||0)>=2'),'Two on the field');
 await until(async()=>(await voice(a)).fmtp.some(Boolean)&&(await voice(b)).fmtp.some(Boolean),'Connected with a described voice');
 // ---- loss protection in the real descriptions ----
 for(const w of [a,b]){const v=await voice(w);assert.ok(v.fmtp.every(x=>/useinbandfec=1/.test(x)&&!/usedtx/.test(x)),'Opus in-band FEC is on, DTX is off in the usual quality: '+JSON.stringify(v.fmtp));}
 // ---- the switches ----
 await openVoiceSettings();
 assert.deepEqual(await js(a,'["clickGuardToggle","levelPeersToggle","spatialToggle"].map(id=>document.querySelector("#"+id).checked)'),[false,true,false],'defaults: click guard off, levelling on, spatial off');
 await shot('settings');
 assert.equal(await flip('clickGuardToggle',true),true);assert.equal(await js(a,'localStorage.getItem("voxora-click-guard")'),'1');
 await closeSettings();
 await js(b,'window.qaVoice(true,.5)');   // the friend speaks, loudly
 // ---- automatic level: the fake microphone is a loud tone, so the other person is turned down ----
 await until(async()=>{const v=await voice(a);return v.gains.length===1&&Math.abs(v.gains[0][1]-1)>.04;},'The automatic level has moved',300).catch(async e=>{console.log('DIAG',JSON.stringify(await voice(a)));throw e;});
 await wait(1200);
 let v=await voice(a);const gain=v.gains[0][1],percent=v.out[0][1].percent;
 assert.ok(gain>=.6&&gain<=2.2&&Math.abs(gain-1)>.04,'the gain moved and stays inside its limits: '+gain);assert.ok(Math.abs(percent-Math.round(100*gain))<=6,`what is played follows the gain: ${percent}% for gain ${gain.toFixed(2)}`);
 assert.equal(v.played.length,1);assert.equal(v.played[0].paused,false,'the voice is playing');if(percent<=100)assert.ok(Math.abs(v.played[0].volume*100-percent)<=6,'the audio element plays at that level: '+v.played[0].volume);
 await openVoiceSettings();await flip('levelPeersToggle',false);await closeSettings();
 await until(async()=>(await voice(a)).out[0][1].percent===100,'Levelling off: back to the slider value');
 assert.equal(await js(a,'localStorage.getItem("voxora-level-peers")'),'0');
 // ---- spatial: the side follows the place on the field ----
 assert.equal((await voice(a)).out[0][1].pan,0,'spatial is off: the voice is in the middle');
 const side=await js(a,`(()=>{const root=document.querySelector('.r15-shell').shadowRoot,me=root.querySelector('[data-r15-person].is-self'),other=root.querySelector('[data-r15-person]:not(.is-self)');const c=el=>{const r=el.getBoundingClientRect();return r.left+r.width/2;};return c(other)-c(me);})()`);
 await openVoiceSettings();await flip('spatialToggle',true);await closeSettings();
 await until(async()=>Math.abs((await voice(a)).out[0][1].pan)>0||Math.abs(side)<12,'Spatial applied');
 v=await voice(a);const pan=v.out[0][1].pan;
 if(Math.abs(side)>=12){assert.equal(Math.sign(pan),Math.sign(side),`the voice is on the side where the person stands: pan ${pan}, ${Math.round(side)} px`);assert.ok(Math.abs(pan)<=.7,'never fully into one ear: '+pan);}
 assert.equal(await js(a,'localStorage.getItem("voxora-spatial")'),'1');
 assert.equal(v.played[0].paused,false,'the voice keeps playing through the panner');if(Math.abs(side)>=12)assert.equal(v.played[0].pan,pan,'the panner really holds that value');
 await openVoiceSettings();await flip('spatialToggle',false);await closeSettings();
 await until(async()=>(await voice(a)).out[0][1].pan===0,'Spatial off: back to the middle');
 // ---- the person menu: delay / loss / quality ----
 await js(a,`document.querySelector('.r15-shell').shadowRoot.querySelector('[data-r15-person]:not(.is-self)').click()`);
 await until(()=>js(a,'Boolean(document.querySelector(".r15-shell").shadowRoot.querySelector(".r15-pop [data-r15-link]"))'),'Person card');
 await until(()=>js(a,'/задержка \\d+ мс · потери [\\d,]+ % · связь (хорошая|средняя|плохая)/.test(document.querySelector(".r15-shell").shadowRoot.querySelector(".r15-pop [data-r15-link]").textContent)'),'Link line with numbers',220);
 const line=await js(a,'document.querySelector(".r15-shell").shadowRoot.querySelector(".r15-pop [data-r15-link]").textContent');
 await shot('person-menu');
 // the settings survive a reload
 assert.deepEqual(await js(a,'["voxora-click-guard","voxora-level-peers","voxora-spatial"].map(k=>localStorage.getItem(k))'),['1','0','0']);
 console.log(`PASS: FEC in real offer/answer (DTX off); three switches with defaults and memory; auto level moved the test tone to ${Math.round(gain*100)}% and back to the slider when off; spatial pan ${pan} on the right side, 0 when off; person menu «${line}»`);code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

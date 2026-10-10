// 12.0 block 12.1 (variant A): a room of 12 over direct links, all on one machine. It is a test (everyone connects to
// everyone, the field shows 12, silence is not sent in a big room) and a measurement (time to gather, traffic of a
// speaker and of a silent person, processor and memory of the whole app). VOXORA_ROOM_PEOPLE changes the number.
// One machine and loopback: this says nothing about 12 real networks.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-room12-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
const PEOPLE=Math.max(3,Math.min(12,Number(process.env.VOXORA_ROOM_PEOPLE||12)));
const wins=[],errors=[];let code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=(w,s)=>w.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=300){for(let i=0;i<tries;i++){if(await fn())return true;await wait(200);}throw Error('Timeout: '+label);}
const suffix=Math.random().toString(16).slice(2,6);
const fakeMic=`navigator.mediaDevices.getUserMedia=async()=>{const ctx=new AudioContext();await ctx.resume();const dest=ctx.createMediaStreamDestination(),trem=ctx.createGain(),env=ctx.createGain();trem.gain.value=.6;env.gain.value=0;for(const [f,g] of [[180,.5],[360,.25],[540,.12]]){const o=ctx.createOscillator(),k=ctx.createGain();o.frequency.value=f;k.gain.value=g;o.connect(k);k.connect(trem);o.start();}
 const lfo=ctx.createOscillator(),depth=ctx.createGain();lfo.frequency.value=3.2;depth.gain.value=.4;lfo.connect(depth);depth.connect(trem.gain);lfo.start();trem.connect(env);env.connect(dest);
 window.qaVoice=(on,g=.3)=>env.gain.setTargetAtTime(on?g:0,ctx.currentTime,.03);const t=dest.stream.getAudioTracks()[0];t.applyConstraints=async()=>{};return dest.stream;};`;
async function join(w,name){await until(()=>js(w,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby '+name);
 await js(w,`${fakeMic}for(const k of ['voxora-glass-intro','voxora-field-hint','voxora-first-run-v2'])localStorage.setItem(k,'1');localStorage.setItem('voxora-noise','0');localStorage.setItem('voxora-event-sounds','0');document.querySelectorAll('.modal-bg').forEach(m=>m.remove());document.querySelector('#lobbyJoinByAddress').click()`);await until(()=>js(w,'Boolean(document.querySelector("#room"))'),'Form '+name);
 await js(w,`for(const [id,v] of [['name',${JSON.stringify(name)}],['room','big-${suffix}']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js(w,'Boolean(document.querySelector("#leave"))'),'Room '+name);}
const stats=w=>js(w,'window.__voxoraDebug.voiceStats()');
const usage=()=>{const m=app.getAppMetrics();return {cpu:m.reduce((s,p)=>s+p.cpu.percentCPUUsage,0),mem:m.reduce((s,p)=>s+p.memory.workingSetSize,0)/1024};};
async function run(){try{
 await import('../desktop/main.mjs');let a;await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();wins.push(a);
 const origin=new URL(a.webContents.getURL()).origin;
 const health=await (await fetch(origin+'/api/health')).json();assert.ok(health.maxRoomSize>=PEOPLE,`the server lets ${PEOPLE} into a room (its limit is ${health.maxRoomSize})`);
 const started=Date.now();await wait(1200);await join(a,'Человек 1');
 for(let i=1;i<PEOPLE;i++){const w=new BrowserWindow({show:false,width:900,height:700,webPreferences:{partition:'qa-room12-'+i,backgroundThrottling:false}});w.setOpacity(0);w.setSkipTaskbar(true);w.showInactive();await w.loadURL(origin+'/');wins.push(w);if(i===PEOPLE-1)w.webContents.on('console-message',(e,level,message)=>{const lv=typeof level==='number'?level:(e?.level==='error'?3:e?.level==='warning'?2:0),msg=message??e?.message;if(lv>=2)errors.push(String(msg).slice(0,200));});
  const t0=Date.now();await join(w,'Человек '+(i+1));await wait(Math.max(0,3300-(Date.now()-t0)));}   // the server lets 20 people in per minute from one address
 const joined=Date.now();
 const full=async w=>{const s=await stats(w);return s.length===PEOPLE-1&&s.every(x=>x.state==='connected');};   // with DTX a silent person sends nothing, so «received» is checked with a speaker below
 await until(async()=>(await Promise.all(wins.map(full))).every(Boolean),`Every one of ${PEOPLE} hears every other`,700).catch(async e=>{console.log('DIAG',JSON.stringify(await Promise.all(wins.map(async w=>{const s=await stats(w);return [s.length,s.filter(x=>x.state==='connected').length,s.filter(x=>x.received>0).length,[...new Set(s.map(x=>x.state))].join('/')];}))));console.log('DIAG last',JSON.stringify((await stats(wins[wins.length-1])).map(x=>x.state+' '+x.sig)),'errors',JSON.stringify(errors.slice(0,12)));throw e;});
 const meshed=Date.now();
 const links=PEOPLE*(PEOPLE-1)/2;const nudged=(await Promise.all(wins.map(w=>js(w,'window.__voxoraDebug.stuck()')))).reduce((x,y)=>x+y,0);
 assert.equal(await js(a,'(document.querySelector(".r15-shell")?.shadowRoot.querySelectorAll("[data-r15-person]").length||0)'),PEOPLE,'the field shows everyone');
 const last=wins[wins.length-1];const lastVoice=await js(last,'window.__voxoraDebug.voice()');
 if(PEOPLE>=7)assert.ok(lastVoice.fmtp.every(x=>/usedtx=1/.test(x)&&/useinbandfec=1/.test(x)),'who joins a big room does not send silence (DTX) and keeps loss protection: '+lastVoice.fmtp[0]);
 // ---- traffic: one person speaks for 8 seconds ----
 await wait(1500);const quiet0=usage();
 const speaker=wins[1],listener=wins[wins.length-1];
 const sum=async(w,k)=>(await stats(w)).reduce((s,x)=>s+Number(x[k]||0),0);
 const s0=await sum(speaker,'sent'),q0=await sum(a,'sent'),r0=(await stats(listener)).map(x=>Number(x.received||0));
 await js(speaker,'window.qaVoice(true)');await wait(8000);
 const s1=await sum(speaker,'sent'),q1=await sum(a,'sent'),r1=(await stats(listener)).map(x=>Number(x.received||0));const busy=usage();
 await js(speaker,'window.qaVoice(false)');
 const up=Math.round((s1-s0)*8/8/1000),silent=Math.round((q1-q0)*8/8/1000);
 const heard=Math.max(...r1.map((v,i)=>v-r0[i]));
 // VOXORA_ROOM_VIEWS=1: pictures of the other room views with everyone in (12.1 block 5).
 if(process.env.VOXORA_ROOM_VIEWS==='1')for(const mode of ['grid','stage','compact','field']){
  await a.webContents.executeJavaScript('document.querySelector(\'button[aria-label="Выбрать вид комнаты"]\')?.click()',true);await wait(500);
  await a.webContents.executeJavaScript('document.querySelector(\'[data-layout-pick="'+mode+'"]\')?.click();setTimeout(()=>document.querySelectorAll(".modal-bg").forEach(m=>m.remove()),200);0',true);await wait(1300);
  a.webContents.invalidate();await wait(300);fs.writeFileSync(path.join(out,`Room12-${mode}-${PEOPLE}.png`),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
 assert.ok(heard>250,`the last person keeps receiving the speaker: ${heard} packets in 8 s`);
 assert.ok(up<(PEOPLE-1)*60,`the speaker's outgoing voice stays within ${(PEOPLE-1)*60} kbit/s: ${up}`);
 if(PEOPLE>=7)assert.ok(silent<up/3,`a silent person sends much less than the speaker (DTX): ${silent} vs ${up} kbit/s`);
 a.webContents.invalidate();await wait(300);fs.writeFileSync(path.join(out,`Room12-field-${PEOPLE}.png`),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());
 console.log(`RESULT people ${PEOPLE} | links ${links} | all joined in ${Math.round((joined-started)/1000)} s (3.3 s apart) | everyone connected ${Math.round((meshed-joined)/100)/10} s after the last join | links that had to be asked again: ${nudged} | speaker sends ${up} kbit/s to ${PEOPLE-1} people | silent person sends ${silent} kbit/s | app processor ${Math.round(quiet0.cpu)}% idle → ${Math.round(busy.cpu)}% with one speaker (all ${PEOPLE} windows, ${os.cpus().length} threads) | memory ${Math.round(busy.mem)} MB`);
 console.log(`PASS: room of ${PEOPLE} — ${links} direct links all connected, the field shows ${PEOPLE}, DTX on in the big room, the last person hears the speaker`);code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

// 13.0 part Б: what the app costs. For every look it measures processor use of the page, of the graphics process and of
// the whole app, and the memory of the page, in these states: lobby; lobby minimised; room alone; room minimised;
// room of four with one person speaking. Also the start-up time and how many animations keep running.
// It is a measuring tool, not a pass/fail test (VOXORA_PERF_LIMITS=1 turns the limits at the bottom into a test).
// VOXORA_PERF_THEMES=glass,terminal,zone,olive  VOXORA_PERF_FX=full|balanced|eco|auto  VOXORA_PERF_SECONDS=6
// Numbers are percent of ONE processor core, on the machine the tool runs on.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {execFile} from 'node:child_process';
// Load of the graphics card by the app's graphics process, from the Windows counters (percent of the card, all engines).
const gpuLoad=(pid,sec)=>new Promise(res=>{if(process.platform!=='win32'||!pid)return res(null);execFile('powershell',['-NoProfile','-Command',`$s=(Get-Counter '\\GPU Engine(pid_${pid}_*)\\Utilization Percentage' -SampleInterval ${sec} -MaxSamples 1 -ErrorAction SilentlyContinue).CounterSamples; [math]::Round(($s | Measure-Object CookedValue -Sum).Sum,1).ToString([Globalization.CultureInfo]::InvariantCulture)`],{timeout:(sec+20)*1000},(e,o)=>{const v=Number(String(o||'').trim());res(e||!Number.isFinite(v)?null:v);});});
const T0=Date.now();
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-perf-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||os.tmpdir();
const THEMES=(process.env.VOXORA_PERF_THEMES||'glass,terminal,zone,olive').split(',').filter(Boolean),FX=process.env.VOXORA_PERF_FX||'full',SEC=Number(process.env.VOXORA_PERF_SECONDS||6);
const VISIBLE=process.env.VOXORA_PERF_VISIBLE==='1',[VW,VH]=(process.env.VOXORA_PERF_SIZE||(VISIBLE?'1920x1080':'1280x800')).split('x').map(Number);   // VISIBLE: the measured window is really on screen (honest graphics cost)
const wins=[];let code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=(w,s)=>w.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=200){for(let i=0;i<tries;i++){if(await fn())return true;await wait(150);}throw Error('Timeout: '+label);}
const suffix=Math.random().toString(16).slice(2,6);
const fakeMic=`navigator.mediaDevices.getUserMedia=async()=>{const ctx=new AudioContext();await ctx.resume();const dest=ctx.createMediaStreamDestination(),env=ctx.createGain();env.gain.value=0;for(const [f,g] of [[180,.5],[360,.25],[540,.12]]){const o=ctx.createOscillator(),k=ctx.createGain();o.frequency.value=f;k.gain.value=g;o.connect(k);k.connect(env);o.start();}env.connect(dest);window.qaVoice=(on,g=.3)=>env.gain.setTargetAtTime(on?g:0,ctx.currentTime,.03);const t=dest.stream.getAudioTracks()[0];t.applyConstraints=async()=>{};return dest.stream;};`;
async function join(w,name){await until(()=>js(w,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby '+name);
 await js(w,`${fakeMic}for(const k of ['voxora-glass-intro','voxora-field-hint','voxora-first-run-v2','voxora-hint-wrist','voxora-hint-pda'])localStorage.setItem(k,'1');localStorage.setItem('voxora-hints','0');localStorage.setItem('voxora-noise','0');localStorage.setItem('voxora-event-sounds','0');document.querySelectorAll('.modal-bg').forEach(m=>m.remove());document.querySelector('#lobbyJoinByAddress').click();0`);
 await until(()=>js(w,'Boolean(document.querySelector("#room"))'),'Form '+name);
 await js(w,`for(const [id,v] of [['name',${JSON.stringify(name)}],['room','perf-${suffix}']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();0`);
 await until(()=>js(w,'Boolean(document.querySelector("#leave"))'),'Room '+name);}
const rows=[];
async function measure(a,theme,state){
 const gpuPid=app.getAppMetrics().find(p=>p.type==='GPU')?.pid,card=gpuLoad(gpuPid,SEC);await wait(SEC*1000);const m=app.getAppMetrics(),pid=a.webContents.getOSProcessId(),cardLoad=await card;
 const of=f=>m.filter(f).reduce((s,p)=>s+p.cpu.percentCPUUsage,0),page=m.find(p=>p.pid===pid);
 const anim=a.isMinimized()?'-':await js(a,'document.getAnimations().filter(x=>x.playState==="running").length').catch(()=>'?');
 const row={theme,fx:FX,state,page:+(page?.cpu.percentCPUUsage||0).toFixed(1),gpu:+of(p=>p.type==='GPU').toFixed(1),main:+of(p=>p.type==='Browser').toFixed(1),all:+of(()=>true).toFixed(1),memMb:Math.round((page?.memory.workingSetSize||0)/1024),allMemMb:Math.round(m.reduce((s,p)=>s+p.memory.workingSetSize,0)/1024),animations:anim,card:cardLoad};
 rows.push(row);console.log(`PERF ${theme.padEnd(9)} ${FX.padEnd(8)} ${state.padEnd(22)} | page ${String(row.page).padStart(5)}% | gpu ${String(row.gpu).padStart(5)}% | main ${String(row.main).padStart(5)}% | all ${String(row.all).padStart(6)}% | card ${cardLoad??'?'}% | page mem ${row.memMb} MB | whole app ${row.allMemMb} MB | animations ${anim}`);return row;}
async function look(a,theme){
 await js(a,`for(const k of ['voxora-glass-intro','voxora-field-hint','voxora-first-run-v2','voxora-hint-wrist','voxora-hint-pda'])localStorage.setItem(k,'1');localStorage.setItem('voxora-name','Замер');localStorage.setItem('voxora-hints','0');localStorage.setItem('voxora-performance-mode',${JSON.stringify(FX)});sessionStorage.setItem('voxora-termlink-boot','1');sessionStorage.setItem('voxora-pda-boot','1');localStorage.setItem('voxora-design-v1',${JSON.stringify(JSON.stringify({surface:'THEME',accent:'#d9a441',radius:14,mode:'dark'}))}.replace('THEME',${JSON.stringify(theme)}));setTimeout(()=>location.reload(),50);0`);
 await wait(400);await until(()=>js(a,`document.documentElement.dataset.design===${JSON.stringify(theme)}&&Boolean(document.querySelector("#lobbyJoinByAddress"))`).catch(()=>false),'Look '+theme);await wait(2500);await js(a,'document.querySelectorAll(".modal-bg").forEach(m=>m.remove());0');}
async function run(){try{
 await import('../desktop/main.mjs');let a;await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 await until(()=>js(a,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');const startMs=Date.now()-T0;console.log(`PERF start-up: ${startMs} ms from process start to the lobby (development run, not the installed app)`);
 a.setContentSize(VW,VH);if(VISIBLE){a.show();a.focus();}else{a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();}a.webContents.setAudioMuted(true);wins.push(a);
 const origin=new URL(a.webContents.getURL()).origin;
 await wait(2500);await measure(a,'default','one window: lobby');
 // what the three helpers cost on their own is measured first and printed as «helpers only»
 // three more people wait in the room for the «room of four» state
 for(let i=1;i<4;i++){const w=new BrowserWindow({show:false,width:900,height:700,webPreferences:{partition:'qa-perf-'+i,backgroundThrottling:false}});w.setOpacity(0);w.setSkipTaskbar(true);w.showInactive();w.webContents.setAudioMuted(true);await w.loadURL(origin+'/');wins.push(w);await join(w,'Гость '+i);await wait(3300);}
 await js(wins[1],'window.qaVoice(true);0');
 a.minimize();await wait(1500);await measure(a,'-','helpers only');a.restore();if(VISIBLE){a.show();a.focus();}else a.showInactive();await wait(800);
 for(const theme of THEMES){
  await look(a,theme);
  await measure(a,theme,'lobby');
  if(process.env.VOXORA_PERF_IDLE!=='0'){await wait(Math.max(0,17000-SEC*1000-2500));await measure(a,theme,'lobby, untouched 17 s');}
  a.minimize();await wait(1200);await measure(a,theme,'lobby minimised');a.restore();if(VISIBLE){a.show();a.focus();}else a.showInactive();await wait(1200);
  await join(a,'Замер');await until(async()=>(await js(a,'window.__voxoraDebug.voiceStats()')).filter(x=>x.state==='connected').length===3,'links of '+theme,200);await wait(2500);
  await measure(a,theme,'room of 4, one speaks');
  a.minimize();await wait(1200);await measure(a,theme,'room of 4 minimised');a.restore();if(VISIBLE){a.show();a.focus();}else a.showInactive();await wait(1000);
  await js(a,'document.querySelector("#leave").click();0');await until(()=>js(a,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby again');await wait(3400);
 }
 fs.writeFileSync(path.join(out,`Perf13-${FX}${VISIBLE?'-visible':''}.json`),JSON.stringify({startMs,cores:os.cpus().length,cpu:os.cpus()[0]?.model,rows},null,1));
 if(process.env.VOXORA_PERF_LIMITS==='1'){const bad=[];for(const r of rows){if(/minimised/.test(r.state)&&r.page+r.gpu>Number(process.env.VOXORA_PERF_MIN_LIMIT||6))bad.push(`${r.theme} ${r.state}: page+gpu ${(r.page+r.gpu).toFixed(1)}%`);if(r.state==='lobby'&&r.page+r.gpu>Number(process.env.VOXORA_PERF_LOBBY_LIMIT||12))bad.push(`${r.theme} lobby: page+gpu ${(r.page+r.gpu).toFixed(1)}%`);}
  if(bad.length){console.log('FAIL: the app got greedy again — '+bad.join(' | '));}else{console.log(`PASS: resource limits hold in ${THEMES.length} looks (${FX}) — idle lobby and a minimised window stay cheap`);code=0;}}
 else{console.log(`DONE: ${rows.length} measurements, ${os.cpus().length} threads, ${os.cpus()[0]?.model}`);code=0;}
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

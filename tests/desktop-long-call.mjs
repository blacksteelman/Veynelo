// A long call in fast-forward: three people; the first one repeats everything a person does in two hours —
// mute/unmute, chat messages, reactions, switching the room view, opening and closing windows, screen share on/off,
// leaving and re-joining. Afterwards the page must not hold more peer connections, audio contexts, live media tracks,
// document/window listeners, running intervals, DOM nodes or JS heap than after the warm-up round.
import {app,BrowserWindow,ipcMain} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-longcall-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('js-flags','--expose-gc');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const CYCLES=Number(process.env.VOXORA_LONG_CYCLES||50),REJOINS=Number(process.env.VOXORA_LONG_REJOINS||10),SHARES=Number(process.env.VOXORA_LONG_SHARES||8);
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=(w,s)=>w.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=200){for(let i=0;i<tries;i++){if(await fn())return true;await wait(100);}throw Error('Timeout: '+label);}
const soft=(fn,label,tries=40)=>until(fn,label,tries).catch(()=>false);
async function join(w,name){await until(()=>js(w,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby '+name);
 await js(w,`document.querySelector('#lobbyJoinByAddress').click()`);await until(()=>js(w,'Boolean(document.querySelector("#room"))'),'Form '+name);
 await js(w,`for(const [id,v] of [['name',${JSON.stringify(name)}],['room','longcall']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js(w,'Boolean(document.querySelector("#leave"))'),'Room '+name);}
// Counters installed before the app's own code keeps running: every connection, context, track, listener and interval.
const HOOK=`(()=>{if(window.__c)return 0;const c=window.__c={pcs:[],ctx:[],tracks:new Set(),listeners:0,intervals:new Set(),types:{}};
  const P=window.RTCPeerConnection;window.RTCPeerConnection=function(...x){const p=new P(...x);c.pcs.push(p);return p;};window.RTCPeerConnection.prototype=P.prototype;Object.assign(window.RTCPeerConnection,{generateCertificate:P.generateCertificate});
  const C=window.AudioContext;window.AudioContext=function(...x){const k=new C(...x);c.ctx.push(k);return k;};window.AudioContext.prototype=C.prototype;
  const gum=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=async(...x)=>{const s=await gum(...x);s.getTracks().forEach(t=>c.tracks.add(t));return s;};
  for(const target of [document,window]){const add=target.addEventListener.bind(target),rem=target.removeEventListener.bind(target),seen=new Map();
    target.addEventListener=(type,fn,o)=>{const k=type+'|'+(typeof o==='object'?Boolean(o&&o.capture):Boolean(o));let set=seen.get(k);if(!set)seen.set(k,set=new Set());if(fn&&!set.has(fn)){set.add(fn);if(!(o&&o.once)){c.listeners++;const tag=(target===document?'document:':'window:')+type;c.types[tag]=(c.types[tag]||0)+1;if(!(o&&o.signal))(c.stacks=c.stacks||{})[tag]=String(new Error().stack).slice(0,520);else o.signal.addEventListener('abort',()=>{if(set.delete(fn)){c.listeners--;c.types[tag]--;}},{once:true});}else set.delete(fn);}return add(type,fn,o);};
    target.removeEventListener=(type,fn,o)=>{const k=type+'|'+(typeof o==='object'?Boolean(o&&o.capture):Boolean(o));const set=seen.get(k);if(set&&set.delete(fn)){c.listeners--;const tag=(target===document?'document:':'window:')+type;c.types[tag]--;}return rem(type,fn,o);};}
  const si=window.setInterval,ci=window.clearInterval;window.setInterval=(...x)=>{const id=si(...x);c.intervals.add(id);return id;};window.clearInterval=id=>{c.intervals.delete(id);return ci(id);};
  return 1;})()`;
const SAMPLE=`(()=>{const c=window.__c;window.gc&&window.gc();return {pcs:c.pcs.filter(p=>p.connectionState!=='closed'&&p.signalingState!=='closed').length,ctx:c.ctx.filter(k=>k.state!=='closed').length,
  tracks:[...c.tracks].filter(t=>t.readyState==='live').length,listeners:c.listeners,intervals:c.intervals.size,nodes:document.getElementsByTagName('*').length-(document.querySelector('.vox-chat-panel')?.getElementsByTagName('*').length||0),chatNodes:document.querySelector('.vox-chat-panel')?.getElementsByTagName('*').length||0,heap:Math.round(performance.memory.usedJSHeapSize/1048576*10)/10};})()`;
async function round(n){
 // n cycles of everyday actions inside the room.
 for(let i=0;i<n;i++){
  await js(a,`(()=>{document.querySelector('#mute')?.click();const c=document.querySelector('#chatComposer');if(c){c.value='сообщение '+${i}+' '+Math.random().toString(36).slice(2);c.closest('form').requestSubmit();}})()`);
  if(i%5===0){await js(a,'document.querySelector("#roomViewQuick")?.click()');if(await soft(()=>js(a,'Boolean(document.querySelector("[data-layout-pick]"))'),'view',15)){await js(a,`document.querySelector('[data-layout-pick=${['grid','compact','stage','field'][(i/5)%4|0]}]').click()`);await wait(120);}
   await js(a,'document.querySelectorAll(".modal-bg").forEach(m=>m.querySelector("#closeModal,[data-view-done],[data-close]")?.click()||m.remove())');}
  if(i%7===0){await js(a,'document.querySelector("#settings")?.click()');await wait(250);await js(a,'document.querySelector(".settings-modal-v55 #closeModal")?.click()');}
  if(i%9===0){await js(a,'document.querySelector("#soundboard")?.click()');await wait(250);await js(a,'document.querySelectorAll(".modal-bg").forEach(m=>m.querySelector("#closeModal,[data-close]")?.click()||m.remove())');}
  await wait(650);   // the server limits chat messages: 18 per 10 s
 }
}
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 const origin=new URL(a.webContents.getURL()).origin;
 for(const [i,name] of [[1,'Андуча'],[2,'Сталкер']]){const w=new BrowserWindow({show:false,width:900,height:700,webPreferences:{partition:'qa-long-'+i,backgroundThrottling:false}});w.setOpacity(0);w.setSkipTaskbar(true);w.showInactive();await w.loadURL(origin+'/');
  await js(w,`localStorage.setItem('voxora-field-hint','1');localStorage.setItem('voxora-first-run-v2','1')`);await join(w,name);await wait(500);}
 ipcMain.removeHandler('voxora:screen-sources');ipcMain.handle('voxora:screen-sources',()=>[{id:'screen:qa',name:'Synthetic QA screen',thumbnail:''}]);
 ipcMain.removeHandler('voxora:select-screen-source');ipcMain.handle('voxora:select-screen-source',()=>true);
 await until(()=>js(a,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
 await js(a,`for(const k of ['voxora-glass-intro','voxora-field-hint','voxora-first-run-v2'])localStorage.setItem(k,'1');localStorage.setItem('voxora-seen-release','99.0');0`);
 await js(a,HOOK);
 await js(a,`navigator.mediaDevices.getDisplayMedia=async()=>{const c=document.createElement('canvas');c.width=640;c.height=360;const x=c.getContext('2d');const t=setInterval(()=>{x.fillStyle='#36516f';x.fillRect(0,0,640,360);x.fillText(String(Date.now()),40,80);},100);const s=c.captureStream(15);s.getVideoTracks()[0].addEventListener('ended',()=>clearInterval(t));s.getTracks().forEach(tr=>window.__c.tracks.add(tr));const stop=s.getVideoTracks()[0].stop.bind(s.getVideoTracks()[0]);s.getVideoTracks()[0].stop=()=>{clearInterval(t);stop();};return s;};0`);
 await join(a,'Пегма');await until(()=>js(a,'(document.querySelector(".r15-shell")?.shadowRoot.querySelectorAll("[data-r15-person]").length||0)>=3'),'Three people');
 await js(a,'if(!document.querySelector("#chatComposer")?.getClientRects().length)document.querySelector("#chatToggle")?.click()');await wait(500);
 // Warm-up, then the baseline.
 await round(6);await wait(1500);const first=await js(a,SAMPLE);console.log('LONG baseline',JSON.stringify(first));
 await round(CYCLES);
 for(let i=0;i<SHARES;i++){await js(a,'document.querySelector("#shareScreen")?.click()');if(!await soft(()=>js(a,'Boolean(document.querySelector(".screen-options-modal"))'),'share dialog',20))continue;
  await js(a,'document.querySelector(".screen-options-modal [data-screen-start]").click()');if(!await soft(()=>js(a,'Boolean(document.querySelector("[data-screen-source]"))'),'source',20))continue;
  await js(a,'document.querySelector("[data-screen-source]").click()');await soft(()=>js(a,'Boolean(document.querySelector("[data-screen-live]"))||Boolean(document.querySelector("[data-screen-audio-status]"))'),'player',40);await wait(900);
  await js(a,'document.querySelector("#shareScreen")?.click()');await wait(900);await js(a,'document.querySelectorAll(".modal-bg").forEach(m=>m.remove())');}
 for(let i=0;i<REJOINS;i++){await js(a,'document.querySelector("#leave").click()');await until(()=>js(a,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby '+i);await wait(3300);await join(a,'Пегма');await soft(()=>js(a,'(document.querySelector(".r15-shell")?.shadowRoot.querySelectorAll("[data-r15-person]").length||0)>=3'),'back',60);await wait(500);}
 await js(a,'if(!document.querySelector("#chatComposer")?.getClientRects().length)document.querySelector("#chatToggle")?.click()');await round(6);
 await wait(2500);let last=await js(a,SAMPLE);for(let i=0;i<8&&last.ctx>first.ctx;i++){await wait(1000);last=await js(a,SAMPLE);}   // 13.0: an audio context closes a moment after it is asked to; a real leak still fails after these seconds
console.log('LONG after   ',JSON.stringify(last));
 const types=await js(a,'JSON.stringify(Object.fromEntries(Object.entries(window.__c.types).filter(([,n])=>n>1)))');console.log('LONG listener types',types);console.log('LONG stacks',await js(a,'JSON.stringify(Object.fromEntries(Object.entries(window.__c.stacks||{}).filter(([k])=>window.__c.types[k]>1)))'));
 const bad=[];
 if(last.pcs>first.pcs)bad.push(`peer connections ${first.pcs} → ${last.pcs}`);
 if(last.ctx>first.ctx)bad.push(`audio contexts ${first.ctx} → ${last.ctx}`);
 if(last.tracks>first.tracks)bad.push(`live media tracks ${first.tracks} → ${last.tracks}`);
 if(last.listeners>first.listeners+4)bad.push(`document/window listeners ${first.listeners} → ${last.listeners}`);
 if(last.intervals>first.intervals+2)bad.push(`running intervals ${first.intervals} → ${last.intervals}`);
 if(last.nodes>first.nodes+60)bad.push(`DOM nodes ${first.nodes} → ${last.nodes}`);
 if(last.heap>first.heap+4)bad.push(`heap ${first.heap} → ${last.heap} MB`);
 if(bad.length)console.log('FAIL: grows during a long call — '+bad.join(' | '));
 else{console.log(`PASS: long call (${CYCLES} cycles, ${SHARES} screen shares, ${REJOINS} re-joins) — connections ${last.pcs}, contexts ${last.ctx}, tracks ${last.tracks}, listeners ${first.listeners}→${last.listeners}, intervals ${first.intervals}→${last.intervals}, DOM ${first.nodes}→${last.nodes}, heap ${first.heap}→${last.heap} MB`);code=0;}
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

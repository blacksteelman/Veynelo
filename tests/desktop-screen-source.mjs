// The source of a screen share: «Сменить окно» swaps the window without stopping the share (the viewer keeps the
// player, no new connection is made, the old capture is released); refusing to pick a new source keeps the old one;
// when the captured window is closed the share ends with a clear message and the viewer's player goes away;
// the 120 fps choice says honestly that the source decides.
// Synthetic sources (canvas) stand in for windows: real game windows, exclusive fullscreen and application sound
// cannot be automated here — those are checked by hand or stay «не проверено».
import {app,BrowserWindow,ipcMain} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-screen-source-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,b,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=(w,s)=>w.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=200){for(let i=0;i<tries;i++){if(await fn())return true;await wait(100);}throw Error('Timeout: '+label);}
async function shot(w,name){await wait(300);w.webContents.invalidate();await wait(150);fs.writeFileSync(path.join(out,name),(await w.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
async function join(w,name){await until(()=>js(w,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby '+name);
 await js(w,`localStorage.setItem('voxora-field-hint','1');localStorage.setItem('voxora-first-run-v2','1');document.querySelector('#lobbyJoinByAddress').click()`);await until(()=>js(w,'Boolean(document.querySelector("#room"))'),'Form '+name);
 await js(w,`for(const [id,v] of [['name',${JSON.stringify(name)}],['room','screen-source']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js(w,'Boolean(document.querySelector("#leave"))'),'Room '+name);}
const PICTURE='(()=>{const v=[...document.querySelectorAll("video")].find(v=>v.videoWidth>0&&v.readyState>=2);return v?{w:v.videoWidth,h:v.videoHeight}:null;})()';
const toasts=w=>js(w,'document.querySelector(".toast-host")?.innerText||""');
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();a.webContents.setBackgroundThrottling(false);
 b=new BrowserWindow({show:false,width:1200,height:800,webPreferences:{partition:'qa-ssrc-b',backgroundThrottling:false}});b.setOpacity(0);b.setSkipTaskbar(true);b.showInactive();await b.loadURL(new URL(a.webContents.getURL()).origin+'/');
 ipcMain.removeHandler('voxora:screen-sources');ipcMain.handle('voxora:screen-sources',()=>[{id:'window:qa-1',name:'Synthetic window',thumbnail:''}]);
 ipcMain.removeHandler('voxora:select-screen-source');ipcMain.handle('voxora:select-screen-source',()=>true);
 await until(()=>js(a,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby A');
 // Every capture is a new "window": 1280×720 first, then 960×540, …; window.__refuse makes the next pick fail like a cancelled dialog.
 await js(a,`window.__shares=[];window.__refuse=false;navigator.mediaDevices.getDisplayMedia=async()=>{if(window.__refuse){window.__refuse=false;throw new DOMException('cancelled','NotAllowedError');}
   const sizes=[[1280,720],[960,540],[1024,576]],[w,h]=sizes[window.__shares.length%3];const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;const ctx=canvas.getContext('2d');let n=0;const hue=window.__shares.length*110;
   setInterval(()=>{n++;ctx.fillStyle='hsl('+hue+' 40% 18%)';ctx.fillRect(0,0,w,h);ctx.fillStyle='hsl('+((hue+n*4)%360)+' 70% 55%)';ctx.fillRect((n*9)%w,(n*5)%h,160,100);ctx.fillStyle='#fff';ctx.font='30px monospace';ctx.fillText('window '+window.__shares.length+' frame '+n,40,70);},1000/30);
   const s=canvas.captureStream(30);window.__shares.push(s.getVideoTracks()[0]);return s;};
   window.__pcs=0;const P=window.RTCPeerConnection;window.RTCPeerConnection=function(...x){window.__pcs++;return new P(...x);};window.RTCPeerConnection.prototype=P.prototype;Object.assign(window.RTCPeerConnection,{generateCertificate:P.generateCertificate});0`);
 await join(a,'Ведущий');await join(b,'Зритель');
 await until(()=>js(a,'(document.querySelector(".r15-shell")?.shadowRoot.querySelectorAll("[data-r15-person]").length||0)===2'),'Two people');await wait(1500);
 await js(a,'document.querySelector("#shareScreen").click()');await until(()=>js(a,'Boolean(document.querySelector(".screen-options-modal [data-screen-start]"))'),'Screen dialog');
 const fps120=await js(a,'[...document.querySelector(".screen-options-modal [data-screen-fps]").options].find(o=>o.value==="120")?.textContent||""');
 assert.match(fps120,/источник/,'the 120 fps choice says the source decides: «'+fps120+'»');
 await js(a,`(()=>{const m=document.querySelector('.screen-options-modal');const set=(sel,v)=>{const el=m.querySelector(sel);if(el&&[...el.options].some(o=>o.value===v)){el.value=v;el.dispatchEvent(new Event('change',{bubbles:true}));}};set('[data-screen-quality]','720');set('[data-screen-fps]','30');m.querySelector('[data-screen-start]').click();})()`);
 await until(()=>js(a,'Boolean(document.querySelector("[data-screen-source]"))'),'Source picker');await js(a,'document.querySelector("[data-screen-source]").click()');
 await until(()=>js(b,'Boolean(document.querySelector("[data-screen-audio-status]"))'),'Viewer player',300);await js(b,'document.querySelector("[data-screen-watch]")?.click()');
 await until(()=>js(b,`Boolean(${PICTURE})`),'Viewer picture',300);
 const first=await js(b,PICTURE);assert.equal(first.h,720,'first window reaches the viewer: '+JSON.stringify(first));
 await wait(2500);const pcs=await js(a,'window.__pcs');
 // 1. «Сменить окно» is on the presenter's player only.
 const btn=await js(a,'(()=>{const x=document.querySelector("[data-screen-source-change]");return x?{hidden:x.hidden,text:x.textContent.trim()}:null;})()');
 assert.ok(btn&&!btn.hidden,'the presenter has «Сменить окно»: '+JSON.stringify(btn));
 assert.equal(await js(b,'(()=>{const x=document.querySelector("[data-screen-source-change]");return x?x.hidden:true;})()'),true,'a viewer has no «Сменить окно»');
 await shot(a,'Screen-source-presenter.png');
 // 2. The swap: the viewer never loses the player.
 let lost=0;const watchdog=setInterval(async()=>{try{if(!await js(b,'Boolean(document.querySelector("[data-screen-economy],[data-screen-live]"))'))lost++;}catch{}},200);
 await js(a,'document.querySelector("[data-screen-source-change]").click()');
 await until(()=>js(a,'Boolean(document.querySelector("[data-screen-source]"))'),'Source picker for the swap');await js(a,'document.querySelector("[data-screen-source]").click()');
 await until(async()=>{const p=await js(b,PICTURE);return p&&p.h===540;},'the viewer sees the new window (960×540)',200);
 clearInterval(watchdog);
 assert.equal(lost,0,'the viewer kept the player during the swap');
 assert.equal(await js(a,'window.__pcs'),pcs,'no new peer connection for the swap');
 assert.deepEqual(await js(a,'window.__shares.map(t=>t.readyState)'),['ended','live'],'the old capture is released, the new one is live');
 assert.match(await toasts(a),/Источник трансляции сменён/,'the presenter is told about the swap');
 await until(()=>js(a,'/к\\/с/.test(document.querySelector("[data-screen-live]")?.textContent||"")'),'the share goes on for the presenter (live numbers are back within 4 s)',40);
 await shot(b,'Screen-source-viewer-after-swap.png');
 // 3. Refusing to pick: the share continues with the previous window.
 await wait(1200);await js(a,'window.__refuse=true;document.querySelector("[data-screen-source-change]").click()');
 if(await until(()=>js(a,'Boolean(document.querySelector("[data-screen-source]"))'),'picker',30).catch(()=>false))await js(a,'document.querySelector("[data-screen-source]").click()');
 await until(async()=>/Источник не выбран/.test(await toasts(a)),'message about the refused pick',80);
 await wait(1500);const kept=await js(b,PICTURE);assert.equal(kept?.h,540,'the previous window is still shown: '+JSON.stringify(kept));
 assert.equal(await js(a,'window.__shares.filter(t=>t.readyState==="live").length'),1,'still one live capture');
 // 4. The captured window is closed: the share ends with a message, for the viewer too.
 await wait(4500);
 await js(a,'(()=>{const t=window.__shares.find(t=>t.readyState==="live");t.dispatchEvent(new Event("ended"));})()');
 await until(()=>js(a,'!document.querySelector("[data-screen-live]")'),'the share ends for the presenter',100);
 const said=await toasts(a);assert.match(said,/закрыт/i,'the presenter is told why the share ended: «'+said.trim().slice(0,120)+'»');
 await until(()=>js(b,'!document.querySelector("[data-screen-economy]")&&!document.querySelector("[data-screen-live]")'),'the player goes away for the viewer',150);
 assert.equal(await js(a,'window.__shares.filter(t=>t.readyState==="live").length'),0,'no capture left running');
 await shot(a,'Screen-source-closed.png');
 console.log('PASS: «Сменить окно» swaps the source without stopping the share (viewer keeps the player, no new connection, old capture released); a refused pick keeps the old window; a closed window ends the share with a message; 120 fps is labelled honestly');code=0;
}catch(e){console.error(e);try{console.log('DEBUG A',await js(a,'JSON.stringify({live:document.querySelector("[data-screen-live]")?.textContent,toast:document.querySelector(".toast-host")?.innerText,modal:document.querySelector(".modal-bg")?.className,shares:window.__shares?.length})'));console.log('DEBUG B',await js(b,'JSON.stringify({videos:[...document.querySelectorAll("video")].map(v=>[v.videoWidth,v.readyState,v.paused]),watch:Boolean(document.querySelector("[data-screen-watch]")),status:document.querySelector("[data-screen-audio-status]")?.textContent,live:document.querySelector("[data-screen-live]")?.textContent})'));}catch{}}finally{app.emit('before-quit');app.exit(code);}}
run();

// 15.1: over a slow network no screen is ever shown bare. In 15.0.0 every new screen («Дом», the room, «Мой сервер»)
// carried its own <link> to v15.css and downloaded it again on each mount; the server sends files with «no-store», so
// on a real network the screen stood without styles for seconds (huge icons in the corner). The page is throttled
// here (400 ms per request, a thin line, the service worker bypassed) and watched every frame while a room is
// entered, left and entered again.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-slownet151-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=300){for(let i=0;i<tries;i++){if(await fn().catch(()=>false))return;await wait(100);}throw Error('Timeout: '+label);}
// watches every animation frame: a shell that is on the page, visible, and whose inner layout is not styled yet
const WATCH=`(()=>{if(window.__bare)return 0;window.__bare={frames:0,bare:0,first:'',t0:performance.now()};const tick=()=>{const b=window.__bare;b.frames++;for(const h of document.querySelectorAll('.h15-shell,.o15-shell')){const r=h.shadowRoot?.querySelector('.h15');if(!r)continue;const vis=getComputedStyle(h).visibility!=='hidden'&&h.getClientRects().length>0;const styled=getComputedStyle(r).display==='grid'||getComputedStyle(r).position==='absolute';if(vis&&!styled){b.bare++;if(!b.first)b.first=h.className+' at frame '+b.frames;}}requestAnimationFrame(tick);};requestAnimationFrame(tick);return 1;})()`;
(async()=>{try{
 await import('../desktop/main.mjs');await until(async()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))&&Boolean(document.querySelector(".h15-shell"))'),'Home');
 await js(`for(const k of ['voxora-glass-intro','voxora-field-hint','voxora-first-run-v2'])localStorage.setItem(k,'1');localStorage.setItem('voxora-hints','0');0`);
 await wait(1200);await js('document.querySelectorAll(".modal-bg").forEach(m=>m.remove());0');
 const dbg=a.webContents.debugger;dbg.attach('1.3');await dbg.sendCommand('Network.enable');
 await dbg.sendCommand('Network.setBypassServiceWorker',{bypass:true});await dbg.sendCommand('Network.setCacheDisabled',{cacheDisabled:true});
 await dbg.sendCommand('Network.emulateNetworkConditions',{offline:false,latency:400,downloadThroughput:40000,uploadThroughput:20000});
 await js(WATCH);
 const room='slow-'+Date.now().toString(36);
 const enter=async()=>{await js(`document.querySelector('#lobbyJoinByAddress').click();0`);await until(()=>js('Boolean(document.querySelector("#room"))'),'Form');
  await js(`for(const [id,v] of [['name','Пегма'],['room',${JSON.stringify(room)}]]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();0`);const t=Date.now();
  await until(()=>js('Boolean(document.querySelector(".r15-shell"))&&Boolean(document.querySelector("#leave"))'),'Room');const took=Date.now()-t;await wait(2500);return took;};
 const leave=async()=>{await js('document.querySelector("#leave").click();0');await until(()=>js('!document.querySelector(".r15-shell")&&Boolean(document.querySelector(".h15-shell"))'),'Left');await wait(2500);};
 // the noise model is fetched ahead of time while the app is idle (150 KB over this thin line takes a few seconds)
 await wait(9000);
 const first=await enter();await leave();const second=await enter();await leave();
 console.log('entering a room over the slow network: '+first+' ms, again '+second+' ms');
 assert.ok(first<2500&&second<2500,'entering a room does not wait for downloads ('+first+' / '+second+' ms; in 15.0.1 the first one took over 5 s)');
 const r=await js('window.__bare');const again=await js(`performance.getEntriesByType('resource').filter(e=>e.name.includes('/v15.css')&&e.startTime>window.__bare.t0).length`);
 console.log('watched '+r.frames+' frames; bare frames '+r.bare+(r.first?' (first: '+r.first+')':'')+'; v15.css downloads after throttling '+again);
 assert.ok(r.frames>100,'the page was watched');
 assert.equal(r.bare,0,'no visible screen without its styles (first: '+r.first+')');
 assert.equal(again,0,'the styles of the new screens are not downloaded again when a screen opens');
 console.log('PASS: over a slow network (400 ms a request) entering and leaving a room twice shows no bare screen and downloads v15.css no more');code=0;
}catch(e){console.error('FAIL: '+(e?.stack||e));}finally{try{a?.webContents.debugger.detach();}catch{}app.emit('before-quit');app.exit(code);}})();

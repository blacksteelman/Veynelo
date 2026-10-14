// 16.0: the offline worker installs (until 16.0 cache.addAll got duplicate paths and every install failed silently,
// so each launch waited for ~90 files from the server), and a second launch over a slow network paints from the saved
// copy at once. A new release changes the cache name, so the new files are stored anew.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-sw16-')));
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=300){for(let i=0;i<tries;i++){if(await fn().catch(()=>false))return;await wait(100);}throw Error('Timeout: '+label);}
(async()=>{try{
 await import('../desktop/main.mjs');await until(async()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 await until(()=>js('Boolean(document.querySelector(".h15-shell"))'),'Home');
 await until(()=>js('Boolean(navigator.serviceWorker.controller)'),'the worker installs and takes the page',250);
 const kept=await js(`(async()=>{const k=await caches.keys();const c=await caches.open(k[0]);return {name:k[0],n:(await c.keys()).length};})()`);
 const version=fs.readFileSync(new URL('../VERSION',import.meta.url),'utf8').trim();
 assert.ok(kept.name.includes('v'+version),'the cache is named after this release ('+kept.name+')');assert.ok(kept.n>=80,'the app files are kept ('+kept.n+')');
 const d=a.webContents.debugger;d.attach('1.3');await d.sendCommand('Network.enable');await d.sendCommand('Network.emulateNetworkConditions',{offline:false,latency:400,downloadThroughput:40000,uploadThroughput:20000});
 a.webContents.reload();await wait(300);await until(()=>js('Boolean(document.querySelector(".h15-shell"))'),'Home after reload');
 const fcp=await js(`Math.round(performance.getEntriesByType('paint').find(e=>e.name==='first-contentful-paint')?.startTime||99999)`);
 console.log('cache '+kept.name+' with '+kept.n+' files; first paint of a second launch over a 400 ms network: '+fcp+' ms');
 assert.ok(fcp<1500,'a second launch paints from the saved copy ('+fcp+' ms; without the worker it was about 8 s)');
 try{d.detach();}catch{}
 console.log('PASS: the offline worker installs, keeps '+kept.n+' files under '+kept.name+', and a second launch over a slow network paints in '+fcp+' ms');code=0;
}catch(e){console.error('FAIL: '+(e?.stack||e));}finally{app.emit('before-quit');app.exit(code);}})();

import {app,BrowserWindow} from 'electron';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-mem-')));process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{try{await import('../desktop/main.mjs');let a;for(let i=0;i<100;i++){a=BrowserWindow.getAllWindows()[0];if(a&&!a.webContents.isLoading())break;await wait(100);}
 a.setOpacity(0);a.showInactive();await wait(7000);
 for(const p of app.getAppMetrics())console.log(`MEM ${p.type.padEnd(10)} ${(p.name||p.serviceName||'').padEnd(28)} ws ${Math.round(p.memory.workingSetSize/1024)} MB private ${Math.round((p.memory.privateBytes||0)/1024)} MB`);
 console.log('WINDOWS '+BrowserWindow.getAllWindows().map(w=>w.getTitle()+(w.isVisible()?'':' (hidden)')).join(' | '));
 const heap=await a.webContents.executeJavaScript('({js:Math.round(performance.memory.usedJSHeapSize/1048576),dom:document.querySelectorAll("*").length,css:[...document.styleSheets].reduce((s,x)=>{try{return s+x.cssRules.length}catch{return s}},0)})');console.log('PAGE '+JSON.stringify(heap));
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(0);}})();

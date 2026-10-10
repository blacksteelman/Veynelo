import {app,BrowserWindow} from 'electron';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-off-')));process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';process.env.VOXORA_DEFAULT_SERVER='https://5.16.20.122:9';
const wait=ms=>new Promise(r=>setTimeout(r,ms));const out=process.env.VOXORA_QA_OUT||os.tmpdir();
(async()=>{try{await import('../desktop/main.mjs');let a;for(let i=0;i<200;i++){a=BrowserWindow.getAllWindows()[0];if(a&&!a.webContents.isLoading())break;await wait(150);}
 a.setContentSize(1100,720);a.setOpacity(0);a.showInactive();await wait(900);a.webContents.invalidate();await wait(300);fs.writeFileSync(path.join(out,'Own13-offline.png'),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());
 await a.webContents.executeJavaScript('window.voxoraDesktop.useLocalServer()');for(let i=0;i<120;i++){if(/^http:/.test(a.webContents.getURL())&&!a.webContents.isLoading())break;await wait(150);}await wait(2500);
 await a.webContents.executeJavaScript('for(const k of ["voxora-glass-intro","voxora-first-run-v2"])localStorage.setItem(k,"1");document.querySelectorAll(".modal-bg").forEach(m=>m.remove());document.querySelector("#lobbyServer").click();0');await wait(1200);
 a.webContents.invalidate();await wait(300);fs.writeFileSync(path.join(out,'Own13-server-window.png'),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());
 await a.webContents.executeJavaScript('document.querySelector(".desktop-server-other").open=true;document.querySelector(".desktop-server-other").scrollIntoView({block:"center"});0');await wait(500);a.webContents.invalidate();await wait(300);fs.writeFileSync(path.join(out,'Own13-server-other.png'),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());
 console.log('SHOTS ok');}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(0);}})();

// Real picture of the window with its own frame (system window capture, so the floating window buttons are in it).
// VOXORA_THEME picks the look. Screenshot only.
import {app,BrowserWindow,desktopCapturer} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-frameshot-')));
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
const THEME=process.env.VOXORA_THEME||'glass',SCHEME=process.env.VOXORA_SCHEME||'dark';
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1100,700);a.setPosition(0,0);a.setSkipTaskbar(true);a.showInactive();
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
 await js(`localStorage.setItem('voxora-glass-intro','1');localStorage.setItem('voxora-first-run-v2','1');localStorage.setItem('voxora-hint-wrist','1');localStorage.setItem('voxora-hint-pda','1');sessionStorage.setItem('voxora-termlink-boot','1');sessionStorage.setItem('voxora-pda-boot','1');localStorage.setItem('voxora-design-v1',${JSON.stringify(JSON.stringify({surface:THEME,accent:'#ff8a5c',radius:14,mode:SCHEME}))});location.reload()`);
 await until(()=>js(`document.documentElement.dataset.design===${JSON.stringify(THEME)}&&Boolean(document.querySelector("#lobbyJoinByAddress"))`),'Theme');await wait(2500);
 const title='VEYNELO frame QA '+Date.now();a.setTitle(title);await wait(300);
 const sources=await desktopCapturer.getSources({types:['window'],thumbnailSize:{width:1100,height:700}});
 const own=sources.find(s=>s.name===title);if(!own)throw Error('window source not found');
 fs.writeFileSync(path.join(out,`FrameReal-${THEME}-${SCHEME}.png`),own.thumbnail.toPNG());
 console.log('PASS: real window picture saved');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

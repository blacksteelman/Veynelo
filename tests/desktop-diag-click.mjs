// Diagnostic helper: in a given look, press one element with a real mouse click and with a script click, and say what
// happened. VOXORA_THEME, VOXORA_DIAG_SELECTOR (default #lobbyHow), VOXORA_DIAG_ROOM=1 to do it inside a room.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-diag-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const THEME=process.env.VOXORA_THEME||'terminal',SEL=process.env.VOXORA_DIAG_SELECTOR||'#lobbyHow';
let a;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return true;await wait(100);}throw Error('Timeout: '+label);}
(async()=>{try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
 await js(`for(const k of ['voxora-glass-intro','voxora-field-hint','voxora-first-run-v2','voxora-hint-wrist','voxora-hint-pda'])localStorage.setItem(k,'1');localStorage.setItem('voxora-name','Пегма');localStorage.setItem('voxora-hints','0');sessionStorage.setItem('voxora-termlink-boot','1');sessionStorage.setItem('voxora-pda-boot','1');localStorage.setItem('voxora-design-v1',${JSON.stringify(JSON.stringify({surface:THEME,accent:'#d9a441',radius:14,mode:'dark'}))});location.reload()`);
 await until(()=>js(`document.documentElement.dataset.design===${JSON.stringify(THEME)}&&Boolean(document.querySelector("#lobbyJoinByAddress"))`),'Themed');await wait(1800);await js('document.querySelectorAll(".modal-bg").forEach(m=>m.remove())');
 const info=await js(`(()=>{const el=document.querySelector(${JSON.stringify(SEL)});if(!el)return null;const r=el.getBoundingClientRect(),x=Math.round(r.left+r.width/2),y=Math.round(r.top+r.height/2);const chain=[];for(let e=document.elementFromPoint(x,y);e&&chain.length<5;e=e.parentElement)chain.push((e.id?'#'+e.id:e.tagName.toLowerCase()+(typeof e.className==='string'&&e.className?'.'+e.className.split(' ')[0]:''))+'['+getComputedStyle(e).webkitAppRegion+','+getComputedStyle(e).pointerEvents+']');
  window.__ev=[];for(const t of ['pointerdown','mousedown','mouseup','click'])document.addEventListener(t,e=>window.__ev.push(t+'@'+(e.target.id||e.target.tagName)),true);return {x,y,rect:[Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)],chain,zoom:getComputedStyle(document.documentElement).zoom,vw:innerWidth,vh:innerHeight};})()`);
 console.log('DIAG target',JSON.stringify(info));
 a.webContents.sendInputEvent({type:'mouseMove',x:info.x,y:info.y});await wait(50);a.webContents.sendInputEvent({type:'mouseDown',x:info.x,y:info.y,button:'left',clickCount:1});await wait(40);a.webContents.sendInputEvent({type:'mouseUp',x:info.x,y:info.y,button:'left',clickCount:1});await wait(600);
 console.log('DIAG real click → events',JSON.stringify(await js('window.__ev')),'modals',await js('document.querySelectorAll(".modal-bg").length'));
 await js('document.querySelectorAll(".modal-bg").forEach(m=>m.remove());window.__ev=[]');await js(`document.querySelector(${JSON.stringify(SEL)}).click()`);await wait(500);
 console.log('DIAG script click → events',JSON.stringify(await js('window.__ev')),'modals',await js('document.querySelectorAll(".modal-bg").length'));
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(0);}})();

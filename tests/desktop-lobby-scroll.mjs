// Short windows: the lobby and the connect form scroll, so every control stays reachable.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-scroll-')));
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=100){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function shot(name){await wait(400);a.webContents.invalidate();await wait(150);fs.writeFileSync(path.join(out,name),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
// Scroll the nearest scrollable ancestor with the wheel and check the element can be hit.
// Real wheel input over the element's column (programmatic scrollIntoView would also move overflow:hidden boxes).
async function reachable(sel){
  await js('document.querySelectorAll("*").forEach(e=>{if(e.scrollTop)e.scrollTop=0});0');
  const x=await js(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return -1;const b=e.getBoundingClientRect();return Math.round(b.left+b.width/2)})()`);if(x<0)return 'missing';
  const y=Math.round((await js('innerHeight'))/2);
  for(let i=0;i<25;i++){
    if(await js(`(()=>{const b=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return b.top>=0&&b.bottom<=innerHeight})()`))break;
    a.webContents.sendInputEvent({type:'mouseWheel',x,y,deltaX:0,deltaY:-60,canScroll:true});await wait(120);}
  await wait(300);
  return js(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});const b=e.getBoundingClientRect(),hit=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);
    return e.contains(hit)&&b.bottom<=innerHeight+1?'ok':'blocked: bottom '+Math.round(b.bottom)+' of '+innerHeight+', hit '+(hit?.id||hit?.className||hit?.tagName);})()`);
}
const chain=sel=>js(`(()=>{const out=[];let e=document.querySelector(${JSON.stringify(sel)});while(e&&e!==document.documentElement){const s=getComputedStyle(e);out.push((e.id?'#'+e.id:'')+'.'+String(e.className).split(' ').slice(0,2).join('.')+' h'+e.clientHeight+'/'+e.scrollHeight+' '+s.overflowY+' '+s.height);e=e.parentElement;}return out.join('\\n')})()`);
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,600);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
 await shot('Scroll-lobby-600.png');
 const lobby=await reachable('.lobby-v55 .product-directory-search,.product-directory-search');console.log('LOBBY search',lobby);
 await js('document.querySelector("#lobbyJoinByAddress").click()');await until(()=>js('Boolean(document.querySelector("#room"))'),'Form');await wait(400);
 await shot('Scroll-form-600.png');
 const join=await reachable('#join');console.log('FORM join',join);
 if(join!=='ok')console.log(await chain('#join'));
 assert.equal(join,'ok','Join button reachable at 600 px');
 await shot('Scroll-form-600-scrolled.png');
 a.setContentSize(1280,480);await wait(500);const tiny=await reachable('#join');console.log('FORM join 480',tiny);assert.equal(tiny,'ok','Join button reachable at 480 px');
 console.log('PASS: lobby and connect form scroll in short windows');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

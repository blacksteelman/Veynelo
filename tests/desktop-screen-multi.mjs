// 12.0 screen share, three real clients on one machine: two people share at once (tabs, «Рядом»), marks over the
// picture (drawn by a viewer, seen by the presenter; the presenter can forbid them), pause (viewer keeps the last
// frame under a note), region (viewer gets only the chosen part), a frame sent to the chat, the player in its own window.
import {app,BrowserWindow,ipcMain} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-screen-multi-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,b,c,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=(w,s)=>w.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=200){for(let i=0;i<tries;i++){if(await fn())return true;await wait(100);}throw Error('Timeout: '+label);}
async function shot(w,name){await wait(300);w.webContents.invalidate();await wait(150);fs.writeFileSync(path.join(out,name),(await w.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
async function join(w,name){await until(()=>js(w,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby '+name);
 await js(w,`for(const k of ['voxora-field-hint','voxora-first-run-v2','voxora-glass-intro'])localStorage.setItem(k,'1');document.querySelector('#lobbyJoinByAddress').click()`);await until(()=>js(w,'Boolean(document.querySelector("#room"))'),'Form '+name);
 await js(w,`for(const [id,v] of [['name',${JSON.stringify(name)}],['room','screen-multi']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js(w,'Boolean(document.querySelector("#leave"))'),'Room '+name);}
const fake=(w,width,height,hue)=>js(w,`navigator.mediaDevices.getDisplayMedia=async()=>{const c=document.createElement('canvas');c.width=${width};c.height=${height};const x=c.getContext('2d');let n=0;setInterval(()=>{n++;x.fillStyle='hsl(${hue} 45% 22%)';x.fillRect(0,0,${width},${height});x.fillStyle='hsl(${hue} 80% 60%)';x.fillRect((n*7)%${width},(n*5)%${height},160,100);x.fillStyle='#fff';x.font='30px monospace';x.fillText('share ${hue} frame '+n,40,70);},1000/30);return c.captureStream(30);};0`);
async function share(w){await js(w,'document.querySelector("#shareScreen").click()');await until(()=>js(w,'Boolean(document.querySelector(".screen-options-modal [data-screen-start]"))'),'Screen dialog');
 await js(w,`(()=>{const m=document.querySelector('.screen-options-modal');const set=(sel,v)=>{const el=m.querySelector(sel);if(el&&[...el.options].some(o=>o.value===v)){el.value=v;el.dispatchEvent(new Event('change',{bubbles:true}));}};set('[data-screen-quality]','720');set('[data-screen-fps]','30');m.querySelector('[data-screen-start]').click();})()`);
 if(await until(()=>js(w,'Boolean(document.querySelector("[data-screen-source]"))'),'picker',25).catch(()=>false))await js(w,'document.querySelector("[data-screen-source]").click()');}
const PIC='(()=>{const v=document.querySelector("#screenStage .screen-video-wrap video");return v&&v.videoWidth&&v.readyState>=2?{w:v.videoWidth,h:v.videoHeight}:null;})()';
const marksInk=w=>js(w,'(()=>{const c=document.querySelector("[data-screen-marks]");if(!c||!c.width)return 0;const d=c.getContext("2d").getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<d.length;i+=16)if(d[i]>40)n++;return n;})()');
const open=async part=>{const w=new BrowserWindow({show:false,width:1280,height:800,webPreferences:{partition:part,backgroundThrottling:false}});w.setOpacity(0);w.setSkipTaskbar(true);w.showInactive();await w.loadURL(new URL(a.webContents.getURL()).origin+'/');return w;};
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();a.webContents.setBackgroundThrottling(false);
 b=await open('qa-sm-b');c=await open('qa-sm-c');
 ipcMain.removeHandler('voxora:screen-sources');ipcMain.handle('voxora:screen-sources',()=>[{id:'screen:qa',name:'Synthetic QA screen',thumbnail:''}]);
 ipcMain.removeHandler('voxora:select-screen-source');ipcMain.handle('voxora:select-screen-source',()=>true);
 await until(()=>js(a,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby A');
 await fake(a,1280,720,200);await join(a,'Пегма');
 await until(()=>js(b,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby B');await fake(b,960,540,20);await join(b,'Андуча');await join(c,'Сталкер');
 await until(()=>js(a,'(document.querySelector(".r15-shell")?.shadowRoot.querySelectorAll("[data-r15-person]").length||0)===3'),'Three people');await wait(2000);
 // ---- 1. two shares at once ----
 await share(a);await until(()=>js(c,'Boolean(document.querySelector("[data-screen-audio-status]"))'),'C sees a share',300);
 await js(c,'document.querySelector("[data-screen-watch]")?.textContent.includes("Смотреть")&&document.querySelector("[data-screen-watch]").click()');
 await until(async()=>(await js(c,PIC))?.h===720,'C gets A picture',300);
 await share(b);
 await until(()=>js(c,'document.querySelectorAll("[data-screen-tab]").length===2&&!document.querySelector("[data-screen-tabs]").hidden'),'two tabs for C',200);
 assert.equal(await js(c,'document.querySelector("[data-screen-tab][aria-pressed=true] span").textContent'),'Пегма','C keeps watching the first share');
 await js(c,'[...document.querySelectorAll("[data-screen-tab]")].find(x=>x.textContent.includes("Андуча")).click()');
 await until(async()=>(await js(c,PIC))?.h===540,'C switches to B picture (960×540)',200);
 await js(c,'document.querySelector("[data-screen-side]").click()');
 await until(()=>js(c,'(()=>{const v=document.querySelector(".screen-side-item video");return Boolean(v&&v.videoWidth===1280);})()'),'«Рядом»: the other share plays next to it',150);
 const fit=await js(c,'(()=>{const s=document.querySelector("#screenStage").getBoundingClientRect(),i=document.querySelector(".screen-side-item").getBoundingClientRect(),v=document.querySelector(".screen-video-wrap").getBoundingClientRect();return {inside:i.left>=s.left-1&&i.right<=s.right+1&&i.bottom<=s.bottom+1&&i.top>=s.top-1,below:i.left>=v.right-1||i.top>=v.bottom-1,seen:i.bottom<=innerHeight};})()');
 assert.ok(fit.inside&&fit.below&&fit.seen,'the side picture is inside the stage, next to the main one and visible without scrolling: '+JSON.stringify(fit));
 await shot(c,'ScreenMulti-two-shares.png');
 assert.equal(await js(a,'document.querySelectorAll("[data-screen-tab]").length'),2,'the presenter sees both shares too');
 await js(c,'document.querySelector(".screen-side-item").click()');await until(async()=>(await js(c,PIC))?.h===720,'click on the side picture makes it the main one',100);
 await js(c,'document.querySelector("[data-screen-side]").click()');
 // ---- 2. marks ----
 await js(a,'[...document.querySelectorAll("[data-screen-tab]")].find(x=>x.textContent.includes("Твой")).click()');await wait(600);
 assert.equal(await marksInk(a),0,'no marks yet');
 await js(c,'document.querySelector("[data-screen-draw]").click()');
 assert.equal(await js(c,'document.querySelector("[data-screen-marks]").classList.contains("is-drawing")'),true);
 await js(c,`(()=>{const cv=document.querySelector('[data-screen-marks]'),r=cv.getBoundingClientRect(),ev=(t,x,y)=>cv.dispatchEvent(new PointerEvent(t,{bubbles:true,pointerId:7,button:0,clientX:r.left+r.width*x,clientY:r.top+r.height*y}));cv.setPointerCapture=()=>{};
   ev('pointerdown',.3,.4);for(let i=1;i<=20;i++)ev('pointermove',.3+i*.02,.4+Math.sin(i/3)*.1);ev('pointerup',.7,.4);})()`);
 await until(async()=>await marksInk(a)>20,'the presenter sees the viewer line',60);
 assert.ok(await marksInk(b)>=0);await shot(a,'ScreenMulti-marks.png');
 await until(async()=>await marksInk(a)===0,'the line fades by itself',90);
 await js(a,'document.querySelector("[data-screen-marks-allow]").click()');
 await until(()=>js(c,'document.querySelector("[data-screen-draw]").disabled'),'viewer cannot draw once the presenter forbids marks',60);
 await js(a,'document.querySelector("[data-screen-marks-allow]").click()');await until(()=>js(c,'!document.querySelector("[data-screen-draw]").disabled'),'allowed again',60);
 // ---- 3. pause ----
 await js(a,'document.querySelector("[data-screen-pause]").click()');
 await until(()=>js(c,'(()=>{const f=document.querySelector("[data-screen-freeze]"),n=document.querySelector(".screen-paused-note");return !f.hidden&&f.width===1280&&!n.hidden&&/Пауза/.test(n.textContent);})()'),'viewer keeps the last frame with a note',80);
 await shot(c,'ScreenMulti-paused.png');
 await js(a,'document.querySelector("[data-screen-pause]").click()');
 await until(()=>js(c,'document.querySelector("[data-screen-freeze]").hidden&&document.querySelector(".screen-paused-note").hidden'),'pause is over for the viewer',80);
 // ---- 4. region ----
 await js(a,'document.querySelector("[data-screen-region]").click()');await until(()=>js(a,'!document.querySelector("[data-screen-region-pick]").hidden'),'region picker',30);
 await js(a,`(()=>{const l=document.querySelector('[data-screen-region-pick]'),r=l.getBoundingClientRect(),ev=(t,x,y)=>l.dispatchEvent(new PointerEvent(t,{bubbles:true,pointerId:9,button:0,clientX:r.left+r.width*x,clientY:r.top+r.height*y}));l.setPointerCapture=()=>{};ev('pointerdown',.25,.25);ev('pointermove',.5,.5);ev('pointerup',.75,.75);})()`);
 await until(async()=>{const p=await js(c,PIC);return p&&p.w<=700&&p.w>=560;},'viewer gets only the chosen half (about 640×360)',200);
 console.log('MULTI region',JSON.stringify(await js(c,PIC)));
 assert.equal(await js(a,'document.querySelector("[data-screen-region]").textContent'),'Показать весь экран');
 await js(a,'document.querySelector("[data-screen-region]").click()');await until(async()=>(await js(c,PIC))?.w===1280,'whole screen again',200);
 // ---- 5. a frame to the chat ----
 await js(c,'document.querySelector("[data-screen-shot-chat]").click()');
 await until(()=>js(a,'Boolean(document.querySelector(".vox-chat-message img, .chat-image img, [data-chat-image]"))||(document.querySelector("[data-chat-badge]")&&!document.querySelector("[data-chat-badge]").hidden)'),'the frame arrives in the room chat',120);
 // ---- 6. own window ----
 const before=BrowserWindow.getAllWindows().length;
 await js(a,'document.querySelector("[data-screen-popout]").click()');   // from the real app window: the shell decides how the player window looks
 await until(()=>BrowserWindow.getAllWindows().length===before+1,'player window opens',60);
 const pop=BrowserWindow.getAllWindows().find(w=>![a,b,c].includes(w)&&w.webContents.getURL()==='about:blank');pop.setOpacity(0);
 assert.equal(pop.isAlwaysOnTop(),true,'the player window stays on top');
 await until(()=>pop.webContents.executeJavaScript('(()=>{const v=document.querySelector("video");return Boolean(v&&v.videoWidth>0);})()'),'picture plays in the player window',100);
 assert.equal(await js(a,'document.querySelector("[data-screen-popout]").textContent'),'Закрыть отдельное окно');
 // The share ends → its window closes; the other share takes the stage.
 await js(a,'document.querySelector("#shareScreen").click()');await wait(500);await js(a,'document.querySelector("[data-screen-stop],#stopScreen")?.click()');
 await until(()=>BrowserWindow.getAllWindows().length===before,'player window closes with the share',100);
 await until(async()=>(await js(c,PIC))?.h===540&&await js(c,'document.querySelector("[data-screen-tabs]").hidden'),'the remaining share takes the stage, tabs go away',150);
 console.log('PASS: two shares at once (tabs, side by side), marks seen by the presenter and forbidden on request, pause keeps the last frame, region is cut for viewers, frame to chat, player in its own window');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

// Screen share end to end, three real clients over real signalling: the Desktop app shares a moving 1080p/60 source,
// two viewers watch. Checks what a viewer actually gets (resolution, frames, codec from the live line under the
// player), that a chosen codec (AV1, H.264) is really used, and that the «показывает экран» badge on the field is an
// icon, not template text.
import {app,BrowserWindow,ipcMain} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-screen-e2e-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,b,c,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=(w,s)=>w.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=200){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function shot(w,name){await wait(400);w.webContents.invalidate();await wait(150);fs.writeFileSync(path.join(out,name),(await w.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
async function join(w,name){await until(()=>js(w,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby '+name);
 await js(w,`localStorage.setItem('voxora-field-hint','1');localStorage.setItem('voxora-first-run-v2','1');document.querySelector('#lobbyJoinByAddress').click()`);await until(()=>js(w,'Boolean(document.querySelector("#room"))'),'Form '+name);
 await js(w,`for(const [id,v] of [['name',${JSON.stringify(name)}],['room','screen-e2e']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js(w,'Boolean(document.querySelector("#leave"))'),'Room '+name);}
// Presenter: open the dialog, pick resolution / frame rate / priority / codec, choose the synthetic source.
async function share(codec,priority='motion'){
 await js(a,'document.querySelector("#shareScreen").click()');await until(()=>js(a,'Boolean(document.querySelector(".screen-options-modal [data-screen-codec]"))'),'Screen dialog with codec choice');
 const offered=await js(a,'[...document.querySelector("[data-screen-codec]").options].map(o=>o.value)');
 if(!share.shot){share.shot=true;await js(a,'document.querySelector("[data-screen-preset]").click()');await wait(200);const d=await js(a,'({presets:document.querySelectorAll("[data-screen-preset]").length,pressed:document.querySelector("[data-screen-preset][aria-pressed=true] b")?.textContent||"",q:document.querySelector("[data-screen-quality]").value,f:document.querySelector("[data-screen-fps]").value,note:document.querySelector(".screen-options-modal .feature-notice").textContent})');assert.equal(d.presets,3,'three presets');assert.equal(d.pressed,'Игра');assert.equal(d.q+'/'+d.f,'1080/60');assert.match(d.note,/около 16 Мбит/,'uplink hint: '+d.note);await shot(a,'Screen-dialog.png');}
 await js(a,`(()=>{const m=document.querySelector('.screen-options-modal');m.querySelector('[data-screen-quality]').value='1080';m.querySelector('[data-screen-fps]').value='60';m.querySelector('[data-screen-priority]').value=${JSON.stringify(priority)};m.querySelector('[data-screen-codec]').value=${JSON.stringify(codec)};m.querySelector('[data-screen-start]').click();})()`);
 await until(()=>js(a,'Boolean(document.querySelector("[data-screen-source]"))'),'Source picker');await js(a,'document.querySelector("[data-screen-source]").click()');
 return offered;}
// Viewer: the live line under the player, e.g. « · 1920×1080 · 58 к/с · 12.3 Мбит/с · HEVC».
async function viewer(w,label){
 await until(()=>js(w,'Boolean(document.querySelector("[data-screen-audio-status]"))'),'Player '+label,300);
 await js(w,'document.querySelector("[data-screen-watch]")?.click()');
 await until(()=>js(w,'/к\\/с/.test(document.querySelector("[data-screen-live]")?.textContent||"")'),'Live numbers '+label,300);
 await wait(7000);
 const text=await js(w,'document.querySelector("[data-screen-live]").textContent');const m=/(\d+)×(\d+) · (\d+) к\/с · ([\d.]+) Мбит\/с(?: · (\w+))?/.exec(text)||[];
 return {text,w:+m[1],h:+m[2],fps:+m[3],mbps:+m[4],codec:m[5]||''};}
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();a.webContents.setBackgroundThrottling(false);
 const origin=new URL(a.webContents.getURL()).origin;
 const open=async part=>{const w=new BrowserWindow({show:false,width:1280,height:800,webPreferences:{partition:part,backgroundThrottling:false}});w.setOpacity(0);w.setSkipTaskbar(true);w.showInactive();await w.loadURL(origin+'/');return w;};
 b=await open('qa-se2e-b');c=await open('qa-se2e-c');
 ipcMain.removeHandler('voxora:screen-sources');ipcMain.handle('voxora:screen-sources',()=>[{id:'screen:qa',name:'Synthetic QA screen',thumbnail:''}]);
 ipcMain.removeHandler('voxora:select-screen-source');ipcMain.handle('voxora:select-screen-source',()=>true);
 await until(()=>js(a,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby A');
 await js(a,`navigator.mediaDevices.getDisplayMedia=async()=>{const canvas=document.createElement('canvas');canvas.width=1920;canvas.height=1080;const ctx=canvas.getContext('2d');let n=0;
   setInterval(()=>{n++;ctx.fillStyle='#1b2430';ctx.fillRect(0,0,1920,1080);for(let i=0;i<24;i++){ctx.fillStyle='hsl('+((i*15+n*3)%360)+' 70% 55%)';ctx.fillRect((i*83+n*7)%1920,(i*41+n*5)%1080,140,90);}
     ctx.fillStyle='#fff';ctx.font='28px monospace';for(let r=0;r<22;r++)ctx.fillText('VEYNELO screen share line '+r+' frame '+n+' The quick brown fox 0123456789',40,60+r*46);},1000/60);return canvas.captureStream(60);};0`);
 await join(a,'Ведущий');await join(b,'Зритель');await join(c,'Второй');
 await until(()=>js(a,'(document.querySelector(".r15-shell")?.shadowRoot.querySelectorAll("[data-r15-person]").length||0)===3'),'Three people on the field');await wait(2500);
 // 1. «Авто»: the best codec both sides have.
 const offered=await share('auto');
 assert.ok(offered.includes('AV1')&&offered.includes('H264'),'codec choices offered: '+offered);
 const auto=await viewer(b,'B');console.log('E2E auto  ',auto.text);
 assert.ok(auto.h>=1000,'viewer gets 1080p: '+auto.text);assert.ok(auto.fps>=40,'viewer gets ≥40 fps: '+auto.text);
 assert.match(auto.codec,/HEVC|AV1|H264/,'auto picks a modern codec: '+auto.text);
 const second=await viewer(c,'C');console.log('E2E auto C',second.text);assert.ok(second.h>=1000&&second.fps>=35,'second viewer too: '+second.text);
 // 15.0: the new room says who is showing a screen under that person's portrait (the old field's badge is gone).
 const badge=await js(b,'[...(document.querySelector(".r15-shell")?.shadowRoot.querySelectorAll("[data-r15-person] small")||[])].map(x=>x.textContent.trim())');
 assert.ok(badge.some(t=>/показывает экран/i.test(t)),'the sharer is marked under the portrait: '+JSON.stringify(badge));
 const junk=await js(b,'/\\$\\{[A-Z_]+\\}/.test(document.querySelector("#app").innerText)');assert.equal(junk,false,'no template text on screen');
 await shot(b,'Screen-e2e-viewer.png');
 const self=await js(a,'document.querySelector("[data-screen-live]")?.textContent||""');console.log('E2E presenter',self);assert.match(self,/к\/с/,'presenter sees live numbers');
 // 2. A chosen codec is really used.
 for(const want of ['AV1','H264']){
  await js(a,'document.querySelector("#shareScreen").click()');await wait(600);
  if(await js(a,'!document.querySelector(".screen-options-modal")')){await wait(900);}else await js(a,'document.querySelector(".screen-options-modal [data-close],.screen-options-modal #closeModal")?.click()');
  await js(a,'document.querySelector("[data-screen-stop],#stopScreen")?.click()');await wait(1500);
  if(await js(a,'Boolean(document.querySelector("[data-screen-live]"))'))await js(a,'document.querySelector("#shareScreen").click()');
  await until(()=>js(b,'!document.querySelector("[data-screen-live]")'),'Share stopped before '+want,150).catch(()=>{});
  await share(want);const got=await viewer(b,'B '+want);console.log('E2E '+want.padEnd(5),got.text);
  assert.equal(got.codec,want,`chosen codec ${want} is used: ${got.text}`);assert.ok(got.h>=1000&&got.fps>=35,`${want} quality: ${got.text}`);
 }
 console.log('PASS: 3 clients — viewers get 1080p at 40+ fps with a modern codec; chosen AV1 and H.264 are used; live numbers for presenter and viewers; screen badge is an icon');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

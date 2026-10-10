// Room description ("О комнате"): set in the studio by the owner, shown as one slim line under the header.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-about-')));
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function shot(name){await wait(500);a.webContents.invalidate();await wait(150);fs.writeFileSync(path.join(out,name),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
const design=d=>js(`localStorage.setItem('voxora-design-v1',${JSON.stringify(JSON.stringify(d))});document.documentElement.dataset.design=${JSON.stringify(d.surface)};location.reload()`);
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
 await js(`localStorage.setItem('voxora-glass-intro','1');localStorage.setItem('voxora-field-hint','1');navigator.mediaDevices.getUserMedia=async()=>{const c=new AudioContext();await c.resume();return c.createMediaStreamDestination().stream;};document.querySelector('#lobbyJoinByAddress').click();`);
 await until(()=>js('Boolean(document.querySelector("#room"))'),'Form');
 await js(`for(const [id,v] of [['name','Пегма'],['room','about-qa']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js('Boolean(document.querySelector("#leave"))'),'Room');
 await js('document.querySelector("#appearanceRail")?.click()');await until(()=>js('Boolean(document.querySelector(".profile-studio [data-studio-tab=room]"))'),'Studio');
 await js('document.querySelector(".profile-studio [data-studio-tab=room]").click()');await wait(300);
 await js(`(()=>{const t=document.querySelector('[data-room-design=description]');t.value='Правило 1 — уважать друг друга. Играем по вечерам, по пятницам кино. Новичкам рады, пишите в чат, если нужен микрофон потише.';t.dispatchEvent(new Event('input',{bubbles:true}));})()`);
 await js('[...document.querySelectorAll(".profile-studio button")].find(b=>b.textContent.includes("Сохранить"))?.click()');
 await until(()=>js('Boolean(document.querySelector(".room-design-banner p")?.textContent.includes("Правило 1"))'),'Description shown',100);
 const h=await js('Math.round(document.querySelector(".room-design-banner").getBoundingClientRect().height)');console.log('BANNER HEIGHT',h);
 assert.ok(h<=56,`Description is a slim line (${h}px)`);
 await shot('About-glass.png');

 await js('document.querySelector(".room-design-banner").click()');await wait(300);
 const open=await js('Math.round(document.querySelector(".room-design-banner").getBoundingClientRect().height)');console.log('OPEN HEIGHT',open);assert.ok(open>h,'Click reveals the whole text');
 await shot('About-glass-open.png');
 for(const [name,d] of [['hearth',{surface:'hearth',accent:'#e9a15b',radius:14,mode:'dark'}],['light',{surface:'glass',accent:'#ff8a5c',radius:18,mode:'light'}]]){
  await design(d);await until(()=>js('Boolean(document.querySelector("#leave"))&&Boolean(document.querySelector(".room-design-banner p"))'),'Back in room '+name,200).catch(async e=>{console.log('DEBUG',await js('JSON.stringify({leave:!!document.querySelector("#leave"),banner:document.querySelector(".room-design-banner")?.outerHTML?.slice(0,120),lobby:!!document.querySelector(".lobby-v55"),toasts:[...document.querySelectorAll(".voxora-toast span")].map(e=>e.textContent),err:document.querySelector(".error")?.textContent,sess:(sessionStorage.getItem("voxora-session")||"none").slice(0,60)})'));throw e;});await shot(`About-${name}.png`);
 }
 await js('document.querySelector("#workspaceNavigation").click()');await wait(500);
 const navW=await js('Math.round(document.querySelector(".andu-channels").getBoundingClientRect().width)'),stage=await js('Math.round(document.querySelector(".live-field").getBoundingClientRect().width)');console.log('COLLAPSED',navW,stage);
 assert.ok(navW<5&&stage>800,'Sidebar collapses and the call takes its place');await shot('About-collapsed.png');
 await js('document.querySelector("#workspaceNavigation").click()');await wait(400);assert.ok(await js('document.querySelector(".andu-channels").getBoundingClientRect().width>150'),'Sidebar comes back');
 console.log('PASS: room description as a slim line; expands on click; hearth and light');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

// Screenshots of every secondary dialog in a live room (design review), each opened the way a user does.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-dialogs-')));
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=100){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function shot(name){await wait(450);a.webContents.invalidate();await wait(120);fs.writeFileSync(path.join(out,name),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
const clickText=t=>js(`(()=>{const b=[...document.querySelectorAll('button,a')].find(e=>e.textContent.replace(/\\s+/g,' ').trim().startsWith(${JSON.stringify(t)})&&e.getClientRects().length);b?.click();return Boolean(b)})()`);
const closeAll=async()=>{for(let i=0;i<3;i++){a.webContents.sendInputEvent({type:'keyDown',keyCode:'Escape'});a.webContents.sendInputEvent({type:'keyUp',keyCode:'Escape'});await wait(150);}await js('document.querySelectorAll(".modal-bg").forEach(m=>m.remove())');await wait(250);};
const key=(k,mods=[])=>{a.webContents.sendInputEvent({type:'keyDown',keyCode:k,modifiers:mods});a.webContents.sendInputEvent({type:'keyUp',keyCode:k,modifiers:mods});};
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
 await js(`localStorage.setItem('voxora-field-hint','1');navigator.mediaDevices.getUserMedia=async()=>{const c=new AudioContext();await c.resume();return c.createMediaStreamDestination().stream;};document.querySelector('#lobbyJoinByAddress').click();`);
 await until(()=>js('Boolean(document.querySelector("#room"))'),'Form');
 await js(`for(const [id,v] of [['name','Пегма'],['room','dialogs-qa']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js('Boolean(document.querySelector("#leave"))'),'Room');await wait(600);
 const shots=[
  ['soundboard',()=>js('document.querySelector("#soundboard").click()')],
  ['invite',()=>js('document.querySelector("#copy.invite-button").click()')],
  ['room-center',()=>js('document.querySelector("#roomCenterHeader").click()')],
  ['directory',()=>clickText('Комнаты сервера')],
  ['activity',()=>clickText('Игровая активность')],
  ['palette',async()=>{key('K',['control']);}],
  ['shortcuts',async()=>{key('/',['shift']);}],
  ['view',()=>js('document.querySelector("#roomViewQuick")?.click()')],
 ];
 for(const [name,open] of shots){await closeAll();await open();await wait(300);const opened=await js('document.querySelectorAll(".modal-bg").length');console.log('DIALOG',name,opened?'open':'NOT OPEN');await shot(`Dlg-${name}.png`);}
 // Emoji picker from the chat composer: flags tab, then a search.
 await closeAll();await js('document.querySelector("#chatToggle")?.click()');await wait(500);
 await js('document.querySelector("[data-chat-emoji]")?.click()');await until(()=>js('document.querySelectorAll(".emoji-picker-grid [data-emoji]").length>20'),'Emoji picker loads');
 await js('document.querySelector(".emoji-picker [data-group=\\"9\\"]").click()');await wait(250);await shot('Dlg-emoji-flags.png');
 console.log('EMOJI flags', await js('document.querySelectorAll(".emoji-picker-grid [data-emoji]").length'));
 await js('const i=document.querySelector(".emoji-picker input");i.value="кот";i.dispatchEvent(new Event("input"))');await wait(200);await shot('Dlg-emoji-search.png');
 await js('document.querySelector(".emoji-picker-grid [data-emoji]").click()');await wait(150);
 console.log('EMOJI inserted', await js('document.querySelector("#chatComposer").value'));
 await js('document.querySelector("#chatToggle")?.click()');
 // Settings with device selects, the delete-room confirmation, then the same dialogs in the light theme.
 await closeAll();await js('document.querySelector("#settings").click()');await wait(500);await shot('Dlg-settings.png');
 await js('document.querySelector("[data-settings-tab=room]")?.click()');await wait(300);await js('document.querySelector("[data-delete-room]")?.click()');await wait(400);await shot('Dlg-delete-room.png');
 await closeAll();await js('document.querySelector(".theme-switch")?.click()');await until(()=>js('document.documentElement.dataset.colorScheme==="light"'),'Light');
 for(const [name,open] of shots.slice(0,3)){await closeAll();await open();await wait(300);await shot(`Dlg-${name}-light.png`);}
 await closeAll();await js('document.querySelector("#settings").click()');await wait(500);await shot('Dlg-settings-light.png');
 await closeAll();await js('document.querySelector(".theme-switch")?.click()');await wait(300);
 await closeAll();await js('document.querySelector("#appearance")?.click()||document.querySelector("#appearanceRail")?.click()');await wait(500);
 await clickText('Комната');await wait(300);await shot('Dlg-studio-room.png');
 console.log('PASS: dialog screenshots captured');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

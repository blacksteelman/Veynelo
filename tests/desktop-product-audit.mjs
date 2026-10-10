// Audit production UI with disposable server data and synthetic microphone only.
import {app,BrowserWindow} from 'electron';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-product-audit-')));process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
let window,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms)),js=s=>window.webContents.executeJavaScript(s,true),click=s=>js(`document.querySelector(${JSON.stringify(s)}).click()`);
async function until(fn,label){for(let i=0;i<100;i++){if(await fn())return;await wait(100);}throw Error(label);}
async function capture(name){await js('document.getAnimations().forEach(a=>{if(a.effect?.getTiming().iterations!==Infinity)try{a.finish()}catch{}})');window.webContents.invalidate();await window.webContents.capturePage(undefined,{stayHidden:true});await wait(300);fs.writeFileSync(path.resolve('../../outputs/Audit-'+name+'.png'),(await window.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{window=BrowserWindow.getAllWindows()[0];return window&&!window.webContents.isLoading();},'Desktop');
  await window.webContents.executeJavaScript("localStorage.setItem('voxora-field-intro','1');localStorage.setItem('voxora-room-view','grid')");await new Promise(r=>{window.webContents.once('did-finish-load',r);window.webContents.reload();}); /* written for the card list view */window.setContentSize(1280,720);window.setMinimumSize(320,320);window.webContents.setBackgroundThrottling(false);await until(()=>js('Boolean(document.querySelector("#join"))'),'Lobby');await capture('empty');
 await js(`document.querySelector('#lobbyEditProfile').focus()`);await click('#lobbyEditProfile');await capture('profile');
 await js(`window.qaPickerClicks=0;document.querySelector('#avatarFile').click=()=>qaPickerClicks++;void 0;`);await click('.avatar-drop-target');assert.equal(await js('qaPickerClicks'),1,'Avatar preview opens picker');
 await js(`document.querySelector('[data-studio-tab=profile]').focus();document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true}));`);
 assert.equal(await js('document.activeElement.dataset.studioTab'),'interface','Keyboard tabs select and focus');await capture('appearance');
 await js(`document.querySelector('#applyAppearanceButton').focus();document.dispatchEvent(new KeyboardEvent('keydown',{key:'Tab',bubbles:true,cancelable:true}));`);assert.equal(await js('Boolean(document.activeElement.closest(".profile-studio"))&&document.activeElement.id!=="applyAppearanceButton"'),true,'Tab wraps inside editor');
 for(const [width,height] of [[1280,720],[800,600],[640,480],[390,844],[320,640]]){
  window.setContentSize(width,height);await wait(100);
  for(const tab of await js('[...document.querySelectorAll("[data-studio-tab]")].map(b=>b.dataset.studioTab)')){
   await click('[data-studio-tab='+tab+']');
   assert(await js(`(()=>{const m=document.querySelector('.profile-studio'),r=m.getBoundingClientRect();return m.scrollWidth<=m.clientWidth+1&&r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1;})()`),'Editor fits '+width+' '+tab);
   assert.notEqual(await js(`getComputedStyle(document.querySelector('.studio-preview')).display`),'none','Live preview stays visible on every tab');
  }
 }
 window.setContentSize(1280,720);await click('#closeAppearance');assert.equal(await js('document.activeElement.id'),'lobbyEditProfile','Close restores focus');
 await click('#lobbyJoinByAddress');await js(`document.querySelector('#name').value='Audit';document.querySelector('#name').dispatchEvent(new Event('input'));navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('Denied by QA','NotAllowedError')};document.querySelector('#join').click();`);await until(()=>js('Boolean(document.querySelector(".error"))'),'Mic denied');await capture('microphone-denied');
 await js(`navigator.mediaDevices.getUserMedia=()=>new Promise(resolve=>window.qaResolve=resolve);document.querySelector('#join').click();`);await until(()=>js('Boolean(document.querySelector("#cancelJoin"))'),'Loading');await capture('connecting');await click('#cancelJoin');
 await js(`navigator.mediaDevices.getUserMedia=async()=>{const ctx=new AudioContext();await ctx.resume();return ctx.createMediaStreamDestination().stream;};window.NativeEventSource=EventSource;window.EventSource=class extends NativeEventSource{constructor(...args){super(...args);window.qaEvents=this;}};document.querySelector('#join').click();`);await until(()=>js('Boolean(document.querySelector("#leave"))'),'Room');await capture('solo');
 await click('#settings');for(const tab of ['audio','voice','interface','diagnostics','about']){await click('[data-settings-tab='+tab+']');await capture('settings-'+tab);}await click('#closeModal');await click('#gameActivity');await until(()=>js('Boolean(document.querySelector(".game-activity-modal"))'),'Activity dialog');await capture('activity');await click('[data-feature-close]');
 await js(`(async()=>{await fetch('/api/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({roomId:location.pathname.split('/').pop(),name:'Audit participant'})});})()`);
 if(await js('Boolean(document.querySelector("[data-peer-inspect]"))')){await click('[data-peer-inspect]');await capture('participant');await click('.inspector-close');}
 await js('qaEvents.dispatchEvent(new Event("error"))');await capture('reconnect');await click('#leave');await until(()=>js('Boolean(document.querySelector("#join"))'),'Leave');assert(await js('document.body.innerText.length>100'));console.log('PASS: audit captures of actual lobby/profile/appearance/denied/loading/room/settings/activity/reconnect');code=0;
}catch(error){console.error(error);}finally{app.emit('before-quit');app.exit(code);}}
run();

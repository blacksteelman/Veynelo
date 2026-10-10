// Owned UI only; isolated profile, synthetic microphone, no system capture.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-usability-')));
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
let window,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=source=>window.webContents.executeJavaScript(source,true);
const click=selector=>js(`document.querySelector(${JSON.stringify(selector)}).click()`);
async function until(fn,label){for(let i=0;i<100;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function capture(name){await js('document.getAnimations().forEach(a=>{if(a.effect?.getTiming().iterations!==Infinity)try{a.finish()}catch{}})');window.webContents.invalidate();await window.webContents.capturePage(undefined,{stayHidden:true});await js('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');await wait(300);fs.writeFileSync(path.resolve('../../outputs/'+name),(await window.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{window=BrowserWindow.getAllWindows()[0];return window&&!window.webContents.isLoading();},'Desktop');
  await window.webContents.executeJavaScript("localStorage.setItem('voxora-field-intro','1');localStorage.setItem('voxora-room-view','grid')");await new Promise(r=>{window.webContents.once('did-finish-load',r);window.webContents.reload();}); /* written for the card list view */
 await until(()=>js('Boolean(document.querySelector("#join"))'),'Lobby');window.setMinimumSize(320,320);window.setContentSize(1280,800);window.webContents.setBackgroundThrottling(false);
 await click('#lobbyJoinByAddress');
 await js(`navigator.mediaDevices.getUserMedia=async()=>{window.qaCaptureCount=(window.qaCaptureCount||0)+1;const ctx=new AudioContext();await ctx.resume();const stream=ctx.createMediaStreamDestination().stream;window.qaMic=stream.getAudioTracks()[0];return stream;};document.querySelector('#name').value='Usability QA';document.querySelector('#name').dispatchEvent(new Event('input'));document.querySelector('#room').value='usability';document.querySelector('#room').dispatchEvent(new Event('input'));document.querySelector('#join').click();`);
 await until(()=>js('Boolean(document.querySelector("#leave"))'),'Room');
 assert.equal(await js('document.querySelectorAll(".main-controls button").length'),5);
 assert.equal(await js('document.querySelector(".room-more-tools").open'),false);
 assert(await js('document.querySelector("#gameActivity")!==null&&!document.querySelector(".room-more-tools #gameActivity")'));
 await click('.room-more-tools summary');await click('#gameActivity');await until(()=>js('Boolean(document.querySelector(".game-activity-modal"))'),'Activity');await click('.game-activity-modal [data-feature-close]');
 const initial=await js('document.documentElement.dataset.roomView');
 await js('document.querySelector("#roomViewQuick").focus()');await click('#roomViewQuick');
 assert.equal(await js('document.documentElement.dataset.roomView'),initial,'Opening does not cycle layout');
 assert.equal(await js('document.activeElement.dataset.layoutPick'),initial,'Focus starts on selection');
 await js('document.activeElement.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true,cancelable:true}))');
 assert.equal(await js('document.activeElement.id'),'roomViewQuick');
 assert.equal(await js('document.documentElement.dataset.roomView'),initial);
 for(const [w,h] of [[1280,800],[640,480],[390,844],[320,640]]){
  window.setContentSize(w,h);await until(()=>js(`innerWidth===${w}&&innerHeight===${h}`),'Resize');
  await click('#roomViewQuick');
  assert(await js(`(()=>{const r=document.querySelector('.room-view-dialog').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1;})()`),'Chooser fits viewport');
  for(const mode of ['compact','stage','grid']){await click(`[data-layout-pick="${mode}"]`);assert.equal(await js('document.documentElement.dataset.roomView'),mode);assert.equal(await js('localStorage.getItem("voxora-room-view")'),mode);assert.equal(await js(`document.querySelector('[data-layout-pick="${mode}"]').getAttribute('aria-pressed')`),'true');}
  if(w===1280)await capture('VEYNELO-7.1-layout-picker.png');
  await click('[data-view-done]');
  if(w===320){if(await js('document.querySelector(".room-shell").classList.contains("chat-panel-open")'))await click('#chatToggle');await capture('VEYNELO-7.1-mobile.png');}
 }
 assert.equal(await js('qaCaptureCount'),1,'View selection never reacquires microphone');assert.equal(await js('qaMic.readyState'),'live');
 window.setContentSize(1280,800);await click('#settings');
 assert.equal(await js('document.querySelector("[data-settings-tab=audio]").getAttribute("aria-pressed")'),'true');
 await click('#ptt');assert.equal(await js('document.querySelector("#ptt").getAttribute("aria-pressed")'),'true');assert.equal(await js('document.querySelector("#mute small").textContent'),'Зажми');
 await click('#closeModal');await click('#settings');assert.equal(await js('document.querySelector("#ptt").getAttribute("aria-pressed")'),'true');
 await click('#ptt');assert.equal(await js('document.querySelector("#ptt").getAttribute("aria-pressed")'),'false');await capture('VEYNELO-7.1-audio.png');await click('#closeModal');
 assert.equal(await js('qaCaptureCount'),1,'PTT mode never reacquires microphone');
 await click('.theme-switch');await click('#roomViewQuick');await capture('VEYNELO-7.1-layout-light.png');
 await click('#leave');await until(()=>js('Boolean(document.querySelector("#join"))'),'Left');
 assert.equal(await js('Boolean(document.querySelector(".room-view-dialog"))'),false,'Leaving closes chooser');assert.equal(await js('qaMic.readyState'),'ended');
 assert.equal(await js('document.documentElement.dataset.runtime||""'),'');
 console.log('PASS: five primary actions; additional tools; explicit view selection/persistence/Escape/focus; four sizes; same microphone; PTT toggle/reopen; light theme; leave cleanup');code=0;
}catch(error){console.error(error);}finally{app.emit('before-quit');app.exit(code);}}
run();

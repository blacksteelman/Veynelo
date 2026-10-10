// Production Electron UI, synthetic canvas only, isolated profile. No user capture.
import {app,BrowserWindow,ipcMain} from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-screen-qa-')));
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(test,label){for(let i=0;i<80;i++){if(await test())return;await wait(100);}throw Error('Timeout: '+label);}
let window,code=1;
const js=source=>window.webContents.executeJavaScript(source,true);
async function saveProfile(){
  await js('document.querySelector("#sidebarProfile").click()');
  await until(()=>js('Boolean(document.querySelector("#applyAppearanceButton"))'),'Profile editor');
  await js('document.querySelector("#applyAppearanceButton").click()');
  await until(()=>js('!document.querySelector("#applyAppearanceButton")'),'Profile saved');
}
async function run(){try{
  await import('../desktop/main.mjs');
  await until(()=>{window=BrowserWindow.getAllWindows()[0];return window&&!window.webContents.isLoading();},'Desktop');
  await window.webContents.executeJavaScript("localStorage.setItem('voxora-field-intro','1');localStorage.setItem('voxora-room-view','grid')");await new Promise(r=>{window.webContents.once('did-finish-load',r);window.webContents.reload();}); /* written for the card list view */
  await until(()=>js('Boolean(document.querySelector("#join"))'),'Lobby');
  window.webContents.setBackgroundThrottling(false);window.setMinimumSize(320,320);window.setContentSize(1280,800);
  ipcMain.removeHandler('voxora:screen-sources');ipcMain.handle('voxora:screen-sources',()=>[{id:'screen:qa',name:'Synthetic QA canvas',thumbnail:''}]);
  ipcMain.removeHandler('voxora:select-screen-source');ipcMain.handle('voxora:select-screen-source',()=>true);
  await js(`navigator.mediaDevices.getUserMedia=async()=>{const ctx=new AudioContext();await ctx.resume();return ctx.createMediaStreamDestination().stream;};
    navigator.mediaDevices.getDisplayMedia=async()=>{const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=720;const ctx=canvas.getContext('2d');setInterval(()=>{ctx.fillStyle='#36516f';ctx.fillRect(0,0,1280,720);ctx.fillStyle='#fff';ctx.font='30px sans-serif';ctx.fillText('VEYNELO screen QA '+Date.now(),80,180);},100);return canvas.captureStream(20);};
    document.getElementById('name').value='Screen QA';document.getElementById('name').dispatchEvent(new Event('input',{bubbles:true}));document.getElementById('room').value='screen-test';document.getElementById('room').dispatchEvent(new Event('input',{bubbles:true}));document.getElementById('join').click();`);
  await until(()=>js('Boolean(document.querySelector("#shareScreen"))'),'Room');
  await js('document.querySelector("#shareScreen").click()');
  await until(()=>js('Boolean(document.querySelector(".screen-options-modal"))'),'Screen settings');
  await js('document.querySelector(".screen-options-modal [data-screen-start]").click()');
  await until(()=>js('Boolean(document.querySelector("[data-screen-source]"))'),'Source picker');
  await js('document.querySelector("[data-screen-source]").click()');
  await until(()=>js('document.querySelector("#screenStage video")?.readyState>=2'),'Preview frames');
  await js('window.qaPlayer=document.querySelector("#screenStage video");document.querySelector("[data-screen-mini]").click()');
  assert(await js('document.querySelector("#screenStage").classList.contains("screen-mini")'));
  // User view change exercises full renderRoom(), not only a metadata update.
  await saveProfile();
  assert(await js('document.querySelector("#screenStage video")===window.qaPlayer'),'Video element retained through room rerender');
  assert(await js('document.querySelector("#screenStage").classList.contains("screen-mini")'));
  await js('document.querySelector("[data-screen-mini]").click();document.querySelector("[data-screen-watch]").click()');
  assert(await js('window.qaPlayer.paused&&window.qaPlayer.srcObject===null&&document.querySelector("#shareScreen").classList.contains("active")'),'Hiding own preview does not stop broadcast');
  await js('document.querySelector("#screenStage [data-screen-start]").click()');
  await until(()=>js('window.qaPlayer.readyState>=2'),'Preview restored');

  await js("document.querySelector('#screenStage').requestFullscreen=async()=>{throw new DOMException('Test native refusal','NotAllowedError')};void 0");
  await js('document.querySelector("[data-screen-fullscreen]").click()');
  await until(()=>js('document.querySelector("#screenStage")?.dataset.presentation==="desktop"'),'Desktop fullscreen fallback');
  assert(window.isFullScreen(),'Native window enters fullscreen');assert.equal(window.isVisible(),false,'Test must stay hidden');
  const bounds=await js(`(()=>{const stage=document.querySelector('#screenStage'),video=stage.querySelector('video'),r=video.getBoundingClientRect(),s=getComputedStyle(stage);return {x:r.x,y:r.y,w:r.width,h:r.height,vw:innerWidth,vh:innerHeight,border:s.borderTopWidth,radius:s.borderRadius,header:getComputedStyle(stage.querySelector('.screen-heading')).position,footer:getComputedStyle(stage.querySelector('.screen-view-controls')).position};})()`);
  assert.equal(bounds.x,0);assert.equal(bounds.y,0);assert.equal(bounds.w,bounds.vw);assert.equal(bounds.h,bounds.vh);assert.equal(bounds.border,'0px');assert.equal(bounds.radius,'0px');assert.equal(bounds.header,'absolute');assert.equal(bounds.footer,'absolute');
  await js('document.querySelector("[data-screen-fit]").click();document.activeElement.blur()');
  assert.equal(await js('getComputedStyle(window.qaPlayer).objectFit'),'cover');
  assert((await js('document.querySelector("[data-screen-fit]").textContent')).includes('Вписать'));
  await until(()=>js('document.querySelector("#screenStage").classList.contains("screen-idle")'),'Controls auto-hide');
  assert.equal(await js('getComputedStyle(document.querySelector(".screen-view-controls")).pointerEvents'),'none');
  await js('document.getAnimations().forEach(a=>{if(a.effect?.getTiming().iterations!==Infinity)try{a.finish()}catch{}})');
  assert.equal(await js('getComputedStyle(document.querySelector(".screen-view-controls")).opacity'),'0');
  assert.equal(await js('getComputedStyle(document.querySelector(".screen-heading")).opacity'),'0');
  window.webContents.invalidate();await window.webContents.capturePage(undefined,{stayHidden:true});await wait(200);
  fs.writeFileSync(path.resolve('../../outputs/Voxora-7.3-fullscreen.png'),(await window.webContents.capturePage(undefined,{stayHidden:true})).toPNG());
  await js('document.querySelector("#screenStage").dispatchEvent(new PointerEvent("pointermove"))');
  assert.equal(await js('document.querySelector("#screenStage").classList.contains("screen-idle")'),false);
  await js('document.querySelector("[data-screen-fit]").click()');
  assert.equal(await js('getComputedStyle(window.qaPlayer).objectFit'),'contain');
  await js('document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');
  await until(()=>!window.isFullScreen(),'Desktop exits fullscreen');assert.equal(await js('Boolean(document.querySelector(".screen-expanded"))'),false);
  assert(await js('document.querySelector(".room-content #screenStage video")===window.qaPlayer'),'Same player restored to room');
  ipcMain.removeHandler('voxora:screen-fullscreen');ipcMain.handle('voxora:screen-fullscreen',()=>false);
  await js('document.querySelector("[data-screen-fullscreen]").click()');
  await until(()=>js('document.querySelector("#screenStage")?.dataset.presentation==="window"'),'Browser window fallback');
  await saveProfile();
  assert(await js('document.querySelector("#screenStage video")===window.qaPlayer'),'Deferred render keeps player');
  await js('document.querySelector("#shareScreen").click()');
  await until(()=>js('document.querySelector("#screenStage")?.hidden&&!document.querySelector(".screen-expanded")'),'Stop while presenting restores room');
  assert(await js('window.qaPlayer.srcObject===null'),'Stop releases player');
  await js('document.querySelector("#leave").click()');await until(()=>js('Boolean(document.querySelector("#join"))'),'Left');
  const race=await js(`(async()=>{const {createScreenPresentation}=await import('/screen-presentation.js');const home=document.createElement('div'),el=document.createElement('section');home.append(el);document.body.append(home);let resolve;el.requestFullscreen=()=>new Promise(r=>resolve=r);const c=createScreenPresentation({desktop:{}});const pending=c.enter(el);await c.exit();resolve();await pending;const okay=!c.active()&&el.parentElement===home&&!el.classList.contains('screen-expanded');home.remove();return okay;})()`);assert(race,'Late native request cannot resurrect presentation');
  console.log('PASS: real Desktop fullscreen state without showing window; video bounds equal viewport; border/radius zero; overlay controls auto-hide/reveal; fit/crop; Escape; browser fallback; retained player; stop while expanded; pending-entry cancellation');code=0;
}catch(error){console.error(error);}finally{app.emit('before-quit');app.exit(code);}}
run();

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
  window.webContents.on('console-message',(_event,details)=>{if(details.level==='error')console.error('Renderer:',details.message);});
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
  window.showInactive();
  await js('document.querySelector("[data-screen-fullscreen]").click()');
  await until(()=>js('document.fullscreenElement?.id==="screenStage"'),'Real fullscreen enters');
  await saveProfile();
  assert(await js('document.fullscreenElement?.id==="screenStage"'),'Rerender deferred in fullscreen');
  await js('document.querySelector("[data-screen-fullscreen]").click()');
  await until(()=>js('!document.fullscreenElement'),'Fullscreen exits');
  await js('document.querySelector("[data-screen-pip]").click()');
  await until(()=>js('document.pictureInPictureElement===window.qaPlayer'),'Native PiP enters');
  await saveProfile();
  assert(await js('document.pictureInPictureElement===window.qaPlayer'),'PiP survives room rerender');
  await js('document.querySelector("[data-screen-pip]").click()');
  await until(()=>js('!document.pictureInPictureElement'),'PiP exits');
  await js('document.querySelector("#shareScreen").click()');
  await until(()=>js('document.querySelector("#screenStage").hidden'),'Stop clears stage');
  assert(await js('window.qaPlayer.srcObject===null'),'Stop releases media element');
  console.log('PASS: production Desktop → synthetic screen → preview opt-out/restore, mini + rerender, real fullscreen + deferred render, native PiP + rerender + return, stop cleanup');code=0;
}catch(error){console.error(error);if(window&&!window.isDestroyed())console.error(await js('document.body.innerText'));}
finally{app.emit('before-quit');app.exit(code);}}
run();

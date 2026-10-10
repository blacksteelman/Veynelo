// Application-owned regression driver, production Electron main/preload and server.
// All test state lives in a newly created profile; microphone is synthetic.
import {app,BrowserWindow,ipcMain} from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'voxora-rooms-qa-'));
app.setPath('userData',profile);process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
let window,code=1;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,label){for(let i=0;i<100;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
const js=source=>window.webContents.executeJavaScript(source,true);
async function run(){try{
  await import('../desktop/main.mjs');
  await until(()=>{window=BrowserWindow.getAllWindows()[0];return window&&!window.webContents.isLoading();},'Desktop');
  await window.webContents.executeJavaScript("localStorage.setItem('voxora-field-intro','1');localStorage.setItem('voxora-room-view','grid')");await new Promise(r=>{window.webContents.once('did-finish-load',r);window.webContents.reload();}); /* written for the card list view */
  await until(()=>js('Boolean(document.querySelector("#join"))'),'Join form');
  await js('document.querySelector("#lobbyJoinByAddress").click()');
  window.webContents.on('console-message',(_event,details)=>{if(details.level==='error')console.error('Renderer:',details.message);});
  await js(`navigator.mediaDevices.getUserMedia=async()=>{const ctx=new AudioContext();await ctx.resume();const out=ctx.createMediaStreamDestination();window.qaRoomMic=out.stream;return out.stream;};document.getElementById('name').value='Rooms QA';document.getElementById('name').dispatchEvent(new Event('input',{bubbles:true}));document.getElementById('room').value='delete-desktop-qa';document.getElementById('room').dispatchEvent(new Event('input',{bubbles:true}));document.getElementById('join').click();`);
  await until(()=>js('Boolean(document.querySelector(".person-card"))'),'Joined room');
  // The directory exposes deletion to the host and has a keyboard-accessible confirmation.
  await js('document.getElementById("roomDirectory").click()');
  await until(()=>js('Boolean(document.querySelector("[data-delete-current-room]"))'),'Owner management');
  await js('document.querySelector("[data-delete-current-room]").click()');
  assert.equal(await js('document.querySelector("[data-delete-submit]").disabled'),true);
  await js('document.querySelector("[data-delete-confirm]").value="wrong";document.querySelector("[data-delete-confirm]").dispatchEvent(new Event("input",{bubbles:true}))');
  assert.equal(await js('document.querySelector("[data-delete-submit]").disabled'),true);
  await js('document.querySelector("[data-delete-cancel]").click()');
  assert.equal(await js('Boolean(document.querySelector(".person-card"))'),true,'Cancel preserves session');
  ipcMain.removeHandler('voxora:screen-sources');ipcMain.handle('voxora:screen-sources',()=>[{id:'screen:qa',name:'Owned deletion test canvas',thumbnail:''}]);
  ipcMain.removeHandler('voxora:select-screen-source');ipcMain.handle('voxora:select-screen-source',()=>true);
  await js(`navigator.mediaDevices.getDisplayMedia=async()=>{const canvas=document.createElement('canvas');canvas.width=640;canvas.height=480;const ctx=canvas.getContext('2d');setInterval(()=>{ctx.fillStyle='#345';ctx.fillRect(0,0,640,480);},100);window.qaRoomScreen=canvas.captureStream(20);return window.qaRoomScreen;};document.getElementById('shareScreen').click();`);
  await until(()=>js('Boolean(document.querySelector(".screen-options-modal"))'),'Screen settings');
  await js('document.querySelector(".screen-options-modal [data-screen-start]").click()');
  await until(()=>js('Boolean(document.querySelector("[data-screen-source]"))'),'Source picker');
  await js('document.querySelector("[data-screen-source]").click()');
  await until(()=>js('document.querySelector("#screenStage video")?.readyState>=2'),'Screen running before deletion');
  // Settings route must close its parent dialog; no stacked stale dialog remains.
  await js('document.getElementById("settings").click()');
  await until(()=>js('Boolean(document.querySelector("[data-delete-room]"))'),'Settings delete action');
  await js('document.querySelector("[data-delete-room]").click()');
  assert.equal(await js('Boolean(document.querySelector(".settings-modal-v55"))'),false);
  assert.equal(await js('document.activeElement===document.querySelector("[data-delete-confirm]")'),true);
  await js('document.querySelector("[data-delete-confirm]").value="delete-desktop-qa";document.querySelector("[data-delete-confirm]").dispatchEvent(new Event("input",{bubbles:true}))');
  assert.equal(await js('document.querySelector("[data-delete-submit]").disabled'),false);
  await js('document.querySelector("[data-delete-submit]").click()');
  await until(()=>js('Boolean(document.querySelector("#join"))'),'Returned to lobby');
  assert.equal(await js('window.qaRoomMic.getAudioTracks()[0].readyState'),'ended');
  assert.equal(await js('window.qaRoomScreen.getVideoTracks()[0].readyState'),'ended');
  assert.equal(await js('document.querySelectorAll(".modal-bg").length'),0);
  assert.equal(await js('document.querySelectorAll("[data-recent-room=delete-desktop-qa]").length'),0);
  assert.match(await js('document.body.textContent'),/Комната удалена хозяином/);
  const base=new URL(window.webContents.getURL()).origin;
  const rooms=(await (await fetch(base+'/api/rooms')).json()).rooms;
  assert(!rooms.some(room=>room.id==='delete-desktop-qa'));
  console.log('PASS: Desktop directory/settings delete, typed confirmation, cancellation, parent modal cleanup, API/SSE → lobby, microphone and live screen stopped, recent room removed, catalogue updated');code=0;
}catch(error){console.error(error);}finally{app.emit('before-quit');app.exit(code);}}
run();

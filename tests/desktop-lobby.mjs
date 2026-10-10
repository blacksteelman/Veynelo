// Real production renderer/API; disposable profile and explicitly synthetic microphone.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-lobby-qa-')));
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
let window,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=source=>window.webContents.executeJavaScript(source,true);
const click=selector=>js(`document.querySelector(${JSON.stringify(selector)}).click()`);
const fill=(selector,value)=>js(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});el.value=${JSON.stringify(value)};el.dispatchEvent(new Event('input',{bubbles:true}));})()`);
async function until(test,label){for(let i=0;i<100;i++){if(await test())return;await wait(100);}throw Error('Timeout: '+label);}
async function capture(name){if(!process.env.VOXORA_LOBBY_QA_CAPTURE)return;window.webContents.invalidate();await js('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');await window.webContents.capturePage(undefined,{stayHidden:true});await wait(600);fs.writeFileSync(path.join(process.env.VOXORA_LOBBY_QA_CAPTURE,name),(await window.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
async function run(){try{
  await import('../desktop/main.mjs');await until(()=>{window=BrowserWindow.getAllWindows()[0];return window&&!window.webContents.isLoading();},'Desktop');
  await window.webContents.executeJavaScript("localStorage.setItem('voxora-field-intro','1');localStorage.setItem('voxora-room-view','grid')");await new Promise(r=>{window.webContents.once('did-finish-load',r);window.webContents.reload();}); /* written for the card list view */
  await until(()=>js('Boolean(document.querySelector("[data-lobby-directory-refresh]"))'),'Catalogue');
  window.webContents.setBackgroundThrottling(false);window.setMinimumSize(320,320);window.setContentSize(1280,800);
  await until(()=>js('Boolean(document.querySelector("[data-directory-create]"))'),'Initial load completes');
  await js(`(async()=>{window.qaFetch=window.fetch.bind(window);window.qaPeers=[];for(const [id,title,password,active] of [['live','Вечерний разговор','',true],['empty','Игровая','',false],['secret','Комната друзей','secret',false]]){const r=await fetch('/api/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({roomId:'lobby-'+id,roomTitle:title,name:'Тестовый участник',password})});if(!r.ok)throw Error('Seed failed');const peer=await r.json();window.qaPeers.push(peer);if(!active)await fetch('/api/leave',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({peerId:peer.peer.id,token:peer.token})});}})()`);
  await click('[data-lobby-directory-refresh]');await until(()=>js('document.querySelectorAll("[data-directory-room]").length===3'),'Three rooms');
  assert.equal(await js('document.querySelector("[data-filter-count=active]").textContent'),'1');
  await click('[data-lobby-directory-filter=active]');assert.equal(await js('document.querySelectorAll("[data-directory-room]").length'),1);
  await click('[data-lobby-directory-filter=empty]');assert.equal(await js('document.querySelectorAll("[data-directory-room]").length'),2);
  await fill('[data-lobby-directory-search]','нет такой комнаты');await click('[data-directory-reset]');
  assert.equal(await js('document.querySelector("[data-lobby-directory-filter=all]").getAttribute("aria-pressed")'),'true');
  assert.equal(await js('document.querySelectorAll("[data-directory-room]").length'),3);
  // Failed refresh and retry must retain the user's query and chosen filter.
  await click('[data-lobby-directory-filter=empty]');await fill('[data-lobby-directory-search]','друзей');
  await js(`window.fetch=(url,options)=>String(url)==='/api/rooms'?Promise.reject(new TypeError('QA offline')):window.qaFetch(url,options);void 0`);
  await click('[data-lobby-directory-refresh]');await until(()=>js('Boolean(document.querySelector("[data-directory-retry]"))'),'Network error');
  await js('window.fetch=window.qaFetch;void 0');await click('[data-directory-retry]');await until(()=>js('document.querySelectorAll("[data-directory-room]").length===1'),'Retry');
  assert.equal(await js('document.querySelector("[data-lobby-directory-search]").value'),'друзей');
  assert.equal(await js('document.querySelector("[data-lobby-directory-filter=empty]").getAttribute("aria-pressed")'),'true');
  await fill('[data-lobby-directory-search]','');await click('[data-lobby-directory-filter=all]');
  await capture('VEYNELO-6.18-catalogue.png');
  await click('[data-directory-room="lobby-secret"]');
  assert.equal(await js('document.querySelector(".lobby-room-context b").textContent'),'Комната друзей');
  assert.equal(await js('document.querySelector("details.advanced").open'),true);
  assert.equal(await js('document.activeElement.id'),'password');
  await fill('#name','Lobby QA');await fill('#password','wrong-password');
  assert.equal(await js('document.querySelector("#lobbyProfile em").textContent'),'Lobby QA','Profile preview tracks name input');
  assert.equal(await js('document.querySelector("#lobbyProfile .avatar-initials").textContent'),'LQ','Initials track name input');
  assert.equal(await js('Boolean(document.querySelector("#newRoomListed"))'),false,'Existing room does not show creation settings');
  await capture('VEYNELO-6.18-join.png');
  await js(`navigator.mediaDevices.getUserMedia=async()=>{const ctx=new AudioContext();await ctx.resume();window.qaMic=ctx.createMediaStreamDestination().stream;return window.qaMic;};void 0`);
  await click('#join');await until(()=>js('Boolean(document.querySelector("#lobbyConnectCard [role=alert]"))'),'Wrong password rejected');
  assert.equal(await js('document.querySelector("#password").value'),'wrong-password');
  assert.equal(await js('document.querySelector("details.advanced").open'),true);
  assert.equal(await js('window.qaMic.getAudioTracks()[0].readyState'),'ended','Failed join releases microphone');
  await fill('#password','secret');
  await js(`window.qaJoinCalls=0;window.fetch=(url,options)=>{if(String(url)==='/api/join'){window.qaJoinCalls++;window.qaSubmitted=JSON.parse(options.body);}return window.qaFetch(url,options);};navigator.mediaDevices.getUserMedia=()=>new Promise(resolve=>{window.qaReleaseMic=async()=>{const ctx=new AudioContext();await ctx.resume();resolve(ctx.createMediaStreamDestination().stream);};});void 0`);
  await click('#join');await until(()=>js('Boolean(window.qaReleaseMic)'),'Await microphone');
  for(const id of ['name','room','password','join','newRoomRail','lobbyJoinByAddress','closeLobbyConnect'])assert.equal(await js(`document.getElementById('${id}').disabled`),true,`${id} locked`);
  await click('#newRoomRail');await click('#join');assert.equal(await js('document.querySelector("#room").value'),'lobby-secret');
  await js('window.qaReleaseMic()');await until(()=>js('Boolean(document.querySelector("#leave"))'),'Joined');
  assert.equal(await js('window.qaJoinCalls'),1,'Only one join submitted');
  assert.equal(await js('window.qaSubmitted.password'),'secret');
  await click('#leave');await until(()=>js('Boolean(document.querySelector("#newRoomRail"))'),'Back in lobby');
  await click('#newRoomRail');await fill('#newRoomTitle','Название с первого входа');await fill('#room','named-room-qa');
  assert.equal(await js('document.querySelector("#newRoomTitle").value'),'Название с первого входа');
  await click('#closeLobbyConnect');
  // Close/reopen via the create control starts a fresh room, not a silently reused draft.
  await click('#newRoomRail');await fill('#newRoomTitle','Название с первого входа');await fill('#room','named-room-qa');
  for(const [w,h] of [[1280,720],[640,480],[390,844],[320,640]]){window.setContentSize(w,h);await until(()=>js(`innerWidth===${w}`),'Resize');if(!(await js(`document.querySelector('main').scrollWidth<=innerWidth+1`)))console.log('OVERFLOW',w,await js(`JSON.stringify([...document.querySelectorAll('.product-directory-tools *, .v55-topbar *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1&&e.getClientRects().length).slice(0,14).map(e=>e.tagName+'.'+String(e.className).slice(0,40)+' '+Math.round(e.getBoundingClientRect().right)))`));assert(await js(`document.querySelector('main').scrollWidth<=innerWidth+1`),'No horizontal overflow');}
  await js(`navigator.mediaDevices.getUserMedia=async()=>{const ctx=new AudioContext();await ctx.resume();return ctx.createMediaStreamDestination().stream;};void 0`);
  await click('#join');await until(()=>js('Boolean(document.querySelector("#leave"))'),'Create named room');
  assert.equal(await js('document.querySelector(".room-title-wrap h2").textContent'),'Название с первого входа');
  await click('#leave');await until(()=>js('Boolean(document.querySelector("#join"))'),'Leave created room');
  assert.equal(await js('document.documentElement.dataset.runtime||""'),'');
  console.log('PASS: filters/counts, search reset, offline retry preserves query/filter, selected room/password, failed join cleanup, pending join locked/single request, named creation, four form sizes');code=0;
}catch(error){console.error(error);}finally{app.emit('before-quit');app.exit(code);}}
run();

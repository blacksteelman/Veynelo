// Cancellation races against real API responses, with synthetic media only.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-join-cancel-')));
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
let window,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=source=>window.webContents.executeJavaScript(source,true);
const click=selector=>js(`document.querySelector(${JSON.stringify(selector)}).click()`);
const fill=(selector,value)=>js(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});el.value=${JSON.stringify(value)};el.dispatchEvent(new Event('input',{bubbles:true}));})()`);
async function until(test,label){for(let i=0;i<100;i++){if(await test())return;await wait(100);}throw Error('Timeout: '+label);}
async function leave(){await click('#leave');await until(()=>js('Boolean(document.querySelector("#join"))'),'Lobby');}
async function run(){try{
  await import('../desktop/main.mjs');await until(()=>{window=BrowserWindow.getAllWindows()[0];return window&&!window.webContents.isLoading();},'Desktop');
  await window.webContents.executeJavaScript("localStorage.setItem('voxora-field-intro','1');localStorage.setItem('voxora-room-view','grid')");await new Promise(r=>{window.webContents.once('did-finish-load',r);window.webContents.reload();}); /* written for the card list view */await until(()=>js('Boolean(document.querySelector("#join"))'),'Lobby');window.webContents.setBackgroundThrottling(false);window.setContentSize(1280,800);
  await click('#lobbyJoinByAddress');await fill('#name','Cancel QA');await fill('#room','cancel-mic-qa');
  await js(`window.qaPending=[];window.qaStreams=[];window.qaFetch=window.fetch.bind(window);window.qaJoinCalls=0;window.fetch=(url,options)=>{if(String(url)==='/api/join')window.qaJoinCalls++;return window.qaFetch(url,options);};window.qaStream=async()=>{const ctx=new AudioContext();await ctx.resume();const stream=ctx.createMediaStreamDestination().stream;window.qaStreams.push(stream);return stream;};navigator.mediaDevices.getUserMedia=()=>new Promise((resolve,reject)=>window.qaPending.push({resolve,reject}));void 0`);
  await click('#join');await until(()=>js('window.qaPending.length===1'),'First mic pending');
  assert.equal(await js('document.querySelector("#cancelJoin").disabled'),false);
  window.setMinimumSize(320,320);
  for(const [w,h] of [[1280,720],[640,480],[390,844],[320,640]]){
    window.setContentSize(w,h);await until(()=>js(`innerWidth===${w}&&innerHeight===${h}`),'Progress resize');
    assert(await js(`(()=>{const el=document.querySelector('#cancelJoin');el.scrollIntoView({block:'nearest'});const r=el.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1;})()`),'Cancel remains reachable (1px subpixel tolerance) at '+w+'x'+h+': '+await js(`(()=>{const el=document.querySelector('#cancelJoin');const r=el?.getBoundingClientRect();let p=el,chain=[];while(p&&chain.length<7){const s=getComputedStyle(p);chain.push((p.id||String(p.className).split(' ')[0])+':'+s.overflowY+':'+Math.round(p.getBoundingClientRect().height));p=p.parentElement;}return JSON.stringify({r:r&&[r.left,r.top,r.right,r.bottom].map(Math.round),chain})})()`));
  }
  window.setContentSize(1280,800);await until(()=>js('innerWidth===1280&&innerHeight===800'),'Restore capture size');
  if(process.env.VOXORA_CANCEL_CAPTURE){await window.webContents.capturePage(undefined,{stayHidden:true});await wait(400);fs.writeFileSync(process.env.VOXORA_CANCEL_CAPTURE,(await window.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
  assert.equal(await js('document.activeElement.id'),'cancelJoin');
  await js("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))");assert.equal(await js('document.querySelector("#join").disabled'),false);
  assert.equal(await js('window.qaJoinCalls'),0,'No request before microphone');
  assert.equal(await js('document.querySelector("#name").value'),'Cancel QA');
  await fill('#room','new-mic-qa');await click('#join');await until(()=>js('window.qaPending.length===2'),'Second mic pending');
  await js('(async()=>window.qaPending[1].resolve(await window.qaStream()))()');await until(()=>js('Boolean(document.querySelector("#leave"))'),'New attempt succeeds first');
  await js('(async()=>window.qaPending[0].resolve(await window.qaStream()))()');await until(()=>js('window.qaStreams[1].getAudioTracks()[0].readyState==="ended"'),'Late microphone stopped');
  assert.equal(await js('window.qaStreams[0].getAudioTracks()[0].readyState'),'live','New microphone unaffected');
  assert.equal(await js('window.qaJoinCalls'),1);assert.equal(await js('document.querySelector(".room-title-wrap h2").textContent'),'new-mic-qa');
  await leave();
  // Hold an already-issued server response, cancel, then join elsewhere.
  await fill('#room','cancel-server-qa');
  await js(`navigator.mediaDevices.getUserMedia=window.qaStream;window.qaHold=true;window.fetch=async(url,options)=>{const response=await window.qaFetch(url,options);if(String(url)==='/api/join'&&window.qaHold){window.qaHold=false;window.qaIssued=await response.clone().json();await new Promise(resolve=>window.qaReleaseResponse=resolve);}return response;};void 0`);
  await click('#join');await until(()=>js('Boolean(window.qaReleaseResponse)'),'Server response held');
  assert.equal(await js('document.querySelector(".join-progress [aria-current]").textContent'),'2Сервер');
  assert.equal(await js('document.activeElement.id'),'cancelJoin','Stage transition retains keyboard focus');
  await click('#cancelJoin');assert.equal(await js('window.qaStreams[2].getAudioTracks()[0].readyState'),'ended');
  await fill('#room','new-server-qa');await click('#join');await until(()=>js('Boolean(document.querySelector("#leave"))'),'Replacement connection');
  await js('window.qaReleaseResponse()');
  await until(()=>js(`fetch('/api/rooms').then(r=>r.json()).then(data=>data.rooms.find(r=>r.id==='cancel-server-qa')?.participants===0)`),'Cancelled server peer removed');
  assert.equal(await js('document.querySelector(".room-title-wrap h2").textContent'),'new-server-qa');assert.equal(await js('window.qaStreams[3].getAudioTracks()[0].readyState'),'live');
  await leave();
  // Fire the actual stage deadline deterministically, then reject its old request.
  await fill('#room','timeout-qa');
  await js(`window.qaSetTimeout=window.setTimeout;window.setTimeout=(callback,ms,...args)=>{if(ms===60000)window.qaDeadline=callback;return window.qaSetTimeout(callback,ms,...args);};navigator.mediaDevices.getUserMedia=()=>new Promise((resolve,reject)=>window.qaLateReject=reject);void 0`);
  await click('#join');await until(()=>js('Boolean(window.qaLateReject&&window.qaDeadline)'),'Mic deadline installed');
  await js('window.qaDeadline()');assert(await js('document.querySelector("#lobbyConnectCard [role=alert]").textContent.includes("микрофона")'));
  assert.equal(await js('document.querySelector("#join").disabled'),false);
  await js(`window.setTimeout=window.qaSetTimeout;navigator.mediaDevices.getUserMedia=window.qaStream;void 0`);
  await fill('#room','after-timeout-qa');await click('#join');await until(()=>js('Boolean(document.querySelector("#leave"))'),'Retry after timeout');
  await js(`window.qaLateReject(new DOMException('Late permission refusal','NotAllowedError'))`);await wait(200);
  assert.equal(await js('document.querySelector(".room-title-wrap h2").textContent'),'after-timeout-qa');assert.equal(await js('window.qaStreams.at(-1).getAudioTracks()[0].readyState'),'live');
  await leave();assert.equal(await js('document.documentElement.dataset.runtime||""'),'');
  console.log('PASS: mic cancellation, late stream stopped, retry isolation, provisional server peer cleanup, deadline recovery, late rejection isolation, media released');code=0;
}catch(error){console.error(error);}finally{app.emit('before-quit');app.exit(code);}}
run();

// Owned Desktop integration: disposable profile, synthetic capture/device boundaries.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-devices-qa-')));
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
let window,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=source=>window.webContents.executeJavaScript(source,true);
const click=selector=>js(`document.querySelector(${JSON.stringify(selector)}).click()`);
async function until(fn,label){for(let i=0;i<100;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function choose(selector,value){await js(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});el.value=${JSON.stringify(value)};el.dispatchEvent(new Event('change',{bubbles:true}));})()`);}
async function run(){try{
  await import('../desktop/main.mjs');await until(()=>{window=BrowserWindow.getAllWindows()[0];return window&&!window.webContents.isLoading();},'Desktop');
  await window.webContents.executeJavaScript("localStorage.setItem('voxora-field-intro','1');localStorage.setItem('voxora-room-view','grid')");await new Promise(r=>{window.webContents.once('did-finish-load',r);window.webContents.reload();}); /* written for the card list view */await until(()=>js('Boolean(document.querySelector("#join"))'),'Lobby');window.setMinimumSize(320,320);
  await js(`
    window.qaTracks=[];window.qaSinks=[];window.qaContexts=[];window.qaPCs=[];window.qaTestStreams=[];
    window.qaDevices=[{kind:'audioinput',deviceId:'default',label:'Системный микрофон'},{kind:'audioinput',deviceId:'usb',label:'USB Studio Mic'},{kind:'audioinput',deviceId:'bad',label:'Недоступный микрофон'},{kind:'audiooutput',deviceId:'default',label:'Системный звук'},{kind:'audiooutput',deviceId:'headphones',label:'USB Headphones'},{kind:'audiooutput',deviceId:'broken',label:'Недоступный выход'}];
    navigator.mediaDevices.enumerateDevices=async()=>{if(window.qaEnumerateFail)throw Error('device enumeration');return window.qaDevices;};
    const NativeContext=window.AudioContext;window.AudioContext=class extends NativeContext{constructor(...args){super(...args);window.qaContexts.push(this);}createMediaStreamDestination(){const node=super.createMediaStreamDestination();window.qaTestStreams.push(node.stream);return node;}};
    AudioContext.prototype.setSinkId=async function(id){window.qaSinks.push({kind:'context',id});if(id==='broken')throw new DOMException('Device missing','NotFoundError');Object.defineProperty(this,'sinkId',{value:id,configurable:true});};
    HTMLMediaElement.prototype.setSinkId=async function(id){window.qaSinks.push({kind:'media',id});Object.defineProperty(this,'sinkId',{value:id,configurable:true});};
    // No acoustic output in the test. The local WebRTC monitor itself is real.
    HTMLMediaElement.prototype.play=async function(){};
    const NativePC=RTCPeerConnection;window.RTCPeerConnection=class extends NativePC{constructor(...args){super(...args);window.qaPCs.push(this);}};
    navigator.mediaDevices.getUserMedia=async constraints=>{
      const id=constraints.audio?.deviceId?.exact||'';
      if(id==='bad')throw new DOMException('Microphone busy','NotReadableError');
      if(window.qaDelayCapture)await new Promise(resolve=>window.qaResolveCapture=resolve);
      const context=new NativeContext();await context.resume();const stream=context.createMediaStreamDestination().stream,track=stream.getAudioTracks()[0];
      Object.defineProperty(track,'label',{value:id==='usb'?'USB Studio Mic':'Системный микрофон'});
      track.applyConstraints=async()=>{if(window.qaProcessingFail)throw Error('Обработка недоступна');};
      window.qaTracks.push(track);return stream;
    };
    document.querySelector('#name').value='Audio QA';document.querySelector('#name').dispatchEvent(new Event('input'));document.querySelector('#room').value='devices-qa';document.querySelector('#room').dispatchEvent(new Event('input'));document.querySelector('#join').click();
  `);
  await until(()=>js('Boolean(document.querySelector(".person-card"))'),'Room');await click('#settings');
  assert.equal(await js('document.querySelector("#currentMicName").textContent'),'Системный микрофон');
  await js('window.qaSettings=document.querySelector(".settings-modal-v55");window.qaSelect=document.querySelector("#micSelect");void 0');
  await click('#refresh');await until(()=>js('!document.querySelector("#refresh").disabled'),'Refreshed');
  assert.equal(await js('window.qaSettings===document.querySelector(".settings-modal-v55")&&window.qaSelect===document.querySelector("#micSelect")'),true,'Refresh keeps DOM');
  await js('window.qaEnumerateFail=true');await click('#refresh');await until(()=>js('!document.querySelector("#refresh").disabled'),'Enumeration failure');
  assert.equal(await js('document.querySelector("#audioDeviceStatus").dataset.tone'),'warn');await js('window.qaEnumerateFail=false');
  await click('#mute');assert((await js('document.querySelector("#currentMicDetail").textContent')).includes('Не передаётся'));await click('#mute');
  await choose('#micSelect','usb');await until(()=>js('!document.querySelector("#micSelect").disabled'),'Mic switched');
  assert.equal(await js('window.qaTracks[0].readyState'),'ended');assert.equal(await js('document.querySelector("#currentMicName").textContent'),'USB Studio Mic');
  await choose('#micSelect','bad');await until(()=>js('!document.querySelector("#micSelect").disabled'),'Failed switch settled');
  assert.equal(await js('document.querySelector("#micSelect").value'),'usb');assert.equal(await js('window.qaTracks.at(-1).readyState'),'live');assert.equal(await js('localStorage.getItem("voxora-direct-mic")'),'usb');
  await choose('#outputSelect','headphones');await until(()=>js('!document.querySelector("#outputSelect").disabled'),'Output switched');
  assert.equal(await js('localStorage.getItem("voxora-direct-output")'),'headphones');assert(await js('window.qaSinks.some(x=>x.kind==="context"&&x.id==="headphones")'));
  await choose('#outputSelect','broken');await until(()=>js('!document.querySelector("#outputSelect").disabled'),'Output rollback');
  assert.equal(await js('document.querySelector("#outputSelect").value'),'headphones');assert.equal(await js('localStorage.getItem("voxora-direct-output")'),'headphones');
  await choose('#outputSelect','');await until(()=>js('!document.querySelector("#outputSelect").disabled'),'Default output');assert(await js('window.qaSinks.some(x=>x.kind==="context"&&x.id==="")'));
  await choose('#outputSelect','headphones');await until(()=>js('!document.querySelector("#outputSelect").disabled'),'Headphones restored');
  await js('window.qaDevices=window.qaDevices.filter(d=>d.deviceId!=="headphones");navigator.mediaDevices.dispatchEvent(new Event("devicechange"))');
  await until(()=>js('document.querySelector("#outputSelect").value===""&&!document.querySelector("#outputSelect").disabled'),'Output hotplug fallback');
  await choose('#audioQualitySelect','balanced');await until(()=>js('document.querySelector(".adaptive-audio-note small").textContent.startsWith("Фиксированный")'),'Quality explanation');
  assert.equal(await js('window.qaSettings===document.querySelector(".settings-modal-v55")'),true,'Profile keeps DOM');
  await js('window.qaOutputStart=window.qaTestStreams.length');await click('#testOutput');await until(()=>js('window.qaTestStreams.length>0'),'Output test stream');await click('#closeModal');
  await until(()=>js('window.qaTestStreams.slice(window.qaOutputStart).every(s=>s.getTracks().every(t=>t.readyState==="ended"))'),'Output test cancelled');
  await click('#settings');await js('window.qaSettings=document.querySelector(".settings-modal-v55");void 0');
  await js('window.qaProcessingFail=true;document.querySelector("#noiseToggle").checked=false;document.querySelector("#noiseToggle").dispatchEvent(new Event("change"))');
  await until(()=>js('!document.querySelector("#noiseToggle").disabled'),'Processing failure');assert.equal(await js('document.querySelector("#noiseToggle").checked'),true);
  await js('window.qaProcessingFail=false;document.querySelector("#noiseToggle").checked=false;document.querySelector("#noiseToggle").dispatchEvent(new Event("change"))');
  await until(()=>js('!document.querySelector("#noiseToggle").disabled'),'Processing saved');assert.equal(await js('localStorage.getItem("voxora-noise")'),'0');
  await js('window.qaDevices=window.qaDevices.filter(d=>d.deviceId!=="usb");navigator.mediaDevices.dispatchEvent(new Event("devicechange"))');
  await until(()=>js('document.querySelector("#micSelect").value===""&&document.querySelector("#currentMicName").textContent==="Системный микрофон"'),'Hotplug fallback');
  assert.equal(await js('window.qaSettings===document.querySelector(".settings-modal-v55")'),true);
  for(const [w,h] of [[1280,720],[640,480],[390,844],[320,640]]){window.setContentSize(w,h);await until(()=>js(`innerWidth===${w}&&innerHeight===${h}`),'Resize');assert.equal(await js('(()=>{const el=document.querySelector(".audio-device-grid");return el.scrollWidth<=el.clientWidth+1;})()'),true,'Device grid fits');}
  await click('[data-mic-listen]');assert.equal(await js('Boolean(document.querySelector(".settings-modal-v55"))'),false,'No stacked parent dialog');await click('#micListenStart');
  await until(()=>js('document.querySelector("#micListenStart").textContent==="Остановить прослушивание"'),'Local Opus monitor');
  assert.equal(await js('window.qaTracks.at(-1).readyState'),'live');
  await click('.mic-listen-modal [data-feature-close]');
  assert.equal(await js('window.qaTracks.at(-1).readyState'),'ended');assert.equal(await js('window.qaPCs.every(pc=>pc.connectionState==="closed")'),true,'Monitor peer connections closed');
  assert.equal(await js('window.qaTracks.filter(t=>t.readyState==="live").length'),1,'Room microphone remains alive');
  await click('#settings');await js('window.qaDelayCapture=true');await choose('#micSelect','');
  await until(()=>js('typeof window.qaResolveCapture==="function"'),'Pending capture');
  await click('#closeModal');await click('#leave');await js('window.qaResolveCapture()');await wait(200);
  assert.equal(await js('window.qaTracks.filter(t=>t.readyState==="live").length'),0,'No late microphone after leave');
  assert.equal(await js('document.documentElement.dataset.runtime||""'),'','No runtime errors');
  console.log('PASS: live settings refresh, mic success/failure/old-track release, output fan-out/rollback/default, processing rollback, hotplug, four sizes, local Opus monitor cleanup, delayed capture after leave');code=0;
}catch(error){console.error(error);}finally{app.emit('before-quit');app.exit(code);}}
run();

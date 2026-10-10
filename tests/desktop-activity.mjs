// Real production Desktop main/preload, native scanner and server; isolated QA profile.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'voxora-activity-qa-'));
app.setPath('userData',profile);
fs.writeFileSync(path.join(profile,'desktop-preferences.json'),JSON.stringify({automaticActivity:true,closeToTray:false,gameRules:{'voxora-game-fixture':'VEYNELO QA Game'}}));
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(test,label){for(let i=0;i<100;i++){if(await test())return;await wait(150);}throw Error('Timeout: '+label);}
let fixture,window,code=1;
async function run(){try{
  fixture=spawn(path.resolve('tests/Voxora-Game-Fixture.exe'),[],{windowsHide:true,stdio:['pipe','pipe','pipe']});
  await once(fixture.stdout,'data');
  const nativeProbe=promisify(execFile)(path.resolve('desktop/native/Voxora.ProcessAudio.exe'),['games-v3','voxora-game-fixture'],{windowsHide:true,timeout:8000});
  nativeProbe.child.stdin.end();assert.match((await nativeProbe).stdout,/voxora-game-fixture\|[01]/,'Native scanner finds the live fixture');
  await import('../desktop/main.mjs');
  await until(()=>{window=BrowserWindow.getAllWindows()[0];return window&&!window.webContents.isLoading();},'Desktop ready');
  await window.webContents.executeJavaScript("localStorage.setItem('voxora-field-intro','1');localStorage.setItem('voxora-room-view','grid')");await new Promise(r=>{window.webContents.once('did-finish-load',r);window.webContents.reload();}); /* written for the card list view */
  await until(()=>window.webContents.executeJavaScript('Boolean(document.querySelector("#join"))'),'Join form');
  await window.webContents.executeJavaScript(`navigator.mediaDevices.getUserMedia=async()=>{const context=new AudioContext();await context.resume();const oscillator=context.createOscillator(),gain=context.createGain(),out=context.createMediaStreamDestination();gain.gain.value=0;window.qaVoiceGain=gain;oscillator.connect(gain);gain.connect(out);oscillator.start();return out.stream;};document.getElementById('name').value='Activity QA';document.getElementById('name').dispatchEvent(new Event('input',{bubbles:true}));document.getElementById('room').value='activity-qa';document.getElementById('room').dispatchEvent(new Event('input',{bubbles:true}));document.getElementById('join').click();`,true);
  await until(()=>window.webContents.executeJavaScript('Boolean(document.querySelector(".person-card"))'),'Entered room');
  await window.webContents.executeJavaScript('window.qaVoiceGain.gain.value=.003');await wait(600);
  assert.equal(await window.webContents.executeJavaScript('Boolean(document.querySelector(".person-card.speaking"))'),false,'Background noise stays idle');
  await window.webContents.executeJavaScript('window.qaVoiceGain.gain.value=.1');
  await until(()=>window.webContents.executeJavaScript('Boolean(document.querySelector(".person-card.speaking"))'),'Speech indicator starts');
  await window.webContents.executeJavaScript('window.qaVoiceGain.gain.value=0');
  await until(()=>window.webContents.executeJavaScript('!document.querySelector(".person-card.speaking")'),'Silence clears speaking');
  await wait(800);assert.equal(await window.webContents.executeJavaScript('Boolean(document.querySelector(".person-card.speaking"))'),false,'Rendering must not resurrect speech');
  await window.webContents.executeJavaScript('window.qaVoiceGain.gain.value=.1');
  await until(()=>window.webContents.executeJavaScript('Boolean(document.querySelector(".person-card.speaking"))'),'Second speech');
  await window.webContents.executeJavaScript('document.getElementById("mute").click()');
  assert.equal(await window.webContents.executeJavaScript('Boolean(document.querySelector(".person-card.speaking"))'),false,'Mute clears immediately');
  assert.equal(await window.webContents.executeJavaScript('document.getElementById("activeSpeakerRibbon").classList.contains("live")'),false);
  console.log('PASS: real AudioContext → VAD → card/ribbon: noise, sustained signal, silence, no resurrection, immediate mute');
  // A user's foreground game legitimately outranks the background fixture. Never
  // close their game or steal its focus to satisfy the test.
  await until(()=>window.webContents.executeJavaScript('Boolean(document.querySelector(".person-activity"))'),'Native detection published and rendered');
  const detection=await window.webContents.executeJavaScript('window.voxoraDesktop.getAutomaticActivity()');
  assert.equal(detection.status,'ready');assert(detection.name);
  assert((await window.webContents.executeJavaScript('document.querySelector(".person-activity").textContent')).includes(detection.name),'Actual selected game reaches UI');
  await window.webContents.executeJavaScript('document.getElementById("gameActivity").click()');
  await until(()=>window.webContents.executeJavaScript('Boolean(document.querySelector("#activityCheck"))'),'Activity diagnostics');
  assert((await window.webContents.executeJavaScript('document.querySelector("[data-auto-status]").textContent')).includes(detection.name));
  assert.match(await window.webContents.executeJavaScript('document.querySelector("[data-activity-rules]").textContent'),/voxora-game-fixture.exe/);
  const closed=once(fixture,'exit');fixture.stdin.end('\n');await closed;
  await window.webContents.executeJavaScript('window.voxoraDesktop.checkActivity()');
  await until(()=>window.webContents.executeJavaScript('!document.querySelector(".person-activity")?.textContent.includes("VEYNELO QA Game")'),'Closed fixture is no longer published');
  const closedProbe=promisify(execFile)(path.resolve('desktop/native/Voxora.ProcessAudio.exe'),['games-v3','voxora-game-fixture'],{windowsHide:true,timeout:8000});
  closedProbe.child.stdin.end();assert.equal((await closedProbe).stdout.trim(),'','Native fixture no longer present');
  await window.webContents.executeJavaScript('document.querySelector("[data-remove-rule]").click()');
  await until(async()=>Object.keys((await window.webContents.executeJavaScript('window.voxoraDesktop.getAutomaticActivity()')).rules).length===0,'Remove registered game');
  console.log('PASS: native fixture detected/removed; selected foreground or fixture game → bridge → server → card and diagnostics; custom rule removed');code=0;
}catch(error){console.error(error);}finally{if(fixture?.exitCode===null)fixture.kill();app.emit('before-quit');app.exit(code);}}
run();

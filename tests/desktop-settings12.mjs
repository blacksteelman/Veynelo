// 12.0 block 15: the settings window in ten sections. Every section opens and shows something, «Сбросить раздел» is
// where there is something to reset, sound profiles set what they promise, the search marks what it found, a changed
// switch says so, the new sections (Видео, Трансляция, Клавиши, Вид, Приложение) really save.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
import {audioProfile,currentAudioProfile,AUDIO_PROFILES,SETTINGS_TABS,SETTINGS_GROUPS,EXTRA_RESET} from '../public/settings-extra.js';
// ---- rules ----
assert.deepEqual(SETTINGS_TABS.map(t=>t[1]),['Звук','Голос','Видео','Трансляция','Уведомления','Клавиши','Тема и вид','Приложение','Сеть','О приложении']);
for(const [id] of SETTINGS_TABS)assert.ok(SETTINGS_GROUPS[id],'sections for '+id);
assert.deepEqual(Object.keys(AUDIO_PROFILES),['home','headphones','speakers','studio','noisy']);assert.equal(audioProfile('nope'),null);
assert.equal(audioProfile('headphones')['voxora-echo'],'0');assert.equal(audioProfile('speakers')['voxora-noise-gate'],'strong');assert.equal(audioProfile('headphones')['voxora-spatial'],'1');
for(const id of Object.keys(AUDIO_PROFILES)){const k=audioProfile(id);assert.equal(currentAudioProfile(key=>k[key]??null),id,'a profile recognises its own settings');}
assert.equal(currentAudioProfile(()=>null),'','out of the box it is nobody\'s profile (click guard is off by default)');
assert.equal(currentAudioProfile(key=>({...audioProfile('home'),'voxora-spatial':'1'})[key]??null),'','one switch changed by hand — «свои настройки»');
assert.deepEqual(Object.keys(EXTRA_RESET),['video','share','keys','look','app']);

app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-settings12-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return true;await wait(100);}throw Error('Timeout: '+label);}
const shot=async name=>{a.webContents.invalidate();await wait(200);fs.writeFileSync(path.join(out,`Settings12-${name}.png`),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());};
const open=async()=>{await until(()=>js('Boolean(document.querySelector("#lobbySettings"))'),'Lobby');await js('document.querySelectorAll(".modal-bg").forEach(m=>m.remove());document.querySelector("#lobbySettings").click()');await until(()=>js('Boolean(document.querySelector(".settings-modal-v55 [data-settings-tab=about]"))'),'Settings');};
const tab=id=>js(`document.querySelector('.settings-modal-v55 [data-settings-tab="${id}"]').click()`);
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
 await js(`for(const k of ['voxora-glass-intro','voxora-field-hint','voxora-first-run-v2'])localStorage.setItem(k,'1');localStorage.setItem('voxora-name','Пегма');0`);await wait(1500);
 await open();
 // ---- ten sections, in order, each with something to show ----
 const tabs=await js('[...document.querySelectorAll(".settings-tabs [data-settings-tab]")].filter(b=>!b.hidden).map(b=>[b.dataset.settingsTab,b.textContent.trim(),Boolean(b.querySelector("svg"))])');
 assert.deepEqual(tabs.map(t=>t[1]),['Звук','Голос','Видео','Трансляция','Уведомления','Клавиши','Тема и вид','Приложение','Сеть','О приложении']);
 assert.ok(tabs.every(t=>t[2]),'every section has its icon');
 assert.equal(await js('[...document.querySelectorAll(".settings-tabs > button")].filter(b=>!b.hidden&&!b.dataset.settingsTab).length'),0,'no stray buttons between the sections');
 const seen={};
 for(const [id,title] of tabs){await tab(id);await wait(120);
  const info=await js(`(()=>{const vis=[...document.querySelectorAll('.settings-content .settings-section')].filter(s=>!s.hidden);const reset=document.querySelector('.settings-reset');
   return {sections:vis.length,text:vis.map(s=>s.innerText).join(' ').replace(/\\s+/g,' ').trim().length,controls:vis.reduce((n,s)=>n+s.querySelectorAll('input,select,button').length,0),reset:!reset.hidden,active:document.querySelector('.settings-tabs .active')?.dataset.settingsTab,overflow:document.querySelector('.settings-modal-v55').scrollWidth>document.querySelector('.settings-modal-v55').clientWidth+2};})()`);
  seen[id]=info;assert.equal(info.active,id);assert.ok(info.sections>=1&&info.text>40,`«${title}» shows something: ${JSON.stringify(info)}`);assert.equal(info.overflow,false,`«${title}» fits the window`);
  if(['audio','voice','video','share','keys','look'].includes(id))await shot(id);}
 assert.deepEqual(Object.entries(seen).filter(([,v])=>v.reset).map(([k])=>k),['audio','voice','video','share','interface','keys','look','app'],'«Сбросить раздел» is in every section that keeps settings (not in Сеть and О приложении)');
 assert.ok(Object.entries(seen).filter(([k])=>k!=='about').every(([,v])=>v.controls>=1),'every section has something to press');
 // ---- Клавиши: the list is real and push-to-talk lives here ----
 await tab('keys');
 assert.ok(await js('[...document.querySelectorAll(".settings-keys .keymap-row")].some(li=>/Микрофон/.test(li.textContent)&&li.querySelector(".keymap-key").textContent==="M")'),'the microphone key is listed');
 // 12.1: keys are changed right here — press the key in the list, then the new key; «Вернуть исходные» puts it back.
 await js('document.querySelector(".settings-keys [data-key=mute]").click()');await wait(150);
 assert.equal(await js('document.querySelector(".settings-keys [data-key=mute]").textContent'),'нажми клавишу…','the row waits for a key');
 await js('document.dispatchEvent(new KeyboardEvent("keydown",{code:"KeyQ",key:"q",bubbles:true,cancelable:true}))');await wait(200);
 assert.equal(await js('document.querySelector(".settings-keys [data-key=mute]").textContent'),'Q','the new key is shown in place');
 assert.equal(await js('JSON.parse(localStorage.getItem("voxora-keys")).mute'),'KeyQ','and saved');
 assert.ok(await js('Boolean(document.querySelector(".settings-modal-v55"))&&/изменено/.test(document.querySelector(".settings-keys [data-key=mute]").closest(".keymap-row").textContent)'),'the window stayed open and the row is marked as changed');
 await js('document.querySelector(".settings-keys [data-keys-reset]").click()');await wait(200);
 assert.equal(await js('document.querySelector(".settings-keys [data-key=mute]").textContent'),'M','reset returns the key');
 assert.equal(await js('Boolean(document.querySelector(".keys-settings #ptt"))'),true,'«Говорить по нажатию» moved to Клавиши');
 // ---- Видео and Трансляция save ----
 await tab('video');await js('document.querySelector("#viewLowToggle").click()');assert.equal(await js('localStorage.getItem("voxora-screen-view-low")'),'1');
 assert.equal(await js('document.querySelector("#viewLowToggle").closest(".toggle-row").querySelector(".settings-changed")?.textContent'),'изменено','a switch that is not as out of the box says so');
 await tab('share');await js(`(()=>{const s=document.querySelector('#shareQualityDefault');s.value='1440';s.dispatchEvent(new Event('change',{bubbles:true}));})()`);
 assert.equal(await js('JSON.parse(localStorage.getItem("voxora-screen-options")).quality'),1440);
 // ---- Вид: scheme and smoothness ----
 await tab('look');await js('document.querySelector("[data-look-scheme=light]").click()');await until(()=>js('document.documentElement.dataset.colorScheme==="light"'),'Light scheme');
 await js('document.querySelector("[data-look-scheme=dark]").click()');await until(()=>js('document.documentElement.dataset.colorScheme==="dark"'),'Dark scheme');
 await js(`(()=>{const s=document.querySelector('#lookPerformance');s.value='eco';s.dispatchEvent(new Event('change',{bubbles:true}));})()`);
 await until(()=>js('document.documentElement.dataset.fx==="eco"'),'Economy mode');assert.equal(await js('localStorage.getItem("voxora-performance-mode")'),'eco');
 await js(`(()=>{const s=document.querySelector('#lookPerformance');s.value='full';s.dispatchEvent(new Event('change',{bubbles:true}));})()`);
 // ---- search marks what it found ----
 await js(`(()=>{const i=document.querySelector('.settings-search');i.value='эхо';i.dispatchEvent(new Event('input',{bubbles:true}));})()`);await wait(250);
 const marks=await js('[...document.querySelectorAll("mark.settings-hit")].filter(m=>m.getClientRects().length).map(m=>m.textContent.toLowerCase())');
 assert.ok(marks.length>=1&&marks.every(m=>m==='эх'),'found letters are marked: '+JSON.stringify(marks.slice(0,4)));
 await shot('search');
 await js(`(()=>{const i=document.querySelector('.settings-search');i.value='';i.dispatchEvent(new Event('input',{bubbles:true}));})()`);await wait(250);
 assert.equal(await js('document.querySelectorAll("mark.settings-hit").length'),0,'marks are removed with the search');
 assert.equal(await js('document.querySelector(".processing")?.innerHTML.includes("<mark")'),false);
 // ---- reset of one new section touches only its own keys ----
 await js(`localStorage.setItem('voxora-keys','{"mute":"KeyQ"}')`);
 assert.equal(await js('window.__voxoraSettingsTransfer.resetSettingsSection("share",{ask:false})'),1);assert.equal(await js('localStorage.getItem("voxora-screen-options")'),null);
 assert.equal(await js('localStorage.getItem("voxora-screen-view-low")'),'1','other sections are not touched');assert.equal(await js('localStorage.getItem("voxora-keys")'),'{"mute":"KeyQ"}');
 // ---- sound profile: sets what it promises, then is shown as chosen ----
 await tab('audio');assert.equal(await js('document.querySelectorAll("[data-audio-profile]").length'),5);
 assert.equal(await js('document.querySelectorAll("[data-audio-profile][aria-pressed=true]").length'),0,'out of the box: own settings');
 await js('setTimeout(()=>document.querySelector("[data-audio-profile=headphones]").click(),60);0');await wait(1500);   // the click reloads the page: do not wait for its answer
 await until(()=>js('Boolean(document.querySelector("#lobbySettings"))'),'Reloaded');
 assert.deepEqual(await js('["voxora-echo","voxora-spatial","voxora-noise-gate","voxora-click-guard","voxora-audio-profile"].map(k=>localStorage.getItem(k))'),['0','1','balanced','0','headphones']);
 await wait(1200);await open();
 assert.equal(await js('document.querySelector("[data-audio-profile][aria-pressed=true]")?.dataset.audioProfile'),'headphones');
 await tab('voice');assert.deepEqual(await js('[document.querySelector("#echoToggle").checked,document.querySelector("#spatialToggle").checked]'),[false,true],'the switches of «Голос» show the profile');
 assert.ok(await js('document.querySelectorAll(".processing .settings-changed").length>=2'),'and say what differs from the defaults');
 await shot('voice-profile');
 console.log(`PASS: settings in 10 sections in order with icons; each shows something and fits; «Сбросить раздел» in 8 of them; keys listed with push-to-talk; Видео / Трансляция / Вид save and act; search marks ${marks.length} places and cleans up; a section reset touches only its keys; profile «Наушники» sets echo off + spatial on and is shown as chosen`);code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

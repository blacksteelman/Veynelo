// Profile & appearance studio: live preview, cancel/escape rollback, save + restart,
// reset leaves identity alone, owner-only room tab, light theme and phone width.
import {app,BrowserWindow} from 'electron';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-studio-')));process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let win,code=1;const errors=[],wait=ms=>new Promise(r=>setTimeout(r,ms)),js=s=>win.webContents.executeJavaScript(/\bawait\b/.test(s)?`(async()=>{${s}})()`:s,true),click=s=>js(`document.querySelector(${JSON.stringify(s)}).click()`);
async function until(fn,label){for(let i=0;i<100;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function capture(name){win.webContents.invalidate();await js('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');await wait(150);fs.writeFileSync(path.join(out,name),(await win.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
const open=async(tab)=>{await click('#lobbyEditProfile, #sidebarProfile');await until(()=>js('Boolean(document.querySelector(".profile-studio"))'),'Studio');if(tab)await click(`[data-studio-tab="${tab}"]`);};
const heroClass=()=>js('document.querySelector(".studio-hero .avatar-stage").className');
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{win=BrowserWindow.getAllWindows()[0];return win&&!win.webContents.isLoading();},'Desktop');
 win.webContents.on('console-message',e=>{if(e.level==='error')errors.push(e.message);});win.webContents.setBackgroundThrottling(false);win.setMinimumSize(320,320);win.setContentSize(1280,800);
 win.setOpacity(0);win.setSkipTaskbar(true);win.showInactive();
 await until(()=>js('Boolean(document.querySelector("#lobbyEditProfile"))'),'Lobby');
 await open('profile');
 assert.equal(await js('getComputedStyle(document.querySelector(".studio-preview")).display!=="none"'),true,'Preview always visible');
 await js('{const n=document.querySelector("#studioProfileName");n.value="Пегма";n.dispatchEvent(new Event("input"))}');
 assert.equal(await js('document.querySelector(".studio-hero-name").textContent'),'Пегма','Name previews live');
 await js('document.querySelector("[data-motion-pick=quiet]").qaMarker=1');
 await click('[data-frame-pick="soft"]');await click('[data-accent-pick="amber"]');await js('{const b=document.querySelector("[data-motion-pick=quiet]");b.focus();b.click();}');
 const hero=await heroClass();assert(/frame-soft/.test(hero)&&/accent-amber/.test(hero)&&/motion-quiet/.test(hero),'Hero reflects draft: '+hero);
 assert.equal(await js('document.activeElement?.dataset?.motionPick===\"quiet\"&&document.activeElement.qaMarker===1'),true,'Options are not re-rendered; focus stays');
 await click('[data-sample-voice]');assert(/is-speaking/.test(await heroClass()),'Sample speech shows the voice ring');
 await capture('Studio-profile.png');
 await click('[data-studio-tab="interface"]');assert.equal(await js('getComputedStyle(document.querySelector(".studio-preview")).display!=="none"'),true,'Preview on interface tab');
 await click('[data-ambient-pick="aurora"]');assert.equal(await js('document.querySelector(".studio-scene").dataset.atmosphere'),'aurora','Scene previews atmosphere');
 await click('[data-design-mode="light"]');assert.equal(await js('document.documentElement.dataset.colorScheme'),'light','Theme previews live');
 await capture('Studio-interface-light.png');
 await click('#cancelAppearance');
 assert.equal(await js('document.documentElement.dataset.colorScheme'),'dark','Cancel restores theme');assert.equal(await js('document.documentElement.dataset.atmosphere'),'void','Cancel restores atmosphere');
 assert.equal(await js('localStorage.getItem("voxora-avatar-frame")||""')!=='soft',true,'Cancel does not persist frame');
 // Save + restart.
 await open('profile');await js('{const n=document.querySelector("#studioProfileName");n.value="Пегма";n.dispatchEvent(new Event("input"))}');await click('[data-frame-pick="soft"]');await click('[data-accent-pick="amber"]');
 await click('[data-studio-tab="interface"]');await click('[data-ambient-pick="horizon"]');await click('#applyAppearanceButton');await until(()=>js('!document.querySelector(".profile-studio")'),'Saved');
 await win.webContents.reload();await until(()=>js('Boolean(document.querySelector("#lobbyEditProfile"))'),'Reload');
 assert.equal(await js('document.documentElement.dataset.atmosphere'),'horizon');assert.equal(await js('localStorage.getItem("voxora-name")'),'Пегма');
 await open('profile');assert(/frame-soft/.test(await heroClass())&&/accent-amber/.test(await heroClass()),'Saved profile restored after restart');
 // Reset: styling back to defaults, identity untouched.
 await click('#resetAppearance');const reset=await heroClass();assert(/frame-line/.test(reset)&&!/accent-amber/.test(reset)&&/motion-reactive/.test(reset),'Reset styling (accent back to Авто) '+reset);
 assert.equal(await js('document.querySelector("#studioProfileName").value'),'Пегма','Reset keeps the name');
 assert.equal(await js('document.documentElement.dataset.atmosphere'),'void','Reset previews clean atmosphere');
 await js(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))`);assert.equal(await js('document.documentElement.dataset.atmosphere'),'horizon','Escape after reset restores saved');
 // Owner in a room sees the room tab; the preview follows the real microphone id.
 await click('#lobbyJoinByAddress');await js(`navigator.mediaDevices.getUserMedia=async()=>{const c=new AudioContext();await c.resume();const o=c.createOscillator(),g=c.createGain(),d=c.createMediaStreamDestination();g.gain.value=.12;o.connect(g);g.connect(d);o.start();return d.stream;};document.querySelector('#room').value='studio-qa';document.querySelector('#room').dispatchEvent(new Event('input'));document.querySelector('#join').click();`);
 await until(()=>js('Boolean(document.querySelector("#leave"))'),'Room');
 await open('');assert(await js('Boolean(document.querySelector("[data-studio-tab=room]"))'),'Owner sees room tab');
 await until(()=>js('document.querySelector(".studio-hero .avatar-stage").classList.contains("is-speaking")'),'Live mic drives the preview ring');
 await capture('Studio-room-live.png');
 win.setContentSize(390,844);await wait(400);assert(await js('document.querySelector(".profile-studio").scrollWidth<=innerWidth+1'),'Phone width fits');await capture('Studio-mobile.png');
 win.setContentSize(1280,800);await click('#cancelAppearance');
 assert.deepEqual(errors.filter(e=>!/favicon/.test(e)),[]);
 console.log('PASS: studio live name/frame/accent/voice/atmosphere/theme; focus kept; cancel+Escape rollback; save+restart; reset keeps identity; owner room tab; live mic preview; phone width');code=0;
}catch(e){console.error(e);console.error(errors.join('\n'));}finally{app.emit('before-quit');app.exit(code);}}
run();

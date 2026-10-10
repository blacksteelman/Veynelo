// 12.1 block 1: the overlay switch can be found (settings → Приложение first, the note at the old place, the search,
// Ctrl+K, the app window) and really reaches the shell; the hints can be switched off.
import {app,BrowserWindow,ipcMain} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-fixes121-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=120){for(let i=0;i<tries;i++){if(await fn())return true;await wait(100);}throw Error('Timeout: '+label);}
const shot=async name=>{a.webContents.invalidate();await wait(200);fs.writeFileSync(path.join(out,`Fixes121-${name}.png`),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());};
const closeAll=()=>js('document.querySelectorAll(".modal-bg").forEach(m=>{(m.querySelector("#closeModal,[data-close]")||{click(){}}).click();m.remove();});0');
const openSettings=async()=>{await closeAll();await js('document.querySelector("#lobbySettings").click()');await until(()=>js('Boolean(document.querySelector(".settings-modal-v55 [data-settings-tab=app]"))'),'Settings');};
const visibleSections=()=>js('[...document.querySelectorAll(".settings-content .settings-section")].filter(s=>!s.hidden).map(s=>s.className.replace("settings-section","").trim())');
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
 await js(`for(const k of ['voxora-glass-intro','voxora-field-hint','voxora-first-run-v2'])localStorage.setItem(k,'1');localStorage.setItem('voxora-name','Пегма');localStorage.setItem('voxora-hints','0');0`);await wait(1500);
 assert.equal(await js('Boolean(window.voxoraDesktop?.setOverlay)'),true,'the desktop app offers the overlay');
 // ---- settings → Приложение: the overlay is the first thing there ----
 await openSettings();await js('document.querySelector(".settings-modal-v55 [data-settings-tab=app]").click()');await wait(150);
 const sections=await visibleSections();
 assert.ok(/game-overlay-settings/.test(sections[0]),'the overlay comes first in «Приложение»: '+JSON.stringify(sections));
 assert.equal(await js('document.querySelector(".game-overlay-settings .setting-heading b").textContent'),'Оверлей поверх игр');
 assert.equal(await js('document.querySelector("#overlayToggle").checked'),false,'off out of the box');
 await shot('overlay-in-app');
 // the switch reaches the shell: the overlay state really changes
 await js('document.querySelector("#overlayToggle").click()');
 assert.equal(await js('localStorage.getItem("voxora-overlay")'),'1');
 await js(`(()=>{const s=document.querySelector('#overlayCorner');s.value='bottom-right';s.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#overlaySpeakers').click();})()`);
 assert.deepEqual(await js('[localStorage.getItem("voxora-overlay-corner"),localStorage.getItem("voxora-overlay-speakers")]'),['bottom-right','1']);
 assert.equal(await js('document.querySelector("#overlayToggle").closest(".toggle-row").querySelector(".settings-changed")?.textContent'),'изменено');
 // ---- the old place points to the new one ----
 await js('document.querySelector(".settings-modal-v55 [data-settings-tab=interface]").click()');await wait(150);
 assert.ok((await visibleSections()).some(s=>/settings-moved/.test(s)),'«Уведомления» has the signpost');
 assert.match(await js('document.querySelector("section.settings-moved p").textContent'),/Оверлей.*«Приложение»/);
 assert.ok(!(await visibleSections()).some(s=>/game-overlay-settings/.test(s)),'the overlay itself is no longer in «Уведомления»');
 await shot('signpost');
 await js('document.querySelector("[data-goto-overlay]").click()');await wait(150);
 assert.equal(await js('document.querySelector(".settings-tabs .active").dataset.settingsTab'),'app');assert.equal(await js('document.activeElement?.id'),'overlayToggle','the signpost lands on the switch');
 // ---- the search finds it by three wordings ----
 for(const word of ['оверлей','поверх игр','в игре']){
  await js(`(()=>{const i=document.querySelector('.settings-search');i.value=${JSON.stringify(word)};i.dispatchEvent(new Event('input',{bubbles:true}));})()`);await wait(200);
  assert.ok((await visibleSections()).some(s=>/game-overlay-settings/.test(s)),`search «${word}» shows the overlay: `+JSON.stringify(await visibleSections()));}
 await shot('search');
 // ---- Ctrl+K ----
 await closeAll();await js(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'k',code:'KeyK',ctrlKey:true,bubbles:true}))`);
 await until(()=>js('Boolean(document.querySelector(".command-palette"))'),'Palette');
 await js(`(()=>{const i=document.querySelector('.command-palette input');i.value='оверлей';i.dispatchEvent(new Event('input',{bubbles:true}));})()`);await wait(250);
 const item=await js('[...document.querySelectorAll(".command-item")].map(b=>b.textContent.trim()).find(t=>/Оверлей поверх игр/.test(t))||""');
 assert.ok(item,'Ctrl+K knows «Оверлей»');
 await js('[...document.querySelectorAll(".command-item")].find(b=>/Оверлей поверх игр/.test(b.textContent)).click()');
 await until(()=>js('document.querySelector(".settings-tabs .active")?.dataset.settingsTab==="app"'),'Ctrl+K opens settings at «Приложение»');
 assert.equal(await js('document.querySelector("#overlayToggle").checked'),true,'and shows what was chosen');
 // ---- the app window has the same switch ----
 await closeAll();await js('document.querySelector("#lobbyServer").click()');await until(()=>js('Boolean(document.querySelector("#desktopOverlay"))'),'Switch in «Серверы и приложение»');
 assert.equal(await js('document.querySelector("#desktopOverlay").checked'),true,'both switches show the same state');
 await js('document.querySelector("#desktopOverlay").click()');assert.equal(await js('localStorage.getItem("voxora-overlay")'),'0');
 // ---- hints switched off: nothing appears ----
 await closeAll();await openSettings();await js('document.querySelector(".settings-modal-v55 [data-settings-tab=app]").click()');await wait(100);
 assert.equal(await js('document.querySelector("#hintsToggle").checked'),false,'the switch shows «выключено»');
 await closeAll();await wait(11000);
 assert.equal(await js('localStorage.getItem("voxora-hints-12")'),null,'no hint was shown while they are off');
 await openSettings();await js('document.querySelector(".settings-modal-v55 [data-settings-tab=app]").click()');await js('document.querySelector("#hintsToggle").click()');
 assert.equal(await js('localStorage.getItem("voxora-hints")'),'1');
 // ---- a press survives a redraw: the button is replaced between "down" and "up" (what a re-render does) ----
 await closeAll();
 const pt=await js(`(()=>{const root=document.querySelector('.h15-shell').shadowRoot,el=root.querySelector('.h15-rack [data-h15=bell]'),r=el.getBoundingClientRect();window.__clicks=0;root.addEventListener('click',e=>{if(e.target.closest?.('[data-h15=bell]'))window.__clicks++;},true);return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)};})()`);
 const mouse=(type,x,y)=>a.webContents.sendInputEvent({type,x,y,button:'left',clickCount:1});
 const swap=()=>js(`(()=>{const el=document.querySelector('.h15-shell').shadowRoot.querySelector('.h15-rack [data-h15=bell]');el.replaceWith(el.cloneNode(true));})()`);
 mouse('mouseMove',pt.x,pt.y);await wait(60);mouse('mouseDown',pt.x,pt.y);await wait(60);await swap();mouse('mouseUp',pt.x,pt.y);await wait(300);
 assert.deepEqual(await js('[window.__clicks,window.__voxoraClickGuard.redelivered]'),[1,1],'redrawn under the press: the click is delivered once');
 mouse('mouseMove',pt.x,pt.y);await wait(60);mouse('mouseDown',pt.x,pt.y);await wait(60);await swap();mouse('mouseMove',pt.x+60,pt.y+40);await wait(30);mouse('mouseUp',pt.x+60,pt.y+40);await wait(300);
 assert.equal(await js('window.__clicks'),1,'the pointer left the button before release: nothing is pressed');
 mouse('mouseMove',pt.x,pt.y);await wait(60);mouse('mouseDown',pt.x,pt.y);await wait(60);mouse('mouseUp',pt.x,pt.y);await wait(300);
 assert.deepEqual(await js('[window.__clicks,window.__voxoraClickGuard.redelivered]'),[2,1],'an ordinary press is one click, not two');
 console.log('PASS: a press survives a redraw (delivered once, not after a drag, never doubled); overlay — first in «Приложение», switch / corner / speakers saved, «изменено» tag, signpost in «Уведомления» lands on the switch, found by «оверлей», «поверх игр», «в игре», in Ctrl+K and in the app window; hints can be switched off');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

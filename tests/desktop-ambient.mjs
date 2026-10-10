import {app,BrowserWindow} from 'electron';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-ambient-')));process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let win,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms)),js=s=>win.webContents.executeJavaScript(s,true),click=s=>js(`document.querySelector(${JSON.stringify(s)}).click()`);
async function until(fn){for(let i=0;i<100;i++){if(await fn())return;await wait(100);}throw Error('Timeout');}
const openStyle=async()=>{await click('#lobbyEditProfile');await until(()=>js('Boolean(document.querySelector(".profile-studio"))'));await click('[data-studio-tab=interface]');};
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{win=BrowserWindow.getAllWindows()[0];return win&&!win.webContents.isLoading();});win.webContents.setBackgroundThrottling(false);win.setContentSize(1280,800);await until(()=>js('Boolean(document.querySelector("#lobbyEditProfile"))'));
 for(const scene of ['void','aurora','horizon','dots']){
  await openStyle();await click(`[data-ambient-pick="${scene}"]`);assert.equal(await js('document.documentElement.dataset.atmosphere'),scene,'Live preview '+scene);
  await click('#applyAppearanceButton');await until(()=>js('!document.querySelector(".profile-studio")'));
  await win.webContents.reload();await until(()=>js('Boolean(document.querySelector("#lobbyEditProfile"))'));assert.equal(await js('document.documentElement.dataset.atmosphere'),scene,'Persists after restart '+scene);
  const style=await js(`(()=>{const s=getComputedStyle(document.querySelector('.v55-connect-surface'),'::before');return {display:s.display,image:s.backgroundImage,opacity:Number(s.opacity)}})()`);
  if(scene==='void')assert.equal(style.display,'none');else{assert.notEqual(style.image,'none');assert(style.opacity>=.35,`Visible at default intensity (${scene}): ${style.opacity}`);}
  win.webContents.invalidate();await wait(150);fs.writeFileSync(path.join(out,'Ambient-'+scene+'.png'),(await win.webContents.capturePage(undefined,{stayHidden:true})).toPNG());
 }
 await openStyle();await click('[data-ambient-pick=aurora]');await click('#cancelAppearance');assert.equal(await js('document.documentElement.dataset.atmosphere'),'dots','Cancel restores saved');
 await openStyle();await js(`const range=document.querySelector('[data-design=intensity]');range.value='0';range.dispatchEvent(new Event('input',{bubbles:true}));`);assert.equal(await js('document.documentElement.dataset.atmosphere'),'void','Intensity 0 = clean');
 await js(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))`);assert.equal(await js('document.documentElement.dataset.atmosphere'),'dots','Escape restores saved');
 // Legacy stored values migrate instead of silently breaking.
 await js(`localStorage.setItem('voxora-design-v1',JSON.stringify({atmosphere:'nebula',intensity:55}))`);await win.webContents.reload();await until(()=>js('Boolean(document.querySelector("#lobbyEditProfile"))'));assert.equal(await js('document.documentElement.dataset.atmosphere'),'aurora','nebula -> aurora');
 console.log('PASS: four atmospheres live/save/restart/visible; cancel; Escape; intensity zero; legacy migration');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

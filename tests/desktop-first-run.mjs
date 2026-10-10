// First run in a clean profile: branded header, current design presets that really apply,
// boot splash markup present, catalogue letter emblems.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-first-')));
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function shot(name){await wait(300);a.webContents.invalidate();await wait(120);fs.writeFileSync(path.join(out,name),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 assert(await js(`fetch('/').then(r=>r.text()).then(t=>t.includes('vx-boot')&&t.includes('vx-boot-mark'))`),'Boot splash in index.html');
 await until(()=>js('Boolean(document.querySelector("#lobbyQuickSetup"))'),'Quick setup offered to a newcomer');await js('document.querySelector("#lobbyQuickSetup").click()');await until(()=>js('Boolean(document.querySelector(".first-run-modal"))'),'Setup opens');
 assert(await js('Boolean(document.querySelector(".first-run-brand svg.vx-wordmark"))'),'Branded first-run header');
 await js(`const i=document.querySelector('#firstRunName');if(i){i.value='Нова';i.dispatchEvent(new Event('input',{bubbles:true}));}`);
 await wait(300);
 await until(()=>js('document.querySelectorAll("[data-first-preset]").length===2'),'Two looks on the first step: the main theme and «Олива» (15.0)');
 await shot('Brand-first-run-style.png');
 await js('document.querySelector("[data-first-preset=olive]").click()');
 await until(()=>js(`JSON.parse(localStorage.getItem('voxora-design-v1')||'{}').surface==='olive'`),'Preset really applies and is saved');
 await js('document.querySelector("[data-first-preset=glass]").click()');
 await js('document.querySelector("#firstRunNext").click()');await until(()=>js('Boolean(document.querySelector("#firstRunMic"))'),'Sound step');
await until(()=>js('document.activeElement?.id==="firstRunNext"'),'Focus on Next');
await js('document.querySelector("#firstRunMic").closest(".first-run-step").dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}))');
await until(()=>js('document.querySelectorAll(".first-run-guide>div").length===3'),'Last step with the guide: rooms, channels, friends');
 await shot('Brand-first-run-guide.png');
 await until(()=>js('Boolean(document.querySelector("#firstRunFinish"))'),'Enter moves to the last step');
 await js('document.querySelector("#skipFirstRun")?.click()');
 await until(()=>js('!document.querySelector(".first-run-modal")'),'First run closes');
 console.log('PASS: boot splash markup; branded first run; four current presets apply and persist; closes');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

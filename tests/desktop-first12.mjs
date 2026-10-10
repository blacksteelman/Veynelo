// 12.0 block 14: first run in three steps (name + mood, sound check, ready + how it works), going into the last room
// on launch (with a way to cancel), and one-time hints. The pure rules are checked first, then the real app.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
import {autojoinPlan,nextHint,HINTS} from '../public/first-steps.js';
// ---- rules ----
const ok={enabled:true,recent:['kino','old'],name:'Пегма',firstRunDone:true,path:'/'};
assert.equal(autojoinPlan(ok),'kino');assert.equal(autojoinPlan({...ok,recent:[{id:'r1',title:'Кино'}]}),'r1');
assert.equal(autojoinPlan({...ok,enabled:false}),'');assert.equal(autojoinPlan({...ok,recent:[]}),'');assert.equal(autojoinPlan({...ok,name:'  '}),'','no name yet — the join form would stop anyway');
assert.equal(autojoinPlan({...ok,firstRunDone:false}),'','never during the first run');assert.equal(autojoinPlan({...ok,path:'/room/party'}),'','an invitation link wins');
assert.equal(autojoinPlan({...ok,done:true}),'','once per launch');assert.equal(autojoinPlan({...ok,modalOpen:true}),'','not over an open window');
assert.equal(nextHint(['lobby'],[],{now:100000}).id,'palette');assert.equal(nextHint(['lobby'],['palette'],{now:100000}),null,'each hint once');
assert.equal(nextHint(['room','room2'],['drop'],{now:100000}).id,'person');assert.equal(nextHint(['room'],[],{now:1000,lastAt:0}),null,'not two hints in a row');
assert.equal(nextHint(['room'],[],{now:100000,quiet:true}),null);assert.equal(new Set(HINTS.map(h=>h.id)).size,HINTS.length);assert.ok(HINTS.every(h=>h.text.length>20&&h.text.length<140));

app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-first12-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return true;await wait(100);}throw Error('Timeout: '+label);}
const shot=async name=>{a.webContents.invalidate();await wait(200);fs.writeFileSync(path.join(out,`First12-${name}.png`),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());};
const suffix=Math.random().toString(16).slice(2,6);
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
 await js(`localStorage.setItem('voxora-glass-intro','1');localStorage.setItem('voxora-field-hint','1');0`);
 // ---- first run: three steps ----
 if(await js('!document.querySelector(".first-run-modal")')){await js('document.querySelectorAll(".modal-bg").forEach(m=>m.remove())');await until(()=>js('Boolean(document.querySelector("#lobbyQuickSetup"))'),'Quick setup button');await js('document.querySelector("#lobbyQuickSetup").click()');}
 await until(()=>js('Boolean(document.querySelector(".first-run-modal #firstRunName"))'),'First run, step 1');
 assert.equal(await js('document.querySelectorAll(".first-run-progress i").length'),3,'three steps');
 assert.equal(await js('document.querySelectorAll(".first-run-modal [data-first-preset]").length'),2,'the look is chosen on the first step: the main theme and «Олива»');
 await js(`(()=>{const i=document.querySelector('#firstRunName');i.value='Пегма${suffix}';i.dispatchEvent(new Event('input',{bubbles:true}));document.querySelectorAll('[data-first-preset]')[1].click();})()`);
 assert.equal(await js('document.querySelectorAll("[data-first-preset].selected").length'),1);
 await shot('step1');
 await js('document.querySelector("#firstRunNext").click()');await until(()=>js('Boolean(document.querySelector(".first-run-modal #firstRunMic"))'),'Step 2: sound');
 assert.ok(await js('Boolean(document.querySelector("#firstRunOutput"))'),'microphone and headphones are checked on one screen');
 await shot('step2');
 await js('document.querySelector("#firstRunNext").click()');await until(()=>js('Boolean(document.querySelector(".first-run-modal #firstRunFinish"))'),'Step 3: ready');
 assert.ok(await js('Boolean(document.querySelector(".first-run-finish .first-run-guide"))'),'«как тут всё устроено» is on the last step');
 assert.equal(await js('document.querySelectorAll(".first-run-progress i.active").length'),3);
 await shot('step3');
 await js('document.querySelector("#firstRunBack")?.click()');
 if(await js('Boolean(document.querySelector("#firstRunMic"))')){await js('document.querySelector("#firstRunNext").click()');await until(()=>js('Boolean(document.querySelector("#firstRunFinish"))'),'Forward again');}
 await js('document.querySelector("#firstRunFinish").click()');await until(()=>js('!document.querySelector(".first-run-modal")'),'First run closed');
 assert.equal(await js('localStorage.getItem("voxora-first-run-v2")'),'1');assert.equal(await js('localStorage.getItem("voxora-name")'),'Пегма'+suffix);
 // ---- no automatic join unless asked ----
 await js(`localStorage.setItem('voxora-recent-rooms',JSON.stringify(['auto-${suffix}']));location.reload()`);await wait(600);
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby again');await wait(2600);
 assert.equal(await js('Boolean(document.querySelector(".vx-autojoin"))'),false,'off by default');
 assert.ok(await js('Boolean(document.querySelector("[data-recent-room]"))'),'the last room is one click away');
 // ---- asked: the card appears, can be cancelled ----
 await js(`localStorage.setItem('voxora-autojoin','1');location.reload()`);await wait(600);
 await until(()=>js('Boolean(document.querySelector(".vx-autojoin"))'),'Auto-join card',120);
 assert.match(await js('document.querySelector(".vx-autojoin").innerText'),new RegExp('auto-'+suffix));
 await shot('autojoin');
 await js('document.querySelector("[data-autojoin-cancel]").click()');await wait(3800);
 assert.equal(await js('Boolean(document.querySelector("#leave"))'),false,'cancelled: still in the lobby');assert.equal(await js('Boolean(document.querySelector(".vx-autojoin"))'),false);
 // the same launch does not try again after a reload of the page
 await js('location.reload()');await wait(600);await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby third time');await wait(2600);
 assert.equal(await js('Boolean(document.querySelector(".vx-autojoin"))'),false,'once per launch');
 // ---- a new launch: it goes in by itself ----
 await js('sessionStorage.removeItem("voxora-autojoin-done");location.reload()');await wait(600);
 await until(()=>js('Boolean(document.querySelector(".vx-autojoin"))'),'Auto-join card again',120);
 await until(()=>js('Boolean(document.querySelector("#leave"))'),'Joined the last room by itself',120);
 assert.ok(await js(`location.pathname.includes('auto-${suffix}')||document.body.innerText.includes('auto-${suffix}')`),'it is the last room');
 // ---- hints: one, once ----
 await until(()=>js('JSON.parse(localStorage.getItem("voxora-hints-12")||"[]").length>=1'),'A hint was shown',350);
 const hints=await js('JSON.parse(localStorage.getItem("voxora-hints-12"))');
 assert.ok(hints.every(id=>['palette','drop','person','pointer'].includes(id)));assert.equal(new Set(hints).size,hints.length,'no hint twice');
 // the switch lives in the app window
 await js('document.querySelector("#leave").click()');await until(()=>js('Boolean(document.querySelector("#lobbyServer"))'),'Lobby');await js('document.querySelector("#lobbyServer").click()');
 await until(()=>js('Boolean(document.querySelector("#autojoinToggle"))'),'Switch in «Серверы и приложение»');
 assert.equal(await js('document.querySelector("#autojoinToggle").checked'),true);await js('document.querySelector("#autojoinToggle").click()');
 assert.equal(await js('localStorage.getItem("voxora-autojoin")'),'0');
 console.log(`PASS: first run in 3 steps (name + mood, sound check, ready + guide); last room one click; auto-join off by default, card with cancel, once per launch, joins by itself; hints shown once (${hints.join(', ')}); switch in the app window`);code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

// 12.1 block 1.6: the launch splash and the «Входим в комнату» card on pictures in every look, and a count: the card
// appears once per entering — not again when the room is redrawn — and never takes clicks.
// The splash is shown by putting the real markup of index.html over the page (it lives only until the first render).
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-entry-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
const LOOKS=[['glass','dark'],['glass','light'],['olive','dark']];
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return true;await wait(100);}throw Error('Timeout: '+label);}
const shot=async name=>{a.webContents.invalidate();await wait(200);fs.writeFileSync(path.join(out,`Entry-${name}.png`),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());};
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
 await js(`for(const k of ['voxora-glass-intro','voxora-field-hint','voxora-first-run-v2','voxora-hint-wrist','voxora-hint-pda'])localStorage.setItem(k,'1');localStorage.setItem('voxora-name','Пегма');localStorage.setItem('voxora-hints','0');0`);
 const bootHtml=(await (await fetch(new URL(a.webContents.getURL()).origin+'/')).text()).match(/<div class="vx-boot"[\s\S]*?<\/div>\s*<\/div>/)?.[0]||'';
 assert.ok(/vx-boot-mark/.test(bootHtml),'the splash markup is in index.html');
 for(const [theme,scheme] of LOOKS){
  await js(`sessionStorage.setItem('voxora-termlink-boot','1');sessionStorage.setItem('voxora-pda-boot','1');localStorage.setItem('voxora-design-v1',${JSON.stringify(JSON.stringify({surface:theme,accent:'#d9a441',radius:14,mode:scheme}))});location.reload()`);
  await until(()=>js(`document.documentElement.dataset.design===${JSON.stringify(theme)}&&Boolean(document.querySelector("#lobbyJoinByAddress"))`),'Lobby in '+theme);await wait(900);
  await js(`(()=>{const d=document.createElement('div');d.id='qaBoot';d.style.cssText='position:fixed;inset:0;z-index:99999';d.innerHTML=${JSON.stringify(bootHtml)};document.body.append(d);})()`);await wait(900);
  const boot=await js('(()=>{const b=document.querySelector("#qaBoot .vx-boot"),m=b.querySelector(".vx-boot-mark").getBoundingClientRect(),cs=getComputedStyle(b),after=getComputedStyle(b,"::after");return {bg:cs.backgroundColor+cs.backgroundImage.slice(0,20),label:after.content,mark:[Math.round(m.width),Math.round(m.height)],centred:Math.abs(m.left+m.width/2-innerWidth/2)<3};})()');
  assert.ok(boot.centred&&boot.mark[0]>60,`${theme}: the mark is in the middle: ${JSON.stringify(boot)}`);assert.ok(boot.label&&boot.label!=='none',`${theme}: the splash has its line`);
  await shot(`splash-${theme}-${scheme}`);await js('document.querySelector("#qaBoot").remove()');
 }
 // ---- the room card: once per entering ----
 await js(`localStorage.setItem('voxora-design-v1',${JSON.stringify(JSON.stringify({surface:'glass',accent:'#d9a441',radius:14,mode:'dark'}))});location.reload()`);
 await until(()=>js('document.documentElement.dataset.design==="glass"&&Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Glass lobby');await wait(1200);
 await js(`window.__cards=0;new MutationObserver(rs=>{for(const r of rs)for(const n of r.addedNodes)if(n.classList?.contains('vx-room-enter'))window.__cards++;}).observe(document.body,{childList:true});
  document.querySelector('#lobbyJoinByAddress').click()`);await until(()=>js('Boolean(document.querySelector("#room"))'),'Form');
 await js(`for(const [id,v] of [['name','Пегма'],['room','Вечерняя комната']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js('Boolean(document.querySelector(".vx-room-enter"))'),'Card on entering');
 await wait(350);await shot('room-card-glass');
 const hit=await js('(()=>{const el=document.elementFromPoint(innerWidth/2,innerHeight/2);return !el.closest(".vx-room-enter");})()');assert.equal(hit,true,'a click in the middle goes through the card');
 await until(()=>js('!document.querySelector(".vx-room-enter")'),'Card leaves');
 // redraws: chat open/close, settings open/close, view switch
 await js('document.querySelector("#chatToggle")?.click()');await wait(500);await js('document.querySelector("#chatToggle")?.click()');await wait(500);
 await js('document.querySelector("#settings").click()');await wait(600);await js('document.querySelector(".settings-modal-v55 #closeModal").click()');await wait(600);
 await js('document.querySelector("#roomViewQuick")?.click()');await wait(400);await js('document.querySelectorAll(".modal-bg").forEach(m=>m.remove())');await wait(2200);
 assert.equal(await js('window.__cards'),1,'the card was shown once, not on every redraw');
 await js('document.querySelector("#leave").click()');await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby again');await wait(1900);
 await js('document.querySelector("[data-recent-room]").click()');await until(()=>js('Boolean(document.querySelector("#leave"))'),'Room again');await wait(600);
 assert.equal(await js('window.__cards'),2,'entering again shows it again');
 console.log(`PASS: launch splash on pictures in ${LOOKS.length} looks (mark in the middle, own line); room card once per entering (1 after five redraws, 2 after coming back), clicks pass through it`);code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

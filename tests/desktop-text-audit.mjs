// Readability audit: opens the main dialogs and lists visible text smaller than 11px (VOXORA_AUDIT_MAX to change).
// Fails when anything is below the limit, so tiny legacy captions do not come back.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {auditScan,DEFAULT_ROOT} from './audit-scan.mjs';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-text-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const LIMIT=Number(process.env.VOXORA_AUDIT_MAX||12);
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
const scan=auditScan(LIMIT);
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 if(process.env.VOXORA_AUDIT_PHONE)a.setContentSize(390,844);else a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
 await js(`localStorage.setItem('voxora-glass-intro','1');localStorage.setItem('voxora-field-hint','1')`);
 if(process.env.VOXORA_THEME){const t=process.env.VOXORA_THEME;
  await js(`sessionStorage.setItem('voxora-termlink-boot','1');sessionStorage.setItem('voxora-pda-boot','1');localStorage.setItem('voxora-design-v1',${JSON.stringify(JSON.stringify({surface:t,accent:'#d9a441',radius:14,mode:process.env.VOXORA_SCHEME||'dark'}))});location.reload()`);
  await until(()=>js(`document.documentElement.dataset.design===${JSON.stringify(t)}&&Boolean(document.querySelector("#lobbyJoinByAddress"))`),'Themed lobby');}
 const report={};
 await wait(1500);report.lobby=await js(auditScan(LIMIT,"#app"));
 await js(`document.querySelector('#lobbyJoinByAddress').click()`);await until(()=>js('Boolean(document.querySelector("#room"))'),'Form');
 await wait(900);report.connect=await js(auditScan(LIMIT,"#app"));
 await js(`for(const [id,v] of [['name','Пегма'],['room','audit']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js('Boolean(document.querySelector("#leave"))'),'Room');await wait(800);
 report.room=await js(auditScan(LIMIT,"#app"));
 // Chat with a roulette and a formatted message (their text colours differ per theme).
 await js('if(!document.querySelector("#chatComposer")?.getClientRects().length)document.querySelector("#chatToggle")?.click()');await wait(500);
 for(const t of ['/рулетка Alpha, Beta, Gamma','**жирный** обычный `код` ссылка https://example.com']){await js(`(()=>{const i=document.querySelector('#chatComposer');i.value=${JSON.stringify(t)};i.closest('form').requestSubmit();})()`);await wait(400);}
 await wait(9000);
 report.chat=await js(auditScan(LIMIT,".vox-chat-panel,#app"));
 const close=async()=>{await js('document.querySelectorAll(".modal-bg").forEach(m=>m.remove())');await wait(200);};
 for(const [name,open] of [['settings','#settings'],['soundboard','#soundboard'],['center','#roomCenterHeader'],['invite','#copy'],['studio','#appearanceRail'],['events','#eventsRail']]){
  await close();await js(`document.querySelector(${JSON.stringify(open)})?.click()`);await wait(900);report[name]=await js(scan);}
 await close();for(const type of ['keyDown','char','keyUp'])a.webContents.sendInputEvent({type,keyCode:'?'});await wait(700);report.shortcuts=await js(scan);
 let total=0;for(const [k,v] of Object.entries(report)){console.log(`== ${k}: ${v.length}`);v.forEach(x=>console.log('  '+x));total+=v.length;}
 if(total)console.log(`FAIL: ${total} text problems (small, faded, low contrast, junk or clipped)`);else{console.log(`PASS: no visible text below ${LIMIT}px or faded below 55%; no junk text; no clipped buttons`);code=0;}
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

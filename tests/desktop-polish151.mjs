// 15.1: what the user found in 15.0.1 — (1) leaving a room lands on «Дом» with no window open; (2) «Как в системе»
// follows the system (the button used to send a value the app did not know); (3) a switch that is ON has a clearly
// different fill from one that is OFF, in every look; (4) the look and the dark/light choice are in «Тема и вид».
import {app,BrowserWindow,nativeTheme} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-polish151-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn().catch(()=>false))return;await wait(100);}throw Error('Timeout: '+label);}
const lum=`(c=>{const [r,g,b]=(String(c).match(/[0-9.]+/g)||[0,0,0]).map(Number);return {r,g,b};})`;
(async()=>{try{
 await import('../desktop/main.mjs');await until(async()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))&&Boolean(document.querySelector(".h15-shell"))'),'Home');
 await js(`for(const k of ['voxora-glass-intro','voxora-field-hint','voxora-first-run-v2'])localStorage.setItem(k,'1');localStorage.setItem('voxora-hints','0');0`);
 await wait(1500);await js('document.querySelectorAll(".modal-bg").forEach(m=>m.remove());0');   // whatever greets a first launch is not the subject here
 // (1) in and out of a room
 await js(`document.querySelector('#lobbyJoinByAddress').click();0`);await until(()=>js('Boolean(document.querySelector("#room"))'),'Form');
 await js(`for(const [id,v] of [['name','Пегма'],['room','polish-'+Date.now().toString(36)]]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();0`);
 await until(()=>js('Boolean(document.querySelector(".r15-shell"))&&Boolean(document.querySelector("#leave"))'),'Room');await wait(600);
 await js('document.querySelector("#leave").click();0');await until(()=>js('!document.querySelector(".r15-shell")&&Boolean(document.querySelector(".h15-shell"))'),'Left');await wait(1200);
 const after=await js(`({form:document.querySelector('#app>main')?.classList.contains('connect-open'),card:Boolean(document.querySelector('#lobbyConnectCard')?.getClientRects().length),modals:[...document.querySelectorAll('.modal-bg')].map(m=>(m.querySelector('.modal')||m).className).join('|')})`);
 assert.deepEqual(after,{form:false,card:false,modals:''},'after leaving a room nothing is open over «Дом»');
 // (2) and (4): settings → «Тема и вид»
 await js(`document.querySelector('.h15-shell').shadowRoot.querySelector('[data-h15=settings]').click();0`);await until(()=>js('Boolean(document.querySelector("[data-settings-tab=look]"))'),'Settings');
 await js('document.querySelector("[data-settings-tab=look]").click();0');await wait(400);
 assert.equal(await js('document.querySelectorAll("[data-look-surface]").length'),2,'two looks to choose from');
 assert.deepEqual(await js('[...document.querySelectorAll("[data-look-scheme]")].map(b=>b.dataset.lookScheme)'),['dark','light','system'],'dark, light, as in the system');
 for(const source of ['light','dark']){nativeTheme.themeSource=source;await wait(300);
  await js('document.querySelector("[data-look-scheme=system]").click();0');await wait(500);
  assert.equal(await js('document.documentElement.dataset.colorScheme'),source,'«Как в системе» with a '+source+' system');}
 // the system changes while the app is open — the look follows without a restart
 nativeTheme.themeSource='light';await until(()=>js('document.documentElement.dataset.colorScheme==="light"'),'follows the system live',40);
 // (3) switches, in the three looks
 const looks=[['glass','dark'],['glass','light'],['olive','dark']];
 for(const [surface,mode] of looks){
  await js(`document.querySelector('[data-look-surface=${surface}]').click();0`);await wait(500);
  if(surface!=='olive'){await js(`document.querySelector('[data-look-scheme=${mode}]').click();0`);await wait(500);}
  // one switch is read in both positions (it is put back afterwards)
  const sw=await js(`(async()=>{const f=${lum};const row=[...document.querySelectorAll('.settings-modal-v55 .toggle-row')].find(r=>r.getClientRects().length);if(!row)return {n:0};const input=row.querySelector('input'),paint=()=>{const c=getComputedStyle(row.querySelector('i'));const g=/rgba?\([^)]+\)/.exec(c.backgroundImage);return f(g?g[0]:c.backgroundColor);};const w=()=>new Promise(r=>setTimeout(r,350));const was=input.checked;const first=paint();input.click();await w();const second=paint();input.click();await w();return {n:1,on:was?first:second,off:was?second:first};})()`);
  assert.ok(sw.n&&sw.on&&sw.off,surface+'/'+mode+': a switch is on the page');
  const d=Math.abs(sw.on.r-sw.off.r)+Math.abs(sw.on.g-sw.off.g)+Math.abs(sw.on.b-sw.off.b);
  assert.ok(d>=120,surface+'/'+mode+': ON and OFF differ clearly in fill (difference '+d+', on '+JSON.stringify(sw.on)+', off '+JSON.stringify(sw.off)+')');
  assert.ok(sw.on.r>sw.on.b+60,surface+'/'+mode+': ON is the warm accent colour');
 }
 assert.equal(await js('document.documentElement.dataset.colorScheme'),'dark','Olive has no light look');
 assert.equal(await js('document.querySelector("[data-scheme-part]").getClientRects().length'),0,'in Olive the dark/light row is not shown');
 console.log('PASS: leaving a room lands on «Дом»; «Как в системе» follows a light and a dark system and a change while open; ON and OFF switches differ in 3 looks; «Тема и вид» offers the look and the scheme');code=0;
}catch(e){console.error('FAIL: '+(e?.stack||e));}finally{app.emit('before-quit');app.exit(code);}})();

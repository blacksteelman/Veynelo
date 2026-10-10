// Settings without joining a room: the lobby has a «Настройки» entry, every tab opens without errors, there is no
// «Комната» tab outside a room, a changed setting is remembered and is in force after joining. Screenshot + text audit.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
import {auditScan} from './audit-scan.mjs';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-lobbyset-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
const THEME=process.env.VOXORA_THEME||'',TAG=THEME||'default';
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function shot(name){await wait(400);a.webContents.invalidate();await wait(150);fs.writeFileSync(path.join(out,name),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 const errors=[];a.webContents.on('console-message',(_e,details)=>{const d=details&&typeof details==='object'?details:{level:_e,message:String(details)};if(d.level==='error'||d.level===3)errors.push(String(d.message).slice(0,200));});
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
 await js(`localStorage.setItem('voxora-glass-intro','1');localStorage.setItem('voxora-field-hint','1');localStorage.setItem('voxora-first-run-v2','1');localStorage.setItem('voxora-hint-wrist','1');localStorage.setItem('voxora-hint-pda','1')`);
 if(THEME){await js(`sessionStorage.setItem('voxora-termlink-boot','1');sessionStorage.setItem('voxora-pda-boot','1');localStorage.setItem('voxora-design-v1',${JSON.stringify(JSON.stringify({surface:THEME,accent:'#d9a441',radius:14,mode:'dark'}))});location.reload()`);
  await until(()=>js(`document.documentElement.dataset.design===${JSON.stringify(THEME)}&&Boolean(document.querySelector("#lobbyJoinByAddress"))`),'Themed lobby');}
 await wait(1800); // a theme may play a power-on animation that squeezes the page for a moment
 // The entry is in the lobby sidebar and is not clipped.
 const entry=await js(`(()=>{const b=document.querySelector('.h15-shell').shadowRoot.querySelector('.h15-rack [data-h15=settings]');if(!b)return null;b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect(),hit=b.getRootNode().elementFromPoint(r.left+r.width/2,r.top+r.height/2);const why=[];for(let e=b;e&&e!==document.body;e=e.parentElement){const cs=getComputedStyle(e),q=e.getBoundingClientRect();why.push((e.id||String(e.className).split(" ")[0]||e.tagName)+":"+cs.display+"/"+cs.overflowY+"/"+Math.round(q.top)+"-"+Math.round(q.bottom));}return {text:(b.getAttribute('aria-label')||b.title||b.textContent).trim(),visible:r.width>20&&r.height>10,hit:Boolean(hit&&b.contains(hit)),rect:[Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)],why:why.slice(0,5).join(" > "),win:innerHeight};})()`);
 assert.ok(entry&&entry.visible&&entry.hit&&/Настройки/.test(entry.text),'lobby has a reachable «Настройки» entry: '+JSON.stringify(entry));
 await shot(`LobbySettings-${TAG}-entry.png`);
 await js(`document.querySelector('.h15-shell').shadowRoot.querySelector('.h15-rack [data-h15=settings]').click()`);await until(()=>js('Boolean(document.querySelector(".settings-modal-v55"))'),'Settings open in the lobby');
 assert.equal(await js('Boolean(document.querySelector(".settings-modal-v55 [data-settings-tab=room]"))'),false,'no «Комната» tab outside a room');
 assert.match(await js('document.querySelector(".settings-modal-v55 header p").textContent'),/Применится при входе/,'lobby wording');
 const tabs=await js('[...document.querySelectorAll(".settings-modal-v55 [data-settings-tab]")].map(b=>b.dataset.settingsTab)');assert.ok(tabs.length>=5,'tabs: '+tabs);
 const bad=[];
 for(const tab of tabs){
  await js(`document.querySelector('.settings-modal-v55 [data-settings-tab=${tab}]').click()`);await wait(450);
  const st=await js(`(()=>{const m=document.querySelector('.settings-modal-v55');const shown=[...m.querySelectorAll('.settings-section')].filter(x=>x.getClientRects().length);return {shown:shown.length,text:shown.map(x=>x.textContent).join(' ').length};})()`);
  if(!st.shown||st.text<20)bad.push(`tab ${tab}: empty`);
  for(const p of await js(auditScan(11)))bad.push(`tab ${tab}: ${p}`);
  if(tab===tabs[0]||tab==='audio'||tab==='voice')await shot(`LobbySettings-${TAG}-${tab}.png`);
 }
 // Change something that must survive: interface sound volume and push-to-talk.
 const changed=await js(`(()=>{const m=document.querySelector('.settings-modal-v55');const ptt=m.querySelector('#ptt'),before=ptt?.getAttribute('aria-pressed');ptt?.click();return {before,after:m.querySelector('#ptt')?.getAttribute('aria-pressed')??document.querySelector('#ptt')?.getAttribute('aria-pressed')};})()`);
 assert.notEqual(changed.after,changed.before,'push-to-talk toggles in the lobby: '+JSON.stringify(changed));
 await js('document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');await wait(300);
 if(await js('Boolean(document.querySelector(".settings-modal-v55"))'))await js('document.querySelector(".settings-modal-v55 #closeModal").click()');
 await until(()=>js('!document.querySelector(".settings-modal-v55")'),'Settings close');
 assert.ok(await js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'still in the lobby');
 // Join: the choice made in the lobby is in force.
 await js(`document.querySelector('#lobbyJoinByAddress').click()`);await until(()=>js('Boolean(document.querySelector("#room"))'),'Form');
 await js(`for(const [id,v] of [['name','Пегма'],['room','lobbyset']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js('Boolean(document.querySelector("#leave"))'),'Room');await wait(800);
 await js('document.querySelector("#settings").click()');await until(()=>js('Boolean(document.querySelector(".settings-modal-v55 #ptt"))'),'Settings in the room');
 assert.equal(await js('document.querySelector(".settings-modal-v55 #ptt").getAttribute("aria-pressed")'),changed.after,'the lobby choice is kept in the room');
 const fatal=errors.filter(e=>!/favicon|ResizeObserver|net::ERR|Autofill|DevTools/i.test(e));
 if(fatal.length)bad.push('renderer errors: '+fatal.slice(0,3).join(' ; '));
 if(bad.length)console.log('FAIL: '+[...new Set(bad)].join(' | '));else{console.log(`PASS: settings from the lobby (${TAG}) — entry, ${tabs.length} tabs without errors, no room tab, choice kept after joining`);code=0;}
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

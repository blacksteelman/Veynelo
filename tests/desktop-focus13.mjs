// 13.0 part Г6: the keyboard. In each look, on the lobby, in the settings window and in the room: Tab walks through
// what can be pressed, every stop shows where the focus is (an outline or a ring that was not there before), a window
// keeps the focus inside itself, Escape closes it and the focus returns to the button that opened it.
// VOXORA_FOCUS_THEMES chooses the looks.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-focus-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const THEMES=(process.env.VOXORA_FOCUS_THEMES||'glass,olive').split(',');
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return true;await wait(100);}throw Error('Timeout: '+label);}
const key=async(k,mods=[])=>{a.webContents.sendInputEvent({type:'keyDown',keyCode:k,modifiers:mods});a.webContents.sendInputEvent({type:'keyUp',keyCode:k,modifiers:mods});await wait(45);};
// what the focused element looks like now, and what it looks like when not focused (the same element, blurred for a moment)
const SEEN=`(()=>{const e=(()=>{let e=document.activeElement;while(e&&e.shadowRoot&&e.shadowRoot.activeElement)e=e.shadowRoot.activeElement;return e;})();if(!e||e===document.body)return null;const look=x=>{const s=getComputedStyle(x);return [s.outlineStyle!=='none'&&parseFloat(s.outlineWidth)>0?s.outlineWidth+s.outlineColor:'',s.boxShadow,s.borderColor,s.backgroundColor,s.color,s.textDecorationLine].join('|');};
 const on=look(e),ring=getComputedStyle(e).outlineStyle!=='none'&&parseFloat(getComputedStyle(e).outlineWidth)>=1;const name=(e.id?'#'+e.id:e.tagName.toLowerCase()+'.'+String(e.className?.baseVal??e.className).trim().split(/\\s+/).slice(0,2).join('.'))+' «'+(e.getAttribute('aria-label')||e.textContent||e.placeholder||'').trim().replace(/\\s+/g,' ').slice(0,18)+'»';
 const host=e.closest('label,.toggle-row,.field,.room-field')||e.parentElement;const hostOn=host?look(host):'';e.blur();const off=look(e),hostOff=host?look(host):'';e.focus({preventScroll:true});
 const r=e.getBoundingClientRect();return {name,shown:ring||on!==off||hostOn!==hostOff,inWindow:Boolean(e.closest('.modal-bg')),visible:r.width>0&&r.height>0};})()`;
(async()=>{try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();a.webContents.setAudioMuted(true);a.webContents.focus();
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
 const bad=[];let stops=0;const suffix=Math.random().toString(16).slice(2,6);
 const walk=async(tag,screen,count,{inside=false}={})=>{const names=new Set();for(let i=0;i<count;i++){await key('Tab');const s=await js(SEEN);if(!s)continue;stops++;if(names.has(s.name))continue;names.add(s.name);
   if(!s.visible)bad.push(`${tag} / ${screen}: the focus goes to something that is not on screen — ${s.name}`);else if(!s.shown)bad.push(`${tag} / ${screen}: no sign of focus on ${s.name}`);
   if(inside&&!s.inWindow)bad.push(`${tag} / ${screen}: Tab leaves the open window — ${s.name}`);}return names.size;};
 for(const theme of THEMES){const tag=theme;
  await js(`for(const k of ['voxora-glass-intro','voxora-field-hint','voxora-first-run-v2','voxora-hint-wrist','voxora-hint-pda'])localStorage.setItem(k,'1');localStorage.setItem('voxora-name','Клавиши');localStorage.setItem('voxora-hints','0');sessionStorage.setItem('voxora-termlink-boot','1');sessionStorage.setItem('voxora-pda-boot','1');localStorage.setItem('voxora-design-v1',JSON.stringify({surface:${JSON.stringify(theme)},accent:'#d9a441',radius:14,mode:'dark'}));setTimeout(()=>location.reload(),50);0`);
  await wait(400);await until(()=>js(`document.documentElement.dataset.design===${JSON.stringify(theme)}&&Boolean(document.querySelector("#lobbyJoinByAddress"))`).catch(()=>false),'Look '+tag);await wait(1500);await js('document.querySelectorAll(".modal-bg").forEach(m=>m.remove());document.activeElement?.blur();0');
  if(await walk(tag,'lobby',26)<8)bad.push(`${tag} / lobby: Tab reaches fewer than 8 things`);
  // a window: focus stays inside, Escape closes, focus returns
  await js('{const btn=document.querySelector(".h15-shell").shadowRoot.querySelector(".h15-rack [data-h15=settings]");btn.focus();btn.click();}0');   // in «Олива» the menu line stands for the hidden buttonawait until(()=>js('Boolean(document.querySelector(".settings-modal-v55"))'),'settings');await wait(500);
  await walk(tag,'settings window',30,{inside:true});
  await key('Escape');await wait(500);
  if(await js('Boolean(document.querySelector(".settings-modal-v55"))'))bad.push(`${tag} / settings window: Escape does not close it`);
  else if(!(await js('(()=>{let e=document.activeElement;while(e&&e.shadowRoot&&e.shadowRoot.activeElement)e=e.shadowRoot.activeElement;return e;})()?.dataset?.h15==="settings"')))bad.push(`${tag} / settings window: after Escape the focus is not back on the button that opened it (it is on ${await js('(e=>e?.dataset?.h15||e?.id||e?.tagName)((()=>{let e=document.activeElement;while(e&&e.shadowRoot&&e.shadowRoot.activeElement)e=e.shadowRoot.activeElement;return e;})())')})`);
  await js(`document.querySelector('#lobbyJoinByAddress').click();0`);await until(()=>js('Boolean(document.querySelector("#room"))'),'form');
  await js(`for(const [id,v] of [['name','Клавиши'],['room','focus-${suffix}']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();0`);
  await until(()=>js('Boolean(document.querySelector("#leave"))'),'room');await wait(1300);await js('document.querySelectorAll(".modal-bg").forEach(m=>m.remove());document.activeElement?.blur();0');
  if(await walk(tag,'room',34)<10)bad.push(`${tag} / room: Tab reaches fewer than 10 things`);
  await js('document.querySelector("#leave").click();0');await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'lobby again');await wait(3400);}
 const uniq=[...new Set(bad)];for(const b of uniq.slice(0,60))console.log('BAD '+b);
 console.log(`SUMMARY ${stops} Tab stops in ${THEMES.length} looks, problems ${uniq.length}`);
 if(!uniq.length){console.log(`PASS: keyboard — ${THEMES.length} looks: Tab walks the lobby, the settings window and the room, every stop shows the focus, the window keeps it and returns it after Escape`);code=0;}else console.log('FAIL: '+uniq.length+' keyboard problems');
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}})();

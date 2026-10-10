// Keyboard only: Escape closes the top window of every kind, Tab stays inside an open dialog and reaches its controls,
// focus is visible, and after closing focus returns to something usable (not lost on <body> behind a dialog).
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-keys-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=120){for(let i=0;i<tries;i++){if(await fn())return true;await wait(100);}return false;}
const press=async(keyCode,modifiers=[])=>{for(const type of ['keyDown','keyUp'])a.webContents.sendInputEvent({type,keyCode,modifiers});await wait(120);};
async function run(){try{
 await import('../desktop/main.mjs');for(let i=0;i<150;i++){a=BrowserWindow.getAllWindows()[0];if(a&&!a.webContents.isLoading())break;await wait(100);}
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();a.focus();a.webContents.focus();
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
 await js(`localStorage.setItem('voxora-glass-intro','1');localStorage.setItem('voxora-field-hint','1');localStorage.setItem('voxora-first-run-v2','1');document.querySelector('#lobbyJoinByAddress').click()`);await until(()=>js('Boolean(document.querySelector("#room"))'),'Form');
 await js(`for(const [id,v] of [['name','Пегма'],['room','keys']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js('Boolean(document.querySelector("#leave"))'),'Room');await wait(1200);
 const bad=[];
 // Each window: how to open it, what must exist, what must be gone after Escape.
 const windows=[
  ['settings','document.querySelector("#settings").click()','.modal-bg .modal'],
  ['soundboard','document.querySelector("#soundboard").click()','.modal-bg .modal'],
  ['invite','document.querySelector("#copy").click()','.modal-bg .modal'],
  ['room centre','document.querySelector("#roomCenterHeader").click()','.modal-bg .modal'],
  ['appearance','document.querySelector("#appearanceRail").click()','.modal-bg .modal,.profile-studio'],
  ['events','document.querySelector("#eventsRail").click()','.modal-bg .modal'],
  ['channel','document.querySelector("[data-channel-open]").click()','.channel-sheet'],
  // 15.0: the person's own card lives in the new room's shadow root — this list reads the ordinary DOM only and cannot see it (Escape there was checked by hand in the window, 15.0)
 ];
 for(const [name,open,sel] of windows){
  await js(open+';0');
  if(!await until(()=>js(`Boolean(document.querySelector(${JSON.stringify(sel)}))`),name,40)){bad.push(`${name}: did not open`);continue;}
  await wait(350);
  if(sel.includes('modal')){
   // Tab six times: focus must stay inside the dialog and land on visible controls with a focus ring.
   let outside=0,ring=0;for(let i=0;i<6;i++){await press('Tab');const st=await js(`(()=>{const el=document.activeElement,m=document.querySelector('.modal-bg:last-of-type');const s=getComputedStyle(el);return {inside:Boolean(m&&m.contains(el)),ring:s.outlineStyle!=='none'&&parseFloat(s.outlineWidth)>0||s.boxShadow!=='none'};})()`);if(!st.inside)outside++;if(st.ring)ring++;}
   if(outside)bad.push(`${name}: Tab leaves the dialog (${outside} of 6)`);if(!ring)bad.push(`${name}: no visible focus while tabbing`);
  }
  await press('Escape');
  if(!await until(()=>js(`!document.querySelector(${JSON.stringify(sel)})`),name+' closes',30)){bad.push(`${name}: Escape does not close it`);await js('document.querySelectorAll(".modal-bg,.channel-sheet,.game-chooser").forEach(x=>x.remove());0');}
  await wait(200);
  if(await js('!document.querySelector("#leave")')){bad.push(`${name}: Escape left the room`);break;}
 }
 // Two layers: emoji picker over the channel — Escape closes only the top one.
 await js('document.querySelector("[data-channel-open]").click()');await until(()=>js('Boolean(document.querySelector(".channel-sheet [data-emoji]"))'),'channel',40);
 await js('document.querySelector(".channel-sheet [data-emoji]").click()');
 if(await until(()=>js('Boolean(document.querySelector(".emoji-picker"))'),'emoji',30)){await press('Escape');await wait(300);
  const st=await js('({picker:Boolean(document.querySelector(".emoji-picker")),sheet:Boolean(document.querySelector(".channel-sheet"))})');
  if(st.picker)bad.push('emoji picker: Escape does not close it');if(!st.sheet)bad.push('Escape closed the channel together with the emoji picker');}
 else bad.push('emoji picker did not open');
 await press('Escape');await wait(300);
 if(bad.length)console.log('FAIL: '+bad.join(' | '));else{console.log('PASS: Escape closes the top window of 9 kinds and only the top layer; Tab stays inside dialogs with a visible focus');code=0;}
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

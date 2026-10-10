// Screenshots of one palette (VOXORA_THEME=neon|hearth|glass|terminal, VOXORA_SCHEME=dark|light): lobby, room with chat.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-theme-')));
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
const theme=process.env.VOXORA_THEME||'neon',scheme=process.env.VOXORA_SCHEME||'dark',tag=`${theme}-${scheme}`;
const accents={zone:'#d9a441',neon:'#ff2fb3',hearth:'#e9a15b',glass:'#ff8a5c',terminal:'#39ff7a'};
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function shot(name){await wait(700);a.webContents.invalidate();await wait(150);fs.writeFileSync(path.join(out,name),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
 await js(`localStorage.setItem('voxora-glass-intro','1');sessionStorage.setItem('voxora-termlink-boot','1');sessionStorage.setItem('voxora-pda-boot','1');localStorage.setItem('voxora-field-hint','1');localStorage.setItem('voxora-design-v1',${JSON.stringify(JSON.stringify({surface:theme,accent:accents[theme],radius:14,mode:scheme}))});location.reload()`);
 await until(()=>js(`document.documentElement.dataset.design===${JSON.stringify(theme)}&&Boolean(document.querySelector("#lobbyJoinByAddress"))`),'Themed lobby');
 await shot(`Theme-${tag}-lobby.png`);
 await js(`document.querySelector('#lobbyJoinByAddress').click()`);await until(()=>js('Boolean(document.querySelector("#room"))'),'Form');
 await js(`for(const [id,v] of [['name','Пегма'],['room','neon-city']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js('Boolean(document.querySelector("#leave"))'),'Room');
 await js('document.querySelector("#chatToggle")?.click()');await wait(500);
 await js(`(()=>{const i=document.querySelector('#chatComposer');i.value='/рулетка Cyberpunk, Outrun, Hotline Miami';i.closest('form').requestSubmit();})()`);
 await until(()=>js('Boolean(document.querySelector(".chat-roulette.is-landed"))'),'Roulette lands',80);
 await shot(`Theme-${tag}-room.png`);
 if(theme==='terminal'&&scheme==='dark'){
  // The wrist computer's round keys work: МИКР toggles the microphone, ЧАТ the chat panel.
  const mutedBefore=await js('document.querySelector("#mute").classList.contains("danger")');
  await js('document.querySelector("#vxWristKeys [data-wrist=mic]").click()');await wait(400);
  if(mutedBefore===await js('document.querySelector("#mute").classList.contains("danger")'))throw Error('Wrist МИКР key did not toggle the microphone');
  await js('document.querySelector("#vxWristKeys [data-wrist=mic]").click()');await wait(300);
  const chatBefore=await js('document.querySelector("#chatToggle").classList.contains("active")');
  await js('document.querySelector("#vxWristKeys [data-wrist=chat]").click()');await wait(400);
  if(chatBefore===await js('document.querySelector("#chatToggle").classList.contains("active")'))throw Error('Wrist ЧАТ key did not toggle the chat');
  await js('document.querySelector("#vxWristKeys [data-wrist=chat]").click()');await wait(300);
  console.log('WRIST keys work');
 }
 if(process.env.VOXORA_DEBUG_OVERFLOW)console.log('OVER',await js(`(()=>{const app=document.querySelector('#app').getBoundingClientRect();const seen=[];for(const e of document.querySelectorAll('#app *')){const r=e.getBoundingClientRect();if(r.height>0&&r.bottom>app.bottom+2&&!e.closest('[hidden]')){const s=getComputedStyle(e);if(!seen.some(x=>e.parentElement&&x.el===e.parentElement))seen.push({el:e,t:(e.id?'#'+e.id:'')+'.'+String(e.className).split(' ').slice(0,2).join('.')+' b'+Math.round(r.bottom)+' h'+s.height+' mh'+s.minHeight+' pos'+s.position});}}return 'app'+JSON.stringify([app.top,app.height,innerHeight,getComputedStyle(document.querySelector('#app')).height,getComputedStyle(document.querySelector('#app')).top])+' | '+seen.slice(0,12).map(x=>x.t).join(' || ')})()`));
 if(process.env.VOXORA_THEME_DIALOGS){
  const esc=async()=>{for(let i=0;i<2;i++){for(const type of ['keyDown','keyUp'])a.webContents.sendInputEvent({type,keyCode:'Escape'});await wait(150);}await js('document.querySelectorAll(".modal-bg,.profile-studio").forEach(m=>m.closest(".modal-bg")?.remove())');await wait(200);};
  for(const [name,code] of [['settings','document.querySelector("#settings").click()'],['studio','document.querySelector("#appearanceRail")?.click()'],['center','document.querySelector("#roomCenterHeader").click()'],['sound','document.querySelector("#soundboard").click()'],['emoji','(()=>{const b=document.querySelector("[data-chat-emoji]");if(!b||!b.getClientRects().length)document.querySelector("#chatToggle")?.click();setTimeout(()=>document.querySelector("[data-chat-emoji]").click(),400);})()'],['palette','null']]){
   await esc();if(name==='palette'){a.webContents.sendInputEvent({type:'keyDown',keyCode:'K',modifiers:['control']});a.webContents.sendInputEvent({type:'keyUp',keyCode:'K',modifiers:['control']});}else await js(code);
   await wait(700);await shot(`Theme-${tag}-dlg-${name}.png`);}
 }
 console.log('PASS: theme screenshots '+tag);code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

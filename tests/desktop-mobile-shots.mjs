// Phone-sized review (390×844, touch UA not needed): lobby, cards, room, chat, emoji, games, dialogs.
// Also asserts that nothing scrolls horizontally on any of these screens.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-mobile-')));
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
const W=390,H=844;
// VOXORA_MOBILE_THEME=light|terminal|zone|olive|… repeats the review in another look; screenshots get a suffix.
const THEME=process.env.VOXORA_MOBILE_THEME||'',SUFFIX=THEME?'-'+THEME:'';let a,b,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=(w,s)=>w.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
const overflow=[];
async function shot(name,w=a){name=name.replace('.png',SUFFIX+'.png');await wait(500);w.webContents.invalidate();await wait(150);fs.writeFileSync(path.join(out,name),(await w.webContents.capturePage(undefined,{stayHidden:true})).toPNG());
  const wide=await js(w,`(()=>{const d=document.documentElement;const over=d.scrollWidth-d.clientWidth;const bad=[...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.right>innerWidth+2&&getComputedStyle(e).position!=='fixed'&&!e.closest('[class*=scroll],.emoji-picker-tabs,.vox-chat-list,.andu-channels,.andu-members,.server-presence-panel')}).slice(0,4).map(e=>e.className?.baseVal??e.className);return {over,bad}})()`);
  if(wide.over>2)overflow.push(`${name}: page ${wide.over}px wider (${wide.bad.join(' | ')})`);
  console.log('SHOT',name,wide.over>2?'OVERFLOW '+wide.over:'ok',wide.bad.length?wide.bad.join(' | '):'');}
function phone(w){w.webContents.enableDeviceEmulation({screenPosition:'mobile',screenSize:{width:W,height:H},viewSize:{width:W,height:H},viewPosition:{x:0,y:0},deviceScaleFactor:1,scale:1});}
async function join(w,name,room){await until(()=>js(w,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby '+name);
 await js(w,`localStorage.setItem('voxora-field-hint','1');navigator.mediaDevices.getUserMedia=async()=>{const c=new AudioContext();await c.resume();return c.createMediaStreamDestination().stream;};document.querySelector('#lobbyJoinByAddress').click();`);await until(()=>js(w,'Boolean(document.querySelector("#room"))'),'Form');
 await js(w,`for(const [id,v] of [['name',${JSON.stringify(name)}],['room',${JSON.stringify(room)}]]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);await until(()=>js(w,'Boolean(document.querySelector("#leave"))'),'Room '+name);}
const close=async()=>{for(let i=0;i<2;i++){for(const type of ['keyDown','keyUp'])a.webContents.sendInputEvent({type,keyCode:'Escape'});await wait(150);}await js(a,'document.querySelectorAll(".modal-bg").forEach(m=>m.remove())');await wait(200);};
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(W,H);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();phone(a);
 const origin=new URL(a.webContents.getURL()).origin;
 b=new BrowserWindow({show:false,width:900,height:700,webPreferences:{partition:'qa-mobile-b',backgroundThrottling:false}});b.setOpacity(0);b.setSkipTaskbar(true);b.showInactive();await b.loadURL(origin+'/');
 await join(b,'Андуча','kino-vecher');
 if(THEME){await until(()=>js(a,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');const design=THEME==='light'?{surface:'glass',accent:'#ff8a5c',radius:18,mode:'light'}:{surface:THEME,accent:'#ff8a5c',radius:6,mode:'dark'};
  await js(a,`localStorage.setItem('voxora-glass-intro','1');sessionStorage.setItem('voxora-termlink-boot','1');localStorage.setItem('voxora-design-v1',${JSON.stringify(JSON.stringify(design))});location.reload()`);await wait(1500);phone(a);await wait(300);}
 await until(()=>js(a,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');await wait(800);
 await shot('Mob-lobby.png');
 await until(()=>js(a,'Boolean(document.querySelector(".directory-room"))'),'Room card in lobby',200);await js(a,'document.querySelector(".directory-room").scrollIntoView({block:"center"})');await shot('Mob-lobby-cards.png');
 await js(a,'document.querySelector("#lobbyJoinByAddress").click()');await until(()=>js(a,'Boolean(document.querySelector("#room"))'),'Form');await shot('Mob-connect-form.png');
 await js(a,'document.querySelector("#lobbyConnectNav")?.click()');await wait(300);
 await join(a,'Пегма','kino-vecher');await until(()=>js(a,'(document.querySelector(".r15-shell")?.shadowRoot.querySelectorAll("[data-r15-person]").length||0)===2'),'Both on field');
 await shot('Mob-room.png');
 await js(a,'document.querySelector("#chatToggle")?.click()');await wait(600);
 await js(a,`(()=>{const i=document.querySelector('#chatComposer');i.value='/рулетка CS2, Dota 2, Minecraft';i.closest('form').requestSubmit();})()`);await until(()=>js(a,'Boolean(document.querySelector(".chat-roulette.is-landed"))'),'Roulette on phone',80);
 await shot('Mob-chat.png');
 await js(a,'document.querySelector("[data-chat-poll]").click()');await wait(400);await shot('Mob-poll-form.png');await js(a,'document.querySelector("[data-poll-cancel]")?.click()');
 await js(a,'document.querySelector("[data-chat-emoji]")?.click()');await until(()=>js(a,'document.querySelectorAll(".emoji-picker-grid [data-emoji]").length>10'),'Emoji');await shot('Mob-emoji.png');
 await close();await js(a,'if(document.querySelector(".andu-shell.chat-panel-open"))document.querySelector("#chatToggle")?.click()');await wait(400);
 await js(a,'document.querySelector("#roomCenterHeader")?.click()');await wait(500);await shot('Mob-room-center.png');await close();
 await js(a,'document.querySelector("#settings")?.click()');await wait(600);await shot('Mob-settings.png');await close();
 await js(a,'document.querySelector("#soundboard")?.click()');await wait(600);await shot('Mob-soundboard.png');await close();
 // 15.0: the games are gone — no chooser and no table to photograph
 await js(a,'document.querySelector(".field-avatar.field-self")?.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true}));document.querySelector(".field-avatar.field-self")?.dispatchEvent(new PointerEvent("pointerup",{bubbles:true}))');await wait(500);await shot('Mob-self-sheet.png');
 console.log('OVERFLOWS',overflow.length?'\n'+overflow.join('\n'):'none');
 assert.equal(overflow.length,0,'No horizontal overflow on phone screens');
 console.log('PASS: phone screens captured without horizontal overflow');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

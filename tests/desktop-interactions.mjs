// Lobby live preview (who is inside, who speaks now), create-room live card, catalogue that
// cannot hang, shortcut hints, right-click on an avatar, drop zones with feedback, live mic
// level in settings — with real clients and real input.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-ix-')));
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,b,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=(w,s)=>w.webContents.executeJavaScript(/\bawait\b/.test(s)?`(async()=>{${s}})()`:s,true).catch(e=>{throw Error('Script failed: '+s.slice(0,160)+' '+e.message);});
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
// A voice that really speaks: an oscillator through the normal microphone path.
const voice=gain=>`navigator.mediaDevices.getUserMedia=async()=>{const c=new AudioContext();await c.resume();const o=c.createOscillator(),g=c.createGain(),d=c.createMediaStreamDestination();o.frequency.value=220;g.gain.value=${gain};o.connect(g).connect(d);o.start();window.qaGain=g;return d.stream;};`;
async function join(w,name,room,gain=0){await until(()=>js(w,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby '+name);
 await js(w,`localStorage.setItem('voxora-field-hint','1');${voice(gain)}document.querySelector('#lobbyJoinByAddress').click();`);await until(()=>js(w,'Boolean(document.querySelector("#room"))'),'Form');
 await js(w,`for(const [id,v] of [['name',${JSON.stringify(name)}],['room',${JSON.stringify(room)}]]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);await until(()=>js(w,'Boolean(document.querySelector("#leave"))'),'Room '+name);}
async function point(w,expr,type='mouseMove'){const r=await js(w,`(()=>{const e=${expr};if(!e)return null;const b=e.getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2];})()`);assert(r,'Target: '+expr);
 if(type==='mouseMove')w.webContents.sendInputEvent({type,x:Math.round(r[0]),y:Math.round(r[1])});
 else{w.webContents.sendInputEvent({type:'mouseMove',x:Math.round(r[0]),y:Math.round(r[1])});await wait(80);for(const t of ['mouseDown','mouseUp'])w.webContents.sendInputEvent({type:t,x:Math.round(r[0]),y:Math.round(r[1]),button:type,clickCount:1});}
 await wait(120);}
async function shot(w,name){await wait(250);w.webContents.invalidate();await wait(120);fs.writeFileSync(path.join(out,name),(await w.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 const origin=new URL(a.webContents.getURL()).origin;
 b=new BrowserWindow({show:false,width:1000,height:760,webPreferences:{partition:'qa-ix-b',backgroundThrottling:false}});b.setOpacity(0);b.setSkipTaskbar(true);b.showInactive();await b.loadURL(origin+'/');
 await join(b,'Андуча','ix-qa',.25);
 // 1. The catalogue cannot hang: a server that does not answer ends in a clear error with retry.
 a.webContents.session.webRequest.onBeforeRequest({urls:['*://*/api/rooms*']},(d,cb)=>setTimeout(()=>cb({}),7000));
 a.webContents.reload();await until(()=>js(a,'Boolean(document.querySelector(".directory-skeleton"))'),'Loading');
 await until(()=>js(a,`(document.querySelector('#serverRoomDirectory')?.textContent||'').includes('Сервер не ответил')`),'Timeout becomes a clear error',120);
 a.webContents.session.webRequest.onBeforeRequest(null);
 await js(a,'document.querySelector("[data-directory-retry]").click()');
 await until(()=>js(a,'Boolean(document.querySelector("[data-directory-room]"))'),'Retry loads rooms');
 // 2. Live preview on hover: who is inside and that they speak now.
 await until(()=>js(b,'Boolean(document.querySelector(".field-person.is-self .avatar-stage"))'),'B in room');
 await point(a,`document.querySelector('[data-directory-room="ix-qa"]')`);
 await until(()=>js(a,`(document.querySelector('.room-preview')?.textContent||'').includes('Андуча')`),'Preview with people');
 await until(()=>js(a,`Boolean(document.querySelector('.room-preview .room-preview-live.is-live'))&&Boolean(document.querySelector('.room-preview-person.is-speaking'))`),'Preview says who speaks now',80);
 assert.equal(await js(a,'getComputedStyle(document.querySelector(".room-preview")).pointerEvents'),'none','Preview never blocks clicks');
 await shot(a,'StageD-lobby-preview.png');
 await js(b,'window.qaGain.gain.value=0');
 await until(()=>js(a,`Boolean(document.querySelector('.room-preview'))&&!document.querySelector('.room-preview-person.is-speaking')`),'Preview is live (silence shows up)',80);
 a.webContents.sendInputEvent({type:'mouseMove',x:5,y:5});
 await until(()=>js(a,'!document.querySelector(".room-preview")'),'Preview closes when the pointer leaves',20);
 // 3. Create room: a live card of how it will look.
 await js(a,'document.querySelector("#newRoomRail").click()');await until(()=>js(a,'Boolean(document.querySelector(".create-room-preview"))'),'Create preview');
 await js(a,`const t=document.querySelector('#newRoomTitle');t.value='Вечерний созвон';t.dispatchEvent(new Event('input',{bubbles:true}));const p=document.querySelector('#password');p.value='x';p.dispatchEvent(new Event('input',{bubbles:true}));`);
 assert.match(await js(a,'document.querySelector(".create-room-preview-card").textContent'),/Вечерний созвон.*#.*🔒 0 \/ \d/s,'Card follows the form');
 await shot(a,'StageD-create-preview.png');
 await js(a,'document.querySelector("#closeLobbyConnect")?.click()');
 // Joining by address right after cancelling a creation must not reuse its hidden password.
 // 4. In a room: shortcut hint, right click on an avatar, live mic level in settings.
 await join(a,'Пегма','ix-qa',.25);
 await point(a,'document.querySelector("#mute")');
 await until(()=>js(a,`!document.querySelector('.shortcut-tip').hidden&&document.querySelector('.shortcut-tip kbd')?.textContent==='M'`),'Shortcut hint for the mic');
 await shot(a,'StageD-shortcut-hint.png');
 await point(a,`[...document.querySelectorAll('.field-person')].find(e=>e.textContent.includes('Андуча'))?.querySelector('.field-avatar')`,'right');
 await until(()=>js(a,`Boolean(document.querySelector('.field-pop:not([hidden])'))&&document.querySelector('.field-pop header b')?.textContent.includes('Андуча')`),'Right click opens avatar actions');
 a.webContents.sendInputEvent({type:'keyDown',keyCode:'Escape'});a.webContents.sendInputEvent({type:'keyUp',keyCode:'Escape'});await wait(200);
 await js(a,'document.querySelector("#settings").click()');await until(()=>js(a,'Boolean(document.querySelector("#micLevelFill"))'),'Settings');
 const levels=[];for(let i=0;i<6;i++){levels.push(await js(a,'parseFloat(document.querySelector("#micLevelFill").style.width)||0'));await wait(150);}
 assert(levels.some(v=>v>3),'Mic level moves in settings: '+levels.join(','));
 await js(a,'window.qaGain.gain.value=0');await wait(900);
 assert((await js(a,'parseFloat(document.querySelector("#micLevelFill").style.width)||0'))<Math.max(...levels),'Mic level falls in silence');
 await js(a,'document.querySelector(".settings-modal-v55 #closeModal")?.click()');
 // 5. Drop zones: right file = invitation, wrong file = a clear refusal, drop = the avatar.
 await js(a,'document.querySelector("#appearance")?.click()||document.querySelector("#appearanceRail")?.click()');
 await until(()=>js(a,'Boolean(document.querySelector(".studio-hero"))'),'Studio');
 const drag=await js(a,`const hero=document.querySelector('.studio-hero');const png=await (await fetch('/icon-192.png')).blob();
  const good=new DataTransfer();good.items.add(new File([png],'me.png',{type:'image/png'}));const bad=new DataTransfer();bad.items.add(new File(['x'],'notes.txt',{type:'text/plain'}));
  hero.dispatchEvent(new DragEvent('dragenter',{dataTransfer:bad,bubbles:true,cancelable:true}));const refused=hero.classList.contains('drop-bad')&&hero.dataset.dropHint;
  hero.dispatchEvent(new DragEvent('dragleave',{dataTransfer:bad,bubbles:true}));
  hero.dispatchEvent(new DragEvent('dragenter',{dataTransfer:good,bubbles:true,cancelable:true}));const invited=hero.classList.contains('drop-ready')&&hero.dataset.dropHint;
  hero.dispatchEvent(new DragEvent('drop',{dataTransfer:good,bubbles:true,cancelable:true}));const cleared=!hero.classList.contains('drop-ready');
  return {refused,invited,cleared};`);
 assert(drag.refused&&/картинка/.test(drag.refused),'Wrong file refused up front: '+JSON.stringify(drag));
 assert(drag.invited&&/аватаром/.test(drag.invited)&&drag.cleared,'Right file invited and accepted: '+JSON.stringify(drag));
 await until(()=>js(a,`[...document.querySelectorAll('.voxora-toast')].some(t=>t.textContent.includes('Фото готово'))`),'Dropped photo processed');
 console.log('PASS: catalogue timeout → clear error → retry; hover preview with people and live speaking state (updates, never blocks clicks, closes); create-room live card; shortcut hint M; right-click avatar actions; live mic level in settings; drop zones refuse wrong files and accept images');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

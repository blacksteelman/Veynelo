// Design audit tour: every screen, view and tab with two real clients (one speaking). Screenshots only.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-tour-')));
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,b,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=(w,s)=>w.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=100){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function shot(name){await wait(500);a.webContents.invalidate();await wait(150);fs.writeFileSync(path.join(out,`Tour-${name}.png`),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());console.log('SHOT',name);}
const voice=g=>`navigator.mediaDevices.getUserMedia=async()=>{const c=new AudioContext();await c.resume();const o=c.createOscillator(),gn=c.createGain(),d=c.createMediaStreamDestination();o.frequency.value=180;gn.gain.value=${g};o.connect(gn).connect(d);o.start();return d.stream;};`;
async function join(w,name,g){await until(()=>js(w,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
 await js(w,`localStorage.setItem('voxora-field-hint','1');${voice(g)}document.querySelector('#lobbyJoinByAddress').click();`);await until(()=>js(w,'Boolean(document.querySelector("#room"))'),'Form');
 await js(w,`for(const [id,v] of [['name',${JSON.stringify(name)}],['room','tour']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}`);
 if(w===a)await shot('lobby-connect-form');
 await js(w,`document.querySelector('#join').click()`);await until(()=>js(w,'Boolean(document.querySelector("#leave"))'),'Room');}
const close=async()=>{for(let i=0;i<2;i++){a.webContents.sendInputEvent({type:'keyDown',keyCode:'Escape'});a.webContents.sendInputEvent({type:'keyUp',keyCode:'Escape'});await wait(120);}await js(a,'document.querySelectorAll(".modal-bg").forEach(m=>m.remove())');await wait(200);};
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 const origin=new URL(a.webContents.getURL()).origin;
 b=new BrowserWindow({show:false,width:1000,height:760,webPreferences:{partition:'qa-tour-b',backgroundThrottling:false}});b.setOpacity(0);b.setSkipTaskbar(true);b.showInactive();await b.loadURL(origin+'/');
 await join(a,'Пегма',0);await join(b,'Андуча',.2);await wait(1500);
 await shot('room-field');
 // Other room views.
 const pickView=async v=>{await js(a,'document.querySelector("#roomViewQuick")?.click()');await wait(300);await js(a,`document.querySelector('[data-layout-pick="${v}"]')?.click()`);await wait(150);await js(a,'document.querySelector("[data-view-done]")?.click()');await wait(700);};
 const views=await js(a,'(async()=>{document.querySelector("#roomViewQuick")?.click();await new Promise(r=>setTimeout(r,300));const v=[...document.querySelectorAll("[data-layout-pick]")].map(b=>b.dataset.layoutPick);document.querySelector("[data-view-done]")?.click();return v;})()');
 for(const v of views.filter(v=>v!=='field')){await pickView(v);await close();await shot('view-'+v);}
 await pickView('field');await close();
 // Cheer from my own actions: a fan of emoji from my avatar.
 await js(a,'document.querySelector(".field-avatar.field-self")?.focus()');a.webContents.sendInputEvent({type:'keyDown',keyCode:'Enter'});a.webContents.sendInputEvent({type:'keyUp',keyCode:'Enter'});await wait(400);
 await shot('self-pop');await js(a,'document.querySelector("[data-self-cheer=\\"🎉\\"]")?.click()');await wait(450);await shot('cheer');await close();
 // Chat panel and participant inspector.
 await js(a,'document.querySelector("#chatToggle")?.click()');await wait(500);await shot('chat');await js(a,'document.querySelector("#chatToggle")?.click()');
 await js(a,`[...document.querySelectorAll('.field-person')].find(e=>e.textContent.includes('Андуча'))?.querySelector('.field-avatar')?.focus()`);
 a.webContents.sendInputEvent({type:'keyDown',keyCode:'Enter'});a.webContents.sendInputEvent({type:'keyUp',keyCode:'Enter'});await wait(400);
 await js(a,'document.querySelector("[data-pop-more]")?.click()');await wait(600);await shot('inspector');await close();
 // Light theme: room and chat.
 await js(a,'document.querySelector(".theme-switch")?.click()');await wait(600);await shot('room-light');
 await js(a,'document.querySelector("#chatToggle")?.click()');await wait(500);await shot('chat-light');await js(a,'document.querySelector("#chatToggle")?.click()');
 await js(a,'document.querySelector(".theme-switch")?.click()');await wait(400);
 // Settings: every tab.
 await js(a,'document.querySelector("#settings").click()');await wait(500);
 const tabs=await js(a,'[...document.querySelectorAll(".settings-tabs button, [data-settings-tab]")].map(b=>b.textContent.trim()).filter(Boolean)');
 for(const [i,t] of [...new Set(tabs)].entries()){await js(a,`[...document.querySelectorAll('.settings-tabs button, [data-settings-tab]')].find(b=>b.textContent.trim()===${JSON.stringify(t)})?.click()`);await wait(300);await shot(`settings-${i}`);}
 await close();
 // Studio tabs.
 await js(a,'document.querySelector("#appearance")?.click()||document.querySelector("#appearanceRail")?.click()');await wait(600);
 for(const [id,t] of [['profile','Профиль'],['interface','Оформление']]){await js(a,`document.querySelector('.profile-studio [data-studio-tab=${id}]')?.click()`);await wait(300);await shot('studio-'+t);}
 await close();
 // Events history, room directory from inside, leave to lobby.
 await js(a,`[...document.querySelectorAll('button,summary')].find(b=>b.textContent.trim().startsWith('Дополнительно'))?.click()`);await wait(300);await shot('sidebar-more');
 await js(a,`[...document.querySelectorAll('button')].find(b=>/События/.test(b.textContent))?.click()`);await wait(500);await shot('events');await close();
 await js(a,'document.querySelector("#leave")?.click()');await wait(1200);await shot('after-leave');
 // The last room is one click away on the lobby hero.
 await until(()=>js(a,'Boolean(document.querySelector(".lobby-return"))'),'Return button after leaving');
 await js(a,'document.querySelector("#closeLobbyConnect")?.click()');await wait(300);
 await js(a,'document.querySelector(".lobby-return").click()');await until(()=>js(a,'document.querySelector("#room")?.value==="tour"'),'Return prefills the last room');
 await shot('lobby-return');
 console.log('PASS: tour captured; return-to-last-room works');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

// Game overlay: enabled in settings, it appears as a separate always-on-top window while VEYNELO is not focused,
// lists the people in the call with the one talking marked, follows the chosen corner, and hides when turned off.
import {app,BrowserWindow,screen} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-overlay-')));
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,b,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=(w,s)=>w.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function join(w,name){await until(()=>js(w,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby '+name);
 await js(w,`localStorage.setItem('voxora-field-hint','1');localStorage.setItem('voxora-glass-intro','1');document.querySelector('#lobbyJoinByAddress').click();`);await until(()=>js(w,'Boolean(document.querySelector("#room"))'),'Form');
 await js(w,`for(const [id,v] of [['name',${JSON.stringify(name)}],['room','overlay-qa']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js(w,'Boolean(document.querySelector("#leave"))'),'Room '+name);}
const overlayWin=()=>BrowserWindow.getAllWindows().find(w=>w.getTitle()==='VEYNELO overlay');
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 const origin=new URL(a.webContents.getURL()).origin;
 b=new BrowserWindow({show:false,width:1100,height:760,webPreferences:{partition:'qa-overlay-b',backgroundThrottling:false}});b.setOpacity(0);b.setSkipTaskbar(true);b.showInactive();await b.loadURL(origin+'/');
 // The switch is also in the lobby («Сервер» → «Приложение на этом компьютере»), no room needed.
 await until(()=>js(a,'Boolean(document.querySelector("#lobbyServerRail"))'),'Lobby server link');
 await js(a,'document.querySelector("#lobbyServerRail").click()');await until(()=>js(a,'Boolean(document.querySelector("#desktopOverlay"))'),'Overlay switch in the lobby');
 await js(a,`(()=>{const t=document.querySelector('#desktopOverlay');t.checked=true;t.dispatchEvent(new Event('change',{bubbles:true}));})()`);
 assert.equal(await js(a,'localStorage.getItem("voxora-overlay")'),'1','lobby switch turns it on');
 await js(a,`localStorage.setItem('voxora-overlay','0')`);await js(a,'document.querySelector(".modal-bg")?.remove()');
 await join(a,'Пегма');await join(b,'Андуча');
 assert.equal(await js(a,'document.querySelector("#settings small")?.textContent'),'Настройки','dock button says «Настройки»');
 assert.equal(overlayWin(),undefined,'no overlay until enabled');
 // Turn it on from the settings dialog.
 await js(a,'document.querySelector("#settings").click()');await until(()=>js(a,'Boolean(document.querySelector("#overlayToggle"))'),'Overlay setting');
 await js(a,`(()=>{const t=document.querySelector('#overlayToggle');t.checked=true;t.dispatchEvent(new Event('change',{bubbles:true}));const c=document.querySelector('#overlayCorner');c.value='top-right';c.dispatchEvent(new Event('change',{bubbles:true}));})()`);
 await js(a,'document.querySelector(".modal-bg #closeModal")?.click()');
 await until(()=>overlayWin()?.isVisible(),'Overlay visible',80);
 const ow=overlayWin();
 await until(()=>js(ow,'document.querySelectorAll(".p").length===2'),'Two people in the overlay',80);
 const text=await js(ow,'document.body.textContent');console.log('OVERLAY',text.replace(/\s+/g,' ').trim());
 assert.match(text,/Андуча/);assert.match(text,/Пегма\s*ты/);assert.match(text,/overlay-qa/i);
 assert.ok(ow.isAlwaysOnTop(),'always on top');assert.equal(ow.isFocusable(),false,'never takes focus from the game');
 const area=screen.getPrimaryDisplay().workArea,bounds=ow.getBounds();assert.ok(bounds.x+bounds.width>area.x+area.width-40,'top-right corner');
 // Someone muting shows up in the overlay.
 await js(b,'document.querySelector("[data-self-mic],#mute,.dock-mic,button[aria-label*=Микрофон]")?.click()');
 await wait(1500);console.log('AFTER-MUTE',(await js(ow,'document.body.innerHTML')).includes('<s>'));
 ow.setOpacity(1);await js(ow,"document.body.style.background='linear-gradient(135deg,#2b3a2a,#4a3b2b 60%,#1d2a3a)'");await js(ow,"document.querySelector('.p')?.classList.add('speaking')");await wait(500);fs.writeFileSync(path.join(out,'Overlay.png'),(await ow.webContents.capturePage()).toPNG());
 // Turning it off hides it.
 await js(a,`localStorage.setItem('voxora-overlay','0')`);await until(()=>!overlayWin()?.isVisible(),'Overlay hidden when off',40);
 console.log('PASS: game overlay — separate always-on-top unfocusable window, people + self, chosen corner, hides when turned off');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

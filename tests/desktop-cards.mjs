// Glass room cards in the lobby: two people talk in one room, a third window looks at the directory.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-cards-')));
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,b,c,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=(w,s)=>w.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function join(w,name,room){await until(()=>js(w,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby '+name);
 await js(w,`localStorage.setItem('voxora-field-hint','1');navigator.mediaDevices.getUserMedia=async()=>{const c=new AudioContext();await c.resume();return c.createMediaStreamDestination().stream;};document.querySelector('#lobbyJoinByAddress').click();`);await until(()=>js(w,'Boolean(document.querySelector("#room"))'),'Form');
 await js(w,`for(const [id,v] of [['name',${JSON.stringify(name)}],['room',${JSON.stringify(room)}]]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);await until(()=>js(w,'Boolean(document.querySelector("#leave"))'),'Room '+name);}
async function shot(w,name){await wait(500);w.webContents.invalidate();await wait(150);fs.writeFileSync(path.join(out,name),(await w.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
function win(origin,part,w=1000,h=760){const x=new BrowserWindow({show:false,width:w,height:h,webPreferences:{partition:part,backgroundThrottling:false}});x.setOpacity(0);x.setSkipTaskbar(true);x.showInactive();return x.loadURL(origin+'/').then(()=>x);}
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 const origin=new URL(a.webContents.getURL()).origin;b=await win(origin,'qa-cards-b');c=await win(origin,'qa-cards-c');
 await join(b,'Андуча','kino-vecher');await join(c,'Мирон','kino-vecher');
 await until(()=>js(a,'Boolean(document.querySelector(".directory-glass-foot .directory-talk-pill:not(.is-quiet)"))'),'Card with talkers',200);
 const pill=await js(a,'document.querySelector(".directory-talk-pill").textContent');console.log('PILL',pill);assert.match(pill,/2 говорят/);
 assert.equal(await js(a,'document.querySelectorAll(".directory-stack i").length'),2,'Two initials');
 await shot(a,'Cards-glass.png');
 await js(a,'document.querySelector(".theme-switch")?.click()');await until(()=>js(a,'document.documentElement.dataset.colorScheme==="light"'),'Light');await shot(a,'Cards-glass-light.png');
 console.log('PASS: glass room cards');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

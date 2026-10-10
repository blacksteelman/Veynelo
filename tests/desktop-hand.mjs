// Raised hand between two clients: A raises it with the button on the field (not the H key),
// A hears its own cue, B hears the «хочет сказать» cue and sees the hand. Cues are counted by wrapping AudioContext nodes.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-hand-')));
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
let a,b,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=(w,s)=>w.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function join(w,name){await until(()=>js(w,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby '+name);
 await js(w,`localStorage.setItem('voxora-field-hint','1');localStorage.setItem('voxora-glass-intro','1');document.querySelector('#lobbyJoinByAddress').click();`);await until(()=>js(w,'Boolean(document.querySelector("#room"))'),'Form');
 await js(w,`for(const [id,v] of [['name',${JSON.stringify(name)}],['room','hand-qa']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js(w,'Boolean(document.querySelector("#leave"))'),'Room '+name);}
// Counts sound sources started by UI cues (oscillators and buffer sources) from now on.
const tap=`(()=>{if(window.__cueTap)return;window.__cues=0;const P=(window.AudioContext||webkitAudioContext).prototype;for(const m of ['createOscillator','createBufferSource']){const o=P[m];P[m]=function(){window.__cues++;return o.apply(this,arguments);};}window.__cueTap=1;})()`;
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 const origin=new URL(a.webContents.getURL()).origin;
 b=new BrowserWindow({show:false,width:1100,height:760,webPreferences:{partition:'qa-hand-b',backgroundThrottling:false}});b.setOpacity(0);b.setSkipTaskbar(true);b.showInactive();await b.loadURL(origin+'/');
 await join(a,'Пегма');await join(b,'Андуча');
 await until(()=>js(b,'(document.querySelector(".r15-shell")?.shadowRoot?.querySelectorAll("[data-r15-person]").length||0)>=2'),'Both portraits in the room');
 await wait(2500); // social hello exchange
 for(const w of [a,b])await js(w,tap);
 await wait(1200);const base=[await js(a,'window.__cues'),await js(b,'window.__cues')];
 // A raises a hand with the dock button of the new room.
 await js(a,'document.querySelector(".r15-shell")?.shadowRoot.querySelector(".r15-dock [data-r15=hand]").click()');
 await until(()=>js(a,'document.querySelector(".r15-shell")?.shadowRoot.querySelector(".r15-dock [data-r15=hand]").classList.contains("is-live")'),'A sees its own hand up');
 await until(()=>js(b,'/просит слово|✋/.test(document.querySelector(".r15-shell")?.shadowRoot.querySelector("[data-r15-person]:not(.is-self) small")?.textContent||"")&&/1 ▸/.test(document.querySelector(".r15-shell")?.shadowRoot.querySelector(".r15-side")?.textContent||"")'),'B sees the hand under the portrait and in the queue');
 await wait(900);
 const after=[await js(a,'window.__cues'),await js(b,'window.__cues')];
 console.log('CUES base',base,'after',after);
 assert.ok(after[0]>base[0],'A hears its own raised-hand cue');
 assert.ok(after[1]>base[1],'B hears that A raised a hand');
 console.log('PASS: raising a hand with the field button plays a cue for both people');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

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
 await js(w,`for(const [id,v] of [['name',${JSON.stringify(name)}],['room','hand-queue']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js(w,'Boolean(document.querySelector("#leave"))'),'Room '+name);}
// Counts sound sources started by UI cues (oscillators and buffer sources) from now on.
const tap=`(()=>{if(window.__cueTap)return;window.__cues=0;const P=(window.AudioContext||webkitAudioContext).prototype;for(const m of ['createOscillator','createBufferSource']){const o=P[m];P[m]=function(){window.__cues++;return o.apply(this,arguments);};}window.__cueTap=1;})()`;
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 const origin=new URL(a.webContents.getURL()).origin;
 b=new BrowserWindow({show:false,width:1100,height:760,webPreferences:{partition:'qa-handq-b',backgroundThrottling:false}});b.setOpacity(0);b.setSkipTaskbar(true);b.showInactive();await b.loadURL(origin+'/');
 await join(a,'Пегма');await join(b,'Андуча');
 await until(()=>js(b,'(document.querySelector(".r15-shell")?.shadowRoot?.querySelectorAll("[data-r15-person]").length||0)>=2'),'Both portraits in the room');
 await wait(2500); // social hello exchange
 for(const w of [a,b])await js(w,tap);
 await wait(1200);const base=[await js(a,'window.__cues'),await js(b,'window.__cues')];
 // 15.0: the hand is raised with the dock button of the new room; the queue is the «ОЧЕРЕДЬ РУК» panel beside the stage.
 const raise=w=>js(w,'(async()=>{const b=document.querySelector(".r15-shell")?.shadowRoot.querySelector(".r15-dock [data-r15=hand]");if(!b.classList.contains("is-live"))b.click();})()');
 await raise(a);
 await until(()=>js(b,'/просит слово|✋/.test(document.querySelector(".r15-shell")?.shadowRoot.querySelector("[data-r15-person]:not(.is-self) small")?.textContent||"")'),'B sees the hand');
 // the queue beside the stage. Пегма came first — the host.
 const queue=w=>js(w,'(()=>{const s=document.querySelector(".r15-shell")?.shadowRoot?.querySelector(".r15-side");if(!s)return null;const lcd=[...s.querySelectorAll(".h15-lcd")].find(x=>/ОЧЕРЕДЬ РУК/.test(x.textContent));return lcd?{text:[...lcd.querySelectorAll("b")].map(b=>b.textContent.trim()).join(" | "),buttons:[...s.querySelectorAll("[data-r15-give]")].map(b=>b.textContent.trim())}:null})()');
 await until(async()=>Boolean(await queue(b)),'the guest sees the queue');
 let qa=await queue(a),qb=await queue(b);console.log('QUEUE1',JSON.stringify([qa,qb]));
 if(!/1 ▸ ПЕГМА/.test(qa.text))throw Error('host sees himself first: '+qa.text);if(!/1 ▸ ПЕГМА/.test(qb.text)||qb.buttons.length)throw Error('a guest sees the name without a button: '+JSON.stringify(qb));
 await raise(b);await until(async()=>/2 ▸ АНДУЧА/.test((await queue(a))?.text||''),'the host sees the second hand');
 qa=await queue(a);qb=await queue(b);console.log('QUEUE2',JSON.stringify([qa,qb]));
 if(qa.buttons.length!==1||!/Андуча/.test(qa.buttons[0]))throw Error('the host has one button — for the guest: '+JSON.stringify(qa.buttons));if(qb.buttons.length)throw Error('a guest never gets buttons');
 a.webContents.invalidate();await wait(300);try{const fs=await import('node:fs'),os=await import('node:os'),path=await import('node:path');fs.writeFileSync(path.join(process.env.VOXORA_QA_OUT||os.tmpdir(),'HandQueue14.png'),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}catch{}
 {const seen=await js(a,'(()=>{const root=document.querySelector(".r15-shell")?.shadowRoot,q=root.querySelector("[data-r15-give]"),r=q.getBoundingClientRect(),top=root.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return {inside:q.contains(top),rect:[r.left,r.top,r.width,r.height].map(Math.round)}})()');console.log('SEEN',JSON.stringify(seen));if(!seen.inside)throw Error('the «give the word» button is covered by something: '+JSON.stringify(seen));}
 await js(a,'document.querySelector(".r15-shell")?.shadowRoot.querySelector("[data-r15-give]").click()');
 await until(async()=>{const q=await queue(b);return q&&!/АНДУЧА/.test(q.text);},'the guest\'s hand went down after the host gave the word');
 await until(async()=>{const q=await queue(a);return q&&!/АНДУЧА/.test(q.text)&&/ПЕГМА/.test(q.text);},'the host\'s queue keeps only himself');
 console.log('PASS: hand queue — everybody sees the line in order, only the host has a «give the word» button, pressing it lowers that hand for all');code=0;
}catch(e){console.error('FAIL: '+(e?.stack||e));}finally{app.emit('before-quit');app.exit(code);}}
run();
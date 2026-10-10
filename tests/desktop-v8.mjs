// VEYNELO 8.0 between two real clients: a picture pasted into chat, the owner pins it, a poll with votes,
// and «Смотреть вместе» reaching the other client with the same state.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-v8-')));
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,b,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=(w,s)=>w.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function join(w,name){await until(()=>js(w,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby '+name);
 await js(w,`localStorage.setItem('voxora-field-hint','1');document.querySelector('#lobbyJoinByAddress').click();`);await until(()=>js(w,'Boolean(document.querySelector("#room"))'),'Form');
 await js(w,`for(const [id,v] of [['name',${JSON.stringify(name)}],['room','v8-qa']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);await until(()=>js(w,'Boolean(document.querySelector("#leave"))'),'Room '+name);}
async function shot(w,name){await wait(600);w.webContents.invalidate();await wait(150);fs.writeFileSync(path.join(out,name),(await w.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 const origin=new URL(a.webContents.getURL()).origin;
 b=new BrowserWindow({show:false,width:1100,height:760,webPreferences:{partition:'qa-v8-b',backgroundThrottling:false}});b.setOpacity(0);b.setSkipTaskbar(true);b.showInactive();await b.loadURL(origin+'/');
 await join(a,'Пегма');await join(b,'Андуча');
 for(const w of [a,b])await js(w,'document.querySelector("#chatToggle")?.click()');await wait(700);
 // 1. A pastes a picture (a real paste event with an image file).
 await js(a,`(async()=>{const c=document.createElement('canvas');c.width=640;c.height=400;const g=c.getContext('2d');const gr=g.createLinearGradient(0,0,640,400);gr.addColorStop(0,'#ff8a5c');gr.addColorStop(1,'#7c5cff');g.fillStyle=gr;g.fillRect(0,0,640,400);g.fillStyle='#fff';g.font='bold 64px sans-serif';g.fillText('VEYNELO 8.0',120,220);
   const blob=await new Promise(r=>c.toBlob(r,'image/png'));const file=new File([blob],'shot.png',{type:'image/png'});const dt=new DataTransfer();dt.items.add(file);
   const i=document.querySelector('#chatComposer');i.value='Смотрите, скриншот';i.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));})()`);
 // 12.0: a pasted file waits in the tray under the composer and goes with the message on Enter.
 await until(()=>js(a,'Boolean(document.querySelector("#chatAttachments .attach-chip.is-ready"))'),'the pasted picture is uploaded and waits in the tray',150);
 await js(a,'document.querySelector("#chatForm").requestSubmit()');
 await until(()=>js(b,'[...document.querySelectorAll(".chat-gallery-item img")].some(i=>i.complete&&i.naturalWidth>100)'),'B sees the picture',150);
 assert.match(await js(b,'document.querySelector(".chat-gallery").closest(".vox-chat-message").textContent'),/Смотрите, скриншот/,'Text travels with the picture');
 assert.equal(await js(a,'document.querySelector("#chatAttachments").hidden'),true,'the tray is empty after sending');
 // 2. A (owner) pins it; B sees the pinned bar.
 await js(a,'document.querySelector(".vox-chat-message:last-child [data-chat-pin]")?.click()');
 await until(()=>js(b,'Boolean(document.querySelector("#chatPinnedBar .chat-pinned"))'),'B sees the pinned message');
 // 3. B creates a poll, A votes.
 await js(b,'document.querySelector("[data-chat-poll]").click()');await until(()=>js(b,'Boolean(document.querySelector(".chat-poll-composer"))'),'Poll form');
 await js(b,`(()=>{const f=document.querySelector('.chat-poll-composer');f.q.value='Во что играем?';f.o1.value='Теннис';f.o2.value='Футбол';f.o3.value='Кино';f.requestSubmit();})()`);
 await until(()=>js(a,'Boolean(document.querySelector(".chat-poll-option"))'),'A sees the poll');
 await js(a,'document.querySelectorAll(".chat-poll-option")[1].click()');
 await until(()=>js(b,'document.querySelectorAll(".chat-poll-option")[1]?.textContent.includes("100%")'),'Vote counted on B');
 await shot(b,'V8-chat.png');
 // Poll with a tie → «крутить рулетку» spins among the leaders.
 await js(b,'document.querySelectorAll(".chat-poll-option")[0].click()');await wait(700);
 const before=await js(a,'document.querySelectorAll(".chat-roulette").length');
 await js(a,'document.querySelector("[data-poll-spin]").click()');
 await until(()=>js(a,`document.querySelectorAll(".chat-roulette").length>${before}`),'Poll spins a roulette');
 const opts=await js(a,'[...document.querySelectorAll(".chat-roulette")].at(-1).querySelectorAll(".roulette-list li").length');console.log('POLL-SPIN options',opts);assert.equal(opts,2,'Tie of two leaders');
 await until(()=>js(a,'document.querySelectorAll(".chat-roulette.is-spinning").length===0'),'Poll roulette landed',80);
 // 3b. Roulette by command: both clients land on the same winner.
 await js(b,`(()=>{const i=document.querySelector("#chatComposer");i.value="/рулетка CS2, Dota 2, Minecraft, Valorant";i.closest("form").requestSubmit();})()`);
 await until(()=>js(a,'Boolean(document.querySelector(".chat-roulette.is-spinning"))'),'A sees the reel spinning');
 await wait(1200);a.webContents.invalidate();await wait(100);fs.writeFileSync(path.join(out,'V8-roulette-spin.png'),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());
 await until(()=>js(a,'Boolean(document.querySelector(".chat-roulette.is-landed"))'),'Reel lands',100);
 const winA=await js(a,'document.querySelector(".chat-roulette .roulette-result b").textContent'),winB=await js(b,'document.querySelector(".chat-roulette .roulette-result b").textContent');
 console.log('ROULETTE',winA,winB);assert.equal(winA,winB,'Same winner for everyone');
 await shot(a,'V8-roulette.png');
 // 4. Watch together: A starts a (direct) video; B gets the same player and state.
 await js(a,'document.querySelector("#watchTogetherButton").click()');await until(()=>js(a,'Boolean(document.querySelector(".watch-start"))'),'Watch form');
 await js(a,`(()=>{const f=document.querySelector('.watch-start');f.url.value=location.origin+'/no-such-video.webm';f.requestSubmit();})()`);
 await until(()=>js(b,'Boolean(document.querySelector(".watch-together video"))'),'B gets the shared player');
 assert.match(await js(b,'document.querySelector(".watch-together [data-watch-by]").textContent'),/Пегма/);
 await shot(b,'V8-watch.png');
 await js(b,'document.querySelector(".watch-together [data-watch-stop]").click()');
 await until(()=>js(a,'!document.querySelector(".watch-together")'),'Stop reaches A');
 console.log('PASS: picture paste → both see it; owner pin; poll votes; watch together start/stop synced');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

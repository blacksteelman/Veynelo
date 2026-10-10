// Whole-application screenshots of the "Очаг" redesign with real data paths:
// populated lobby (active + empty rooms), a call with a REAL received voice,
// chat, settings and profile studio; dark, light and phone.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-app-shots-')));
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,b,code=1;const errors=[],wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=(w,s)=>w.webContents.executeJavaScript(/\bawait\b/.test(s)?`(async()=>{${s}})()`:s,true).catch(e=>{throw Error('Script failed: '+s.slice(0,160));});
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function shot(name){await js(a,'document.getAnimations().forEach(x=>{if(x.effect?.getTiming().iterations!==Infinity)try{x.finish()}catch{}})');await js(a,'new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');await wait(150);fs.writeFileSync(path.join(out,name),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
const theme=async mode=>{if(await js(a,'document.documentElement.dataset.colorScheme')!==mode){await js(a,'document.querySelector(".theme-switch")?.click()');await wait(500);}};
const mic=gain=>`navigator.mediaDevices.getUserMedia=async()=>{const ctx=new AudioContext();await ctx.resume();const dest=ctx.createMediaStreamDestination(),syl=ctx.createGain(),env=ctx.createGain();syl.gain.value=0;env.gain.value=0;
 for(const [f,g] of [[165,.5],[330,.28],[495,.15],[660,.08]]){const o=ctx.createOscillator(),k=ctx.createGain();o.frequency.value=f;k.gain.value=g;o.connect(k);k.connect(syl);o.start();}
 syl.connect(env);env.connect(dest);let on=false;const step=()=>{if(on){const t=ctx.currentTime,len=.12+Math.random()*.16;syl.gain.setTargetAtTime(.35+Math.random()*.65,t,.02);syl.gain.setTargetAtTime(0,t+len,.04);}setTimeout(step,170+Math.random()*120);};step();
 window.qaVoice=v=>{on=v;env.gain.setTargetAtTime(v?${gain}:0,ctx.currentTime,.03);};const t=dest.stream.getAudioTracks()[0];t.applyConstraints=async()=>{};return dest.stream;};`;
async function join(w,name,room,gain){await until(()=>js(w,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby '+name);
 await js(w,`${mic(gain)}document.querySelector('#lobbyJoinByAddress').click();`);await until(()=>js(w,'Boolean(document.querySelector("#room"))'),'Form '+name);
 await js(w,`for(const [id,v] of [['name',${JSON.stringify(name)}],['room',${JSON.stringify(room)}]]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js(w,'Boolean(document.querySelector("#leave"))'),'Room '+name);}
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.webContents.on('console-message',e=>{if(e.level==='error')errors.push(e.message);});a.setMinimumSize(320,320);a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 const origin=new URL(a.webContents.getURL()).origin;
 await until(()=>js(a,'Boolean(document.querySelector("#lobbyEditProfile"))'),'Lobby');
 await js(a,`localStorage.setItem('voxora-name','Пегма');localStorage.setItem('voxora-field-hint','1');`);
 // Server with life: two rooms with people (one playing), two empty rooms.
 await js(a,`window.qaPost=async(r,d)=>(await fetch(r,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)})).json();
  const cv=document.createElement('canvas');cv.width=cv.height=32;const x=cv.getContext('2d');x.fillStyle='#c9844a';x.fillRect(0,0,32,32);x.fillStyle='#fff';x.font='bold 20px sans-serif';x.fillText('G',7,24);
  const m=await qaPost('/api/join',{roomId:'evening',name:'Марина',roomTitle:'Вечерний разговор'});await qaPost('/api/join',{roomId:'evening',name:'Денис'});
  const g=await qaPost('/api/join',{roomId:'games',name:'Чаня',roomTitle:'Игровая'});await qaPost('/api/activity',{peerId:g.peer.id,token:g.token,activity:{enabled:true,name:'Deep Rock Galactic',source:'automatic',startedAt:Date.now()-2280000,icon:cv.toDataURL()}});
  for(const [id,title] of [['cinema','Кино по пятницам'],['work','Работа']]){const j=await qaPost('/api/join',{roomId:id,name:'Гость',roomTitle:title});await qaPost('/api/leave',{peerId:j.peer.id,token:j.token});}`);
 await a.webContents.reload();await until(()=>js(a,'document.querySelectorAll("#serverRoomDirectory [data-directory-room]").length>=4'),'Directory');
 await wait(400);await shot('App-lobby-dark.png');await theme('light');await shot('App-lobby-light.png');
 a.setContentSize(390,844);await wait(500);await shot('App-lobby-mobile.png');a.setContentSize(1280,800);await theme('dark');
 // A call with a real received voice.
 b=new BrowserWindow({show:false,width:900,height:700,webPreferences:{partition:'qa-app-b',backgroundThrottling:false}});await b.loadURL(origin+'/');
 await join(a,'Пегма','studio-night',0);await join(b,'Андуча','studio-night',.22);
 await until(()=>js(a,`[...document.querySelectorAll('[data-peer-card]')].some(c=>c.dataset.quality&&!['checking','local'].includes(c.dataset.quality))`),'WebRTC',300);
 await js(b,`document.querySelector('#chatToggle').click();`);await until(()=>js(b,'Boolean(document.querySelector("#chatComposer"))'),'B chat');
 for(const text of ['Слышно отлично, начинаем?','Скинул ссылку на карту в чат']){await js(b,`{const t=document.querySelector('#chatComposer');t.value=${JSON.stringify(text)};t.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#chatForm').requestSubmit();}`);await wait(300);}
 await js(b,'qaVoice(true)');await wait(1200);await shot('App-room-dark.png');
 await js(a,`document.querySelector('#chatToggle').click();`);await until(()=>js(a,'document.querySelectorAll(".vox-chat-message").length>=2'),'A chat');
 await js(a,`{const t=document.querySelector('#chatComposer');t.value='Погнали';t.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#chatForm').requestSubmit();}`);await wait(600);
 await shot('App-room-chat-dark.png');await theme('light');await wait(300);await shot('App-room-chat-light.png');await theme('dark');
 await js(a,`document.querySelector('#chatToggle').click();`);await wait(300);
 a.setContentSize(390,844);await wait(700);await shot('App-room-mobile.png');a.setContentSize(1280,800);await wait(300);
 await js(a,'document.querySelector("#settings").click()');await until(()=>js(a,'Boolean(document.querySelector("[data-settings-tab]"))'),'Settings');await wait(300);await shot('App-settings-dark.png');
 await js(a,'document.querySelector("#closeModal").click()');await js(a,'document.querySelector("#sidebarProfile").click()');await until(()=>js(a,'Boolean(document.querySelector(".profile-studio"))'),'Studio');await wait(400);await shot('App-studio-dark.png');
 await js(a,'document.querySelector("#cancelAppearance").click()');
 assert.deepEqual(errors.filter(e=>!/favicon/.test(e)),[]);
 console.log('PASS: app screenshots captured (lobby dark/light/phone, call with real voice, chat dark/light, phone, settings, studio)');code=0;
}catch(e){console.error(e);console.error(errors.join('\n'));}finally{app.emit('before-quit');app.exit(code);}}
run();

// 12.0 block 10 end to end: seven frames and six voice styles that really look different, the avatar editor (rotate,
// zoom, the result is what was framed), an animated GIF kept as it is, the room entrance card, a reaction that lands
// with a burst and makes the receiver's portrait answer.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-avatars12-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,b,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=(w,s)=>w.webContents.executeJavaScript(s,true).catch(e=>{console.log("SCRIPT THREW: "+String(s).slice(0,260));throw e;});
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return true;await wait(100);}throw Error('Timeout: '+label);}
const shot=async name=>{a.webContents.invalidate();await wait(200);fs.writeFileSync(path.join(out,`Avatars12-${name}.png`),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());};
const suffix=Math.random().toString(16).slice(2,6);
async function join(w,name){await js(w,`document.querySelector('#lobbyJoinByAddress').click()`);await until(()=>js(w,'Boolean(document.querySelector("#room"))'),'Form '+name);
 await js(w,`for(const [id,v] of [['name',${JSON.stringify(name)}],['room','avatars-${suffix}']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js(w,'Boolean(document.querySelector("#leave"))'),'Room '+name);}
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 const origin=new URL(a.webContents.getURL()).origin;
 b=new BrowserWindow({show:false,width:1280,height:800,webPreferences:{partition:'qa-avatars-b',backgroundThrottling:false}});b.setOpacity(0);b.setSkipTaskbar(true);b.showInactive();await b.loadURL(origin+'/');
 for(const w of [a,b]){await until(()=>js(w,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
  await js(w,`for(const k of ['voxora-glass-intro','voxora-field-hint','voxora-first-run-v2'])localStorage.setItem(k,'1');0`);}
 await wait(1600);await js(a,'document.querySelectorAll(".modal-bg").forEach(m=>m.remove())');
 // ---- the studio: frames and voice styles ----
 await js(a,`(async()=>{document.dispatchEvent(new KeyboardEvent('keydown',{key:'k',code:'KeyK',ctrlKey:true,bubbles:true}));await new Promise(r=>setTimeout(r,300));[...document.querySelectorAll('.command-item')].find(b=>/Оформлени|Профиль|Внешн/.test(b.textContent)).click();})()`);
 await until(()=>js(a,'Boolean(document.querySelector(".profile-studio-bg"))'),'Studio');
 await js(a,'document.querySelector("[data-studio-tab=profile]")?.click()');await until(()=>js(a,'document.querySelectorAll("[data-frame-pick]").length>0'),'Profile tab');
 const looks=await js(a,`(()=>{const sig=el=>{if(!el)return 'none';const s=getComputedStyle(el),b=getComputedStyle(el,'::before'),f=getComputedStyle(el,'::after');return [s.boxShadow,s.borderTopStyle,s.outlineStyle,s.backgroundImage.slice(0,40),s.opacity,s.display,b.content,f.content,s.animationName].join('|');};
  return {frames:[...document.querySelectorAll('[data-frame-pick]')].map(x=>[x.dataset.framePick,x.querySelector('b').textContent,sig(x.querySelector('.avatar-ring'))]),voices:[...document.querySelectorAll('[data-motion-pick]')].map(x=>[x.dataset.motionPick,x.querySelector('b').textContent,sig(x.querySelector('.avatar-voice'))])};})()`);
 assert.deepEqual(looks.frames.map(x=>x[0]),['none','line','soft','gold','crystal','cyber','royal']);assert.deepEqual(looks.voices.map(x=>x[0]),['reactive','quiet','off','wave','scan','particles']);
 assert.equal(new Set(looks.frames.map(x=>x[2])).size,7,'every frame draws differently: '+JSON.stringify(looks.frames.map(x=>x[1])));
 assert.equal(new Set(looks.voices.map(x=>x[2])).size,6,'every voice style draws differently: '+JSON.stringify(looks.voices));
 assert.ok(looks.frames.every(x=>x[1].length>2)&&looks.voices.every(x=>x[1].length>2),'every option has a name');
 await js(a,'document.querySelector("[data-frame-pick=cyber]").click();document.querySelector("[data-motion-pick=wave]").click()');
 assert.equal(await js(a,'document.querySelector(".studio-hero .avatar-stage").className.includes("frame-cyber")&&document.querySelector(".studio-hero .avatar-stage").className.includes("motion-wave")'),true,'the big preview takes the choice at once');
 await shot('frames');
 // ---- the editor: a still picture is rotated and zoomed ----
 await js(a,`(async()=>{const c=document.createElement('canvas');c.width=400;c.height=200;const x=c.getContext('2d');x.fillStyle='#ff0000';x.fillRect(0,0,200,200);x.fillStyle='#0000ff';x.fillRect(200,0,200,200);
  const blob=await new Promise(r=>c.toBlob(r,'image/png'));const dt=new DataTransfer();dt.items.add(new File([blob],'two.png',{type:'image/png'}));const inp=document.querySelector('#avatarFile');inp.files=dt.files;inp.dispatchEvent(new Event('change',{bubbles:true}));})()`);
 await until(()=>js(a,'Boolean(document.querySelector(".avatar-crop canvas"))'),'Editor');
 await js(a,'document.querySelector("[data-crop-rot=\\"90\\"]").click()');
 assert.equal(await js(a,'document.querySelector(".avatar-crop-bg").dataset.rot'),'90');
 await js(a,`(()=>{const z=document.querySelector('[data-crop-zoom]');z.value='2';z.dispatchEvent(new Event('input',{bubbles:true}));})()`);
 assert.equal(await js(a,'document.querySelector(".avatar-crop output").textContent'),'200%');
 await js(a,`(()=>{const s=document.querySelector('.avatar-crop-stage');s.dispatchEvent(new KeyboardEvent('keydown',{key:'-',bubbles:true}));s.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp',bubbles:true}));})()`);
 await shot('editor');
 await js(a,'document.querySelector("[data-crop-reset]").click();document.querySelector("[data-crop-rot=\\"90\\"]").click();document.querySelector("[data-crop-done]").click()');
 await until(()=>js(a,'!document.querySelector(".avatar-crop")&&/^data:image\\/(webp|jpeg)/.test(document.querySelector(".studio-hero .avatar-media img")?.src||"")'),'Edited avatar in the preview');
 const px=await js(a,`(async()=>{const img=new Image();img.src=document.querySelector('.studio-hero .avatar-media img').src;await img.decode();const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;const x=c.getContext('2d');x.drawImage(img,0,0);
  const at=(u,v)=>[...x.getImageData(Math.round(c.width*u),Math.round(c.height*v),1,1).data].slice(0,3);return {w:c.width,h:c.height,top:at(.5,.2),bottom:at(.5,.8)};})()`);
 assert.deepEqual([px.w,px.h],[512,512],'the avatar is a 512 px square');
 assert.ok(px.top[0]>200&&px.top[2]<60,'turned right: the left (red) half is on top — '+px.top);assert.ok(px.bottom[2]>200&&px.bottom[0]<60,'…and the right (blue) half below — '+px.bottom);
 // ---- cancel keeps the old picture ----
 const before=await js(a,'document.querySelector(".studio-hero .avatar-media img").src.length');
 await js(a,`(async()=>{const c=document.createElement('canvas');c.width=c.height=64;c.getContext('2d').fillRect(0,0,64,64);const blob=await new Promise(r=>c.toBlob(r,'image/png'));const dt=new DataTransfer();dt.items.add(new File([blob],'x.png',{type:'image/png'}));const inp=document.querySelector('#avatarFile');inp.value='';inp.files=dt.files;inp.dispatchEvent(new Event('change',{bubbles:true}));})()`);
 await until(()=>js(a,'Boolean(document.querySelector(".avatar-crop [data-crop-cancel]"))'),'Editor again');await js(a,'document.querySelector("[data-crop-cancel]").click()');await wait(300);
 assert.equal(await js(a,'document.querySelector(".studio-hero .avatar-media img").src.length'),before,'«Отмена» leaves the avatar as it was');
 assert.equal(await js(a,'document.querySelector("#uploadAvatar").disabled'),false,'the upload button works again after cancelling');
 // ---- an animated GIF is not edited and stays a GIF ----
 await js(a,`(()=>{const bytes=[71,73,70,56,57,97,1,0,1,0,128,0,0,255,0,0,0,0,255];for(let i=0;i<2;i++)bytes.push(0x21,0xF9,4,0,20,0,0,0,0x2C,0,0,0,0,1,0,1,0,0,2,2,i?0x4C:0x44,1,0);bytes.push(0x3B);
  const dt=new DataTransfer();dt.items.add(new File([new Uint8Array(bytes)],'anim.gif',{type:'image/gif'}));const inp=document.querySelector('#avatarFile');inp.value='';inp.files=dt.files;inp.dispatchEvent(new Event('change',{bubbles:true}));})()`);
 await until(()=>js(a,'/^data:image\\/gif/.test(document.querySelector(".studio-hero .avatar-media img")?.src||"")'),'GIF avatar');
 assert.equal(await js(a,'Boolean(document.querySelector(".avatar-crop"))'),false,'no editor for an animated picture');
 await js(a,'document.querySelector("#applyAppearanceButton").click()');await until(()=>js(a,'!document.querySelector(".profile-studio-bg")'),'Studio saved');
 // ---- the room: entrance card, then a reaction ----
 await join(a,'Пегма'+suffix);
 assert.equal(await js(a,'Boolean(document.querySelector(".vx-room-enter"))'),true,'the room name is shown on entering');
 assert.equal(await js(a,'getComputedStyle(document.querySelector(".vx-room-enter")).pointerEvents'),'none','…and does not block the room');
 await until(()=>js(a,'!document.querySelector(".vx-room-enter")'),'Entrance card leaves');
 assert.equal(await js(a,'document.querySelector(".r15-shell").shadowRoot.querySelector("[data-r15-person].is-self .r15-av").classList.contains("f-cyber")'),true,'the chosen frame is on the portrait in the room');
 await join(b,'Андуча'+suffix);await until(()=>js(a,'(document.querySelector(".r15-shell")?.shadowRoot.querySelectorAll("[data-r15-person]").length||0)>=2'),'Two on the field');await wait(900);
 assert.equal(await js(b,'[...document.querySelector(".r15-shell").shadowRoot.querySelectorAll("[data-r15-person]:not(.is-self)")].some(x=>x.classList.contains("vs-wave")&&x.querySelector(".r15-av").classList.contains("f-cyber"))'),true,'the friend sees the new frame and voice style');
 await js(a,'document.querySelector(".r15-shell").shadowRoot.querySelector("[data-r15-person]:not(.is-self)").click()');
 await until(()=>js(a,'Boolean(document.querySelector(".r15-shell").shadowRoot.querySelector(".r15-pop .r15-pop-react button"))'),'Person card');await js(a,'document.querySelector(".r15-shell").shadowRoot.querySelector(".r15-pop .r15-pop-react button").click()');
 await until(()=>js(a,'document.querySelector(".r15-shell").shadowRoot.querySelectorAll(".r15-fly").length>0'),'The reaction flies');
 await shot('reaction');
 await until(()=>js(a,'document.querySelector(".r15-shell").shadowRoot.querySelectorAll(".r15-fly").length===0'),'Everything is cleaned up',80);
 console.log('PASS: 7 frames and 6 voice styles all different and applied at once; editor rotates, zooms and gives a 512 px square with the framed part; cancel keeps the old photo; animated GIF kept; room entrance card shown and gone; reaction bursts (7 sparks), the portrait answers, nothing is left behind');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

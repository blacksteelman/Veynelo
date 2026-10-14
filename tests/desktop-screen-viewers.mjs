// Screen share for 1, 2 and 5 viewers, six real clients over real signalling ON ONE MACHINE (loopback network —
// the numbers printed here are local and say nothing about a real internet connection or TURN).
// Checks: every viewer gets a picture; a person who enters during the share sees it within 3 s; «Экономия трафика»
// halves the picture for that viewer only and «Полное качество» brings it back; when the share stops the player
// disappears for everyone.
import {app,BrowserWindow,ipcMain} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-screen-viewers-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,code=1;const viewers=[];const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=(w,s)=>w.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=200){for(let i=0;i<tries;i++){if(await fn())return true;await wait(100);}throw Error('Timeout: '+label);}
async function shot(w,name){await wait(300);w.webContents.invalidate();await wait(150);fs.writeFileSync(path.join(out,name),(await w.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
async function join(w,name){await until(()=>js(w,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby '+name);
 await js(w,`localStorage.setItem('voxora-field-hint','1');localStorage.setItem('voxora-first-run-v2','1');document.querySelector('#lobbyJoinByAddress').click()`);await until(()=>js(w,'Boolean(document.querySelector("#room"))'),'Form '+name);
 await js(w,`for(const [id,v] of [['name',${JSON.stringify(name)}],['room','screen-viewers']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js(w,'Boolean(document.querySelector("#leave"))'),'Room '+name);}
const PICTURE='(()=>{const v=[...document.querySelectorAll("video")].find(v=>v.videoWidth>0&&v.readyState>=2);return v?{w:v.videoWidth,h:v.videoHeight}:null;})()';
const live=w=>js(w,'document.querySelector("[data-screen-live]")?.textContent||""');
async function watch(w,label,tries=300){
 await until(()=>js(w,'Boolean(document.querySelector("[data-screen-audio-status]"))'),'Player '+label,tries);await js(w,'document.querySelector("[data-screen-watch]")?.click()');
 await until(()=>js(w,`Boolean(${PICTURE})`),'Picture '+label,tries);
 return js(w,PICTURE);}
async function open(i){const w=new BrowserWindow({show:false,width:1100,height:760,webPreferences:{partition:'qa-sv-'+i,backgroundThrottling:false}});w.setOpacity(0);w.setSkipTaskbar(true);w.showInactive();
 await w.loadURL(new URL(a.webContents.getURL()).origin+'/');viewers.push(w);return w;}
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();a.webContents.setBackgroundThrottling(false);
 ipcMain.removeHandler('voxora:screen-sources');ipcMain.handle('voxora:screen-sources',()=>[{id:'screen:qa',name:'Synthetic QA screen',thumbnail:''}]);
 ipcMain.removeHandler('voxora:select-screen-source');ipcMain.handle('voxora:select-screen-source',()=>true);
 await until(()=>js(a,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby A');
 await js(a,`navigator.mediaDevices.getDisplayMedia=async()=>{const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=720;const ctx=canvas.getContext('2d');let n=0;
   setInterval(()=>{n++;ctx.fillStyle='#1b2430';ctx.fillRect(0,0,1280,720);for(let i=0;i<16;i++){ctx.fillStyle='hsl('+((i*22+n*3)%360)+' 70% 55%)';ctx.fillRect((i*83+n*7)%1280,(i*41+n*5)%720,120,80);}
     ctx.fillStyle='#fff';ctx.font='24px monospace';for(let r=0;r<14;r++)ctx.fillText('VEYNELO viewers test line '+r+' frame '+n,40,50+r*46);},1000/30);return canvas.captureStream(30);};0`);
 await join(a,'Ведущий');
 const v1=await open(1);await join(v1,'Зритель 1');
 await until(()=>js(a,'(document.querySelector(".r15-shell")?.shadowRoot.querySelectorAll("[data-r15-person]").length||0)===2'),'Two people');await wait(1500);
 // The share starts: 720p / 30, codec «Авто».
 await js(a,'document.querySelector("#shareScreen").click()');await until(()=>js(a,'Boolean(document.querySelector(".screen-options-modal [data-screen-start]"))'),'Screen dialog');
 await js(a,`(()=>{const m=document.querySelector('.screen-options-modal');const set=(sel,v)=>{const el=m.querySelector(sel);if(el&&[...el.options].some(o=>o.value===v)){el.value=v;el.dispatchEvent(new Event('change',{bubbles:true}));}};set('[data-screen-quality]','720');set('[data-screen-fps]','30');m.querySelector('[data-screen-start]').click();})()`);
 await until(()=>js(a,'Boolean(document.querySelector("[data-screen-source]"))'),'Source picker');await js(a,'document.querySelector("[data-screen-source]").click()');
 const numbers=[];
 const full=await watch(v1,'viewer 1');assert.ok(full.h>=700,'one viewer gets the full picture: '+JSON.stringify(full));
 await wait(6000);numbers.push('1 зритель: '+(await live(v1)).trim());
 // Second viewer enters during the share: picture within 3 s of being in the room.
 const late=[];
 const v2=await open(2);await join(v2,'Зритель 2');let t=Date.now();await watch(v2,'viewer 2',120);late.push(Date.now()-t);
 await wait(6000);numbers.push('2 зрителя: '+(await live(v1)).trim()+' | '+(await live(v2)).trim());
 // Three more (pauses: the server lets 20 joins a minute from one address).
 for(let i=3;i<=5;i++){await wait(2500);const w=await open(i);await join(w,'Зритель '+i);t=Date.now();await watch(w,'viewer '+i,120);late.push(Date.now()-t);}
 await wait(8000);
 const all=[];for(const w of viewers){const p=await js(w,PICTURE);assert.ok(p&&p.h>=700,'each of five viewers has the full picture: '+JSON.stringify(p));all.push((await live(w)).trim());}
 numbers.push('5 зрителей: '+all.join(' | '));
 for(const line of numbers)console.log('VIEWERS (local, one machine)',line);
 console.log('VIEWERS late join → picture, ms:',late.join(', '));
 assert.ok(Math.max(...late)<=3000,'a person who enters during the share sees the picture within 3 s: '+late.join(', ')+' ms');
 const fps=all.map(x=>+(/(\d+) к\/с/.exec(x)||[])[1]||0);// Six windows and five software encoders on one computer: the frame rate here is a limit of THIS machine (P2P mesh encodes
 // once per viewer), not a network result. The picture must keep moving for everyone; the numbers go to the report.
 assert.ok(Math.min(...fps)>=3,'five viewers still get a moving picture (local): '+fps.join(', ')+' к/с');
 const frames=()=>Promise.all(viewers.map(w=>js(w,'(()=>{const v=[...document.querySelectorAll("video")].find(v=>v.videoWidth>0&&v.readyState>=2);return v?.getVideoPlaybackQuality().totalVideoFrames||0;})()')));
 const before=await frames();await wait(2000);const after=await frames();
 assert.ok(after.every((n,i)=>n-before[i]>=6),'actual decoded frames advance for every viewer: '+after.map((n,i)=>n-before[i]).join(', '));
 await shot(viewers[0],'Screen-viewers-viewer.png');
 // «Экономия трафика»: only this viewer's picture gets smaller.
 const eco=await js(v1,'(()=>{const b=document.querySelector("[data-screen-economy]");return b?{hidden:b.hidden,text:b.textContent.trim(),pressed:b.getAttribute("aria-pressed")}:null;})()');
 assert.ok(eco&&!eco.hidden,'the viewer has the «Экономия трафика» button: '+JSON.stringify(eco));assert.equal(eco.text,'Экономия трафика');assert.equal(eco.pressed,'false');
 const presenterHas=await js(a,'(()=>{const b=document.querySelector("[data-screen-economy]");return b?b.hidden:true;})()');assert.equal(presenterHas,true,'the presenter does not get this button');
 await js(v1,'document.querySelector("[data-screen-economy]").click()');
 await until(async()=>{const p=await js(v1,PICTURE);return p&&p.h<=full.h*0.6;},'economy: half resolution for this viewer',200);
 const small=await js(v1,PICTURE),other=await js(v2,PICTURE);
 assert.ok(other.h>=700,'another viewer keeps the full picture: '+JSON.stringify(other));
 const pressed=await js(v1,'(()=>{const b=document.querySelector("[data-screen-economy]");return b.textContent.trim()+"|"+b.getAttribute("aria-pressed");})()');assert.equal(pressed,'Полное качество|true');
 await wait(4000);console.log('VIEWERS economy:',JSON.stringify(small),(await live(v1)).trim(),'| other viewer',JSON.stringify(other));
 await shot(v1,'Screen-viewers-economy.png');
 await js(v1,'document.querySelector("[data-screen-economy]").click()');
 await until(async()=>{const p=await js(v1,PICTURE);return p&&p.h>=700;},'full quality comes back',250);
 // The share stops: no player left for anyone.
 await js(a,'document.querySelector("#shareScreen").click()');await wait(700);await js(a,'document.querySelector("[data-screen-stop],#stopScreen")?.click()');
 for(const w of viewers)await until(()=>js(w,'!document.querySelector("[data-screen-live]")&&!document.querySelector("[data-screen-economy]")'),'player gone after the share stops',150);
 console.log(`PASS: screen share for 1, 2 and 5 viewers on one machine — everyone gets the picture, late join in ${Math.max(...late)} ms, «Экономия трафика» halves only that viewer's picture (${small.w}×${small.h}) and comes back, the player disappears when the share stops`);code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

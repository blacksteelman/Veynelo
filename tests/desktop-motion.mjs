// One motion language: toasts slide in/out and the stack glides, dialogs and popovers close with
// the same short fade (and are "closed" for logic at once), rooms load with placeholders and arrive
// in a cascade, the field eases in on entry. Reduced motion turns all of it off.
import {app,BrowserWindow,session} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-motion-')));
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,b,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=(w,s)=>w.webContents.executeJavaScript(/\bawait\b/.test(s)?`(async()=>{${s}})()`:s,true).catch(e=>{throw Error('Script failed: '+s.slice(0,160)+' '+e.message);});
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function join(w,name){await until(()=>js(w,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby '+name);
 await js(w,`localStorage.setItem('voxora-field-hint','1');navigator.mediaDevices.getUserMedia=async()=>{const c=new AudioContext();await c.resume();return c.createMediaStreamDestination().stream;};document.querySelector('#lobbyJoinByAddress').click();`);await until(()=>js(w,'Boolean(document.querySelector("#room"))'),'Form');
 await js(w,`for(const [id,v] of [['name',${JSON.stringify(name)}],['room','motion-qa']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);await until(()=>js(w,'Boolean(document.querySelector("#leave"))'),'Room '+name);}
async function shot(w,name){w.webContents.invalidate();await wait(120);fs.writeFileSync(path.join(out,name),(await w.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 const origin=new URL(a.webContents.getURL()).origin;
 // A room exists on the server (B is in it), so the catalogue has a card.
 b=new BrowserWindow({show:false,width:1000,height:760,webPreferences:{partition:'qa-motion-b',backgroundThrottling:false}});b.setOpacity(0);b.setSkipTaskbar(true);b.showInactive();await b.loadURL(origin+'/');await join(b,'Андуча');
 // 1. Slow catalogue: placeholders, then a cascade of cards.
 a.webContents.session.webRequest.onBeforeRequest({urls:['*://*/api/rooms*']},(details,cb)=>setTimeout(()=>cb({}),1400));
 a.webContents.reload();await until(()=>js(a,'Boolean(document.querySelector(".directory-skeleton i"))'),'Loading placeholders');
 assert.equal(await js(a,'Boolean(document.querySelector(".directory-loading .spinner"))'),false,'No spinner');
 await shot(a,'StageC-lobby-loading.png');
 await until(()=>js(a,'Boolean(document.querySelector(".directory-room"))'),'Cards arrive',80);
 const cascade=await js(a,`[...document.querySelectorAll('.directory-room')].map(e=>e.getAnimations().find(x=>x.id==='voxora-entry')?.effect.getTiming().delay??-1)`);
 assert(cascade.length>=1&&cascade.every((d,i)=>d===Math.min(i,5)*45),'Cards cascade: '+JSON.stringify(cascade));
 a.webContents.session.webRequest.onBeforeRequest(null);
 // A later refresh does not replay the cascade.
 await js(a,'document.querySelector("[data-lobby-directory-refresh]")?.click()');await wait(600);
 assert.equal(await js(a,`document.querySelectorAll('.directory-room').length>0&&[...document.querySelectorAll('.directory-room')].every(e=>!e.getAnimations().some(x=>x.id==='voxora-entry'))`),true,'Refresh does not animate again');
 // 2. Entering the room: the field eases in.
 await js(a,`window.__fieldEntry=false;new MutationObserver((_,o)=>{const f=document.querySelector('.live-field');if(f){window.__fieldEntry=f.getAnimations().some(x=>x.id==='voxora-entry')||window.__fieldEntry;requestAnimationFrame(()=>{window.__fieldEntry=window.__fieldEntry||f.getAnimations().some(x=>x.id==='voxora-entry');});o.disconnect();}}).observe(document.body,{childList:true,subtree:true})`);
 await join(a,'Пегма');
 await until(()=>js(a,'Boolean(document.querySelector(".live-field"))'),'Field');
 await until(()=>js(a,'window.__fieldEntry===true'),'Field eases in on entry',10);
 // 3. Toasts: slide in, slide out, the stack glides.
 const toast=await js(a,`const {createToastCenter}=await import('/conversation.js');const c=createToastCenter({document});
  const x=c.show('Первое'),y=c.show('Второе');const enter=x.getAnimations().length>0;
  const before=y.getBoundingClientRect().top;x.querySelector('button').click();
  const leavingNow=x.classList.contains('is-leaving')&&x.inert;await new Promise(r=>setTimeout(r,110));
  const mid=y.getBoundingClientRect().top;await new Promise(r=>setTimeout(r,300));const after=y.getBoundingClientRect().top;
  const gone=!x.isConnected;c.clear();return {enter,leavingNow,gone,before,mid,after};`);
 assert(toast.enter,'Toast slides in');assert(toast.leavingNow,'Closed toast leaves at once for logic');assert(toast.gone,'Removed after the exit');
 assert(toast.before!==toast.after&&Math.abs(toast.mid-toast.before)>0.5&&Math.abs(toast.mid-toast.after)>0.5,'Stack glides (not a jump): '+JSON.stringify(toast));
 // 4. Dialog: same close for every .modal-bg — closed for logic at once, pixels fade.
 await js(a,'document.querySelector("#copy.invite-button").click()');
 await until(()=>js(a,'Boolean(document.querySelector(".invite-modal-bg"))'),'Invite dialog');
 assert(await js(a,'document.querySelector(".invite-modal-bg .modal, .invite-modal-bg > *").getAnimations().length>0||getComputedStyle(document.querySelector(".invite-modal-bg > *")).animationName!=="none"'),'Dialog opens with motion');
 a.webContents.sendInputEvent({type:'keyDown',keyCode:'Escape'});a.webContents.sendInputEvent({type:'keyUp',keyCode:'Escape'});
 await until(()=>js(a,'!document.querySelector(".invite-modal-bg")'),'Invite closed for logic',20);
 // The fading copy carries no class/id/data/aria hook: no app selector can match it.
 const ghostCheck=`(()=>{const g=document.querySelector('.vx-ghost');if(!g)return null;const all=[g,...g.querySelectorAll('*')];return {inert:g.inert,hooks:all.some(e=>[...e.attributes].some(x=>x.name==='id'||x.name.startsWith('data-')||(x.name==='class'&&e!==g))),classes:g.className}})()`;
 const ghost=await js(a,ghostCheck);
 assert(ghost&&ghost.inert&&!ghost.hooks&&ghost.classes==='vx-ghost','Fading dialog is an inert copy without hooks: '+JSON.stringify(ghost));
 await until(()=>js(a,'!document.querySelector(".vx-ghost")'),'Fade finished',10);
 // 5. Field popover: opens like a dialog, closes with the same fade.
 await until(()=>js(a,`Boolean([...document.querySelectorAll('.field-person')].find(e=>e.textContent.includes('Андуча')))`),'B on the field');
 await js(a,`[...document.querySelectorAll('.field-person')].find(e=>e.textContent.includes('Андуча')).querySelector('.field-avatar').focus()`);
 a.webContents.sendInputEvent({type:'keyDown',keyCode:'Enter'});a.webContents.sendInputEvent({type:'keyUp',keyCode:'Enter'});
 await until(()=>js(a,'document.querySelector(".field-pop:not([hidden]):not(.is-closing)")!==null'),'Popover open');
 assert.equal(await js(a,'getComputedStyle(document.querySelector(".field-pop:not([hidden])")).animationName'),'field-pop-in','Popover opens with the dialog motion');
 await wait(250);a.webContents.sendInputEvent({type:'keyDown',keyCode:'Escape'});a.webContents.sendInputEvent({type:'keyUp',keyCode:'Escape'});
 await until(async()=>{const g=await js(a,ghostCheck);return g&&!g.hooks&&await js(a,'document.querySelectorAll(".field-pop:not([hidden])").length===0');},'Popover fades as a hook-free copy',10);
 await until(()=>js(a,'!document.querySelector(".vx-ghost")'),'Ghost removed',10);
 // 6. Reduced motion: nothing lingers.
 await js(a,`document.documentElement.dataset.motion='off'`);
 const still=await js(a,`const {createToastCenter}=await import('/conversation.js');const c=createToastCenter({document});const x=c.show('Тихо');const enter=x.getAnimations().length;x.querySelector('button').click();return {enter,gone:!x.isConnected};`);
 assert.deepEqual(still,{enter:0,gone:true},'Motion off: instant toasts');
 await js(a,'document.querySelector("#copy.invite-button").click()');await until(()=>js(a,'Boolean(document.querySelector(".invite-modal-bg"))'),'Invite again');
 a.webContents.sendInputEvent({type:'keyDown',keyCode:'Escape'});a.webContents.sendInputEvent({type:'keyUp',keyCode:'Escape'});await wait(60);
 assert.equal(await js(a,'document.querySelectorAll(".invite-modal-bg,.vx-ghost").length'),0,'Motion off: dialog gone at once');
 console.log('PASS: loading placeholders, cascade only on first load, field entry, toast in/out + gliding stack, dialogs and popovers close with one fade (logic closed at once, inert ghost), motion off = instant');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

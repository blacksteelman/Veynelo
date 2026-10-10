// 12.0 desktop app, the real shell:
// Ctrl+K from the lobby (room by name → inside the room; channel, setting, «искать в переписке»); own keys (move
// «микрофон» to another key, the old one stops working, a taken key swaps, reset); the notification centre (bell,
// history of a mention, click leads to the channel, «Прочитать всё»); a file dropped on the window lands in the
// room chat tray; the tray actions (status, leave).
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';import crypto from 'node:crypto';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-app12-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,b,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=(w,s)=>w.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return true;await wait(100);}throw Error('Timeout: '+label);}
async function shot(w,name){await wait(350);w.webContents.invalidate();await wait(150);fs.writeFileSync(path.join(out,name),(await w.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
const ready=w=>until(()=>js(w,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby',200);
const key=(w,codeName,extra={})=>js(w,`window.dispatchEvent(new KeyboardEvent('keydown',{code:${JSON.stringify(codeName)},key:${JSON.stringify(extra.key||codeName.replace(/^Key/,'').toLowerCase())},bubbles:true,cancelable:true,ctrlKey:${Boolean(extra.ctrl)}}))`);
const docKey=(w,codeName,keyName)=>js(w,`document.dispatchEvent(new KeyboardEvent('keydown',{code:${JSON.stringify(codeName)},key:${JSON.stringify(keyName||codeName)},bubbles:true,cancelable:true}))`);
const palette=async(w,text)=>{await key(w,'KeyK',{ctrl:true,key:'k'});await until(()=>js(w,'Boolean(document.querySelector("#commandSearch"))'),'palette',40);
 await js(w,`(()=>{const i=document.querySelector('#commandSearch');i.value=${JSON.stringify(text)};i.dispatchEvent(new Event('input',{bubbles:true}));})()`);await wait(120);
 return js(w,'[...document.querySelectorAll(".command-item b")].map(x=>x.textContent)');};
const muted=w=>js(w,'document.querySelector("#mute").getAttribute("aria-pressed")');
const toasts=w=>js(w,'document.querySelector(".toast-host")?.innerText||""');
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,860);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();a.webContents.setBackgroundThrottling(false);
 await ready(a);await js(a,`for(const k of ['voxora-field-hint','voxora-first-run-v2','voxora-glass-intro'])localStorage.setItem(k,'1');localStorage.setItem('voxora-seen-release','99.0');localStorage.setItem('voxora-name','Пегма');0`);
 const origin=new URL(a.webContents.getURL()).origin;
 b=new BrowserWindow({show:false,width:1000,height:760,webPreferences:{partition:'qa-app12-b',backgroundThrottling:false}});b.setOpacity(0);b.setSkipTaskbar(true);b.showInactive();await b.loadURL(origin+'/');await ready(b);
 await js(b,`for(const k of ['voxora-field-hint','voxora-first-run-v2','voxora-glass-intro'])localStorage.setItem(k,'1');document.querySelector('#lobbyJoinByAddress').click()`);await until(()=>js(b,'Boolean(document.querySelector("#room")?.getClientRects().length)'),'B form');
 await js(b,`for(const [id,v] of [['name','Андуча'],['room','kvartira']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);await until(()=>js(b,'Boolean(document.querySelector("#leave"))'),'B room');
 await new Promise(r=>{a.webContents.once('did-finish-load',r);a.webContents.reload();});await ready(a);
 await until(()=>js(a,'document.querySelectorAll("[data-directory-room]").length>=1'),'catalogue',100);
 // ---- 1. Ctrl+K from the lobby ----
 assert.ok(await js(a,'Boolean(document.querySelector(".v55-top-actions [data-notify-center]"))'),'the bell is in the lobby header');
 let items=await palette(a,'kvart');assert.ok(items[0]==='kvartira','a room is found by name from the lobby: '+items.join(' | '));
 await shot(a,'App12-palette.png');
 await docKey(a,'Enter','Enter');
 await until(()=>js(a,'Boolean(document.querySelector("#leave"))&&/kvartira/.test(document.querySelector(".room-heading-line h2")?.textContent||"")'),'Enter takes me into that room',150);
 await until(()=>js(a,'(document.querySelector(".r15-shell")?.shadowRoot.querySelectorAll("[data-r15-person]").length||0)===2'),'two people');
 items=await palette(a,'общий');assert.ok(items.includes('#общий'),'channels are in the quick switch: '+items.join(' | '));
 await js(a,'[...document.querySelectorAll(".command-item")].find(x=>x.textContent.includes("#общий")).click()');
 await until(()=>js(a,'document.querySelector(".channel-sheet")?.dataset.kind==="channel"'),'the channel opens',60);await js(a,'document.querySelector(".channel-sheet [data-close]").click()');
 items=await palette(a,'шум');assert.ok(items.some(t=>/обработка голоса/.test(t)),'settings are found by an everyday word: '+items.join(' | '));
 assert.ok(items.some(t=>/Искать «шум» в переписке/.test(t)),'…and the text search is offered');
 await docKey(a,'Escape','Escape');
 // ---- 2. own keys ----
 assert.equal(await muted(a),'false');await key(a,'KeyM');assert.equal(await muted(a),'true','M mutes by default');await key(a,'KeyM');
 items=await palette(a,'клавиши');await js(a,'[...document.querySelectorAll(".command-item")].find(x=>x.querySelector("b").textContent==="Клавиши").click()');
 await until(()=>js(a,'Boolean(document.querySelector(".keymap-dialog [data-key=mute]"))'),'keys window',60);
 await js(a,'document.querySelector(".keymap-dialog [data-key=mute]").click()');assert.match(await js(a,'document.querySelector(".keymap-dialog [data-key=mute]").textContent'),/нажми клавишу/);
 await docKey(a,'Escape','Escape');assert.ok(await js(a,'Boolean(document.querySelector(".keymap-dialog"))'),'Esc cancels waiting for a key, not the window');
 await js(a,'document.querySelector(".keymap-dialog [data-key=mute]").click()');await docKey(a,'KeyQ','q');
 assert.equal(await js(a,'document.querySelector(".keymap-dialog [data-key=mute]").textContent'),'Q');
 await js(a,'document.querySelector(".keymap-dialog [data-key=hand]").click()');await docKey(a,'KeyD','d');
 assert.deepEqual(await js(a,'[document.querySelector(".keymap-dialog [data-key=hand]").textContent,document.querySelector(".keymap-dialog [data-key=deafen]").textContent]'),['D','H'],'a taken key swaps the two actions');
 assert.match(await toasts(a),/поменялись/);
 await js(a,'document.querySelector(".keymap-dialog [data-key=settings]").click()');await docKey(a,'Tab','Tab');assert.match(await toasts(a),/занять нельзя/,'reserved keys are refused');await docKey(a,'Escape','Escape');
 await shot(a,'App12-keys.png');
 await js(a,'document.querySelector(".keymap-dialog [data-close]").click()');
 await key(a,'KeyM');assert.equal(await muted(a),'false','the old key no longer mutes');
 await key(a,'KeyQ');assert.equal(await muted(a),'true','the new key does');await key(a,'KeyQ');
 await js(a,`(()=>{const t=document.createElement('input');t.id='qaInput';document.body.append(t);t.focus();t.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyQ',key:'q',bubbles:true,cancelable:true}));t.remove();})()`);
 assert.equal(await muted(a),'false','keys do nothing while typing in a field');
 await new Promise(r=>{a.webContents.once('did-finish-load',r);a.webContents.reload();});await until(()=>js(a,'Boolean(document.querySelector("#leave"))'),'room restored after a reload',200);await wait(800);
 await key(a,'KeyQ');assert.equal(await muted(a),'true','own keys survive a restart');await key(a,'KeyQ');
 await key(a,'Slash',{key:'?'});await until(()=>js(a,'Boolean(document.querySelector(".shortcuts-modal-bg [data-keys-edit]"))'),'«?» window offers the editor',60);
 assert.ok(await js(a,'/\\bQ\\b/.test(document.querySelector(".shortcuts-modal-bg").textContent)'),'the «?» window shows the current key');
 await js(a,'document.querySelector(".shortcuts-modal-bg [data-keys-edit]").click()');await until(()=>js(a,'Boolean(document.querySelector(".keymap-dialog [data-reset]"))'),'editor from «?»',60);
 await js(a,'document.querySelector(".keymap-dialog [data-reset]").click()');assert.equal(await js(a,'document.querySelector(".keymap-dialog [data-key=mute]").textContent'),'M','reset returns the defaults');
 await js(a,'document.querySelector(".keymap-dialog [data-close]").click()');
 // ---- 3. notification centre ----
 assert.ok(await js(a,'Boolean(document.querySelector(".room-header [data-notify-center]"))'),'the bell is in the room header too');
 await js(a,`fetch('/api/channels/general/send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({memberKey:${JSON.stringify(crypto.randomBytes(32).toString('hex'))},name:'Сталкер',text:'@Пегма глянь расписание'})}).then(r=>r.status)`);
 await until(()=>js(a,'document.querySelector("[data-notify-center]").classList.contains("has-unread")&&document.querySelector("[data-notify-center] i").textContent==="1"'),'the bell counts the mention',80);
 await js(a,'document.querySelector("[data-notify-center]").click()');await until(()=>js(a,'Boolean(document.querySelector(".notify-center .notify-center-item"))'),'history panel',40);
 const hist=await js(a,'({day:document.querySelector(".notify-center h4").textContent,title:document.querySelector(".notify-center-item b").textContent,body:document.querySelector(".notify-center-item small").textContent,unread:document.querySelector(".notify-center-item").classList.contains("is-unread")})');
 assert.equal(hist.day,'Сегодня');assert.match(hist.title,/Сталкер упоминает тебя в #общий/);assert.match(hist.body,/глянь расписание/);assert.ok(hist.unread);
 await shot(a,'App12-notify-center.png');
 await js(a,'document.querySelector(".notify-center-item").click()');
 await until(()=>js(a,'document.querySelector(".channel-sheet")?.dataset.kind==="channel"&&!document.querySelector(".notify-center")'),'a click leads to the channel',80);
 assert.equal(await js(a,'document.querySelector("[data-notify-center]").classList.contains("has-unread")'),false,'…and the item is read');
 await js(a,'document.querySelector(".channel-sheet [data-close]").click()');
 // ---- 4. a file dropped on the window ----
 await js(a,`(()=>{const dt=new DataTransfer();dt.items.add(new File([new Uint8Array(2000)],'план.txt',{type:'text/plain'}));const target=document.querySelector('.live-field canvas')||document.querySelector('.room-app');target.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt}));})()`);
 await until(()=>js(a,'Boolean(document.querySelector("#chatAttachments .attach-chip"))&&Boolean(document.querySelector("#chatComposer")?.getClientRects().length)'),'a dropped file opens the room chat and waits in its tray',80);
 assert.match(await js(a,'document.querySelector("#chatAttachments .attach-chip-name").textContent'),/план\.txt/);
 await js(a,'document.querySelector("#chatAttachments [data-attach-remove]").click()');
 // ---- 6. tray actions ----
 a.webContents.send('voxora:tray-action','status:busy');
 await until(()=>js(b,'/занят|⏳/i.test(document.querySelector(".r15-shell")?.shadowRoot.querySelector("[data-r15-person]:not(.is-self)")?.outerHTML||"")'),'the status chosen in the tray reaches other people',80);
 a.webContents.send('voxora:tray-action','leave');
 await until(()=>js(a,'Boolean(document.querySelector("#lobbyJoinByAddress"))&&!document.querySelector("#leave")'),'«Выйти из комнаты» from the tray',100);
 console.log('PASS: Ctrl+K from the lobby and the room (room, channel, setting, text search); own keys (move, swap, refused, typing, restart, reset); notification centre (count, history, click, read); file dropped on the window; tray status and leave');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

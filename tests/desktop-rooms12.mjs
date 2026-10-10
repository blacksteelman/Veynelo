// 12.0 rooms and servers, real app + real server(s):
// several servers in the app (list, switch there and back, «есть новое» dot, rename, remove); room topic (header and
// lobby card), «только слушать» with «Дать слово»; room folders in the lobby (create, put a room in, fold, survive a
// reload); server events (create, seen live by another person, reminder ten minutes before); the «Отошёл» room.
import {app,BrowserWindow} from 'electron';
import {spawn} from 'node:child_process';import {once} from 'node:events';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';import {fileURLToPath} from 'node:url';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-rooms12-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';process.env.AFK_MINUTES='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
const root=fileURLToPath(new URL('../',import.meta.url));
let a,b,c,second,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=(w,s)=>w.webContents.executeJavaScript(s,true).catch(e=>{console.log("SCRIPT THREW: "+String(s).slice(0,260));throw e;});
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return true;await wait(100);}throw Error('Timeout: '+label);}
async function shot(w,name){await wait(350);w.webContents.invalidate();await wait(150);fs.writeFileSync(path.join(out,name),(await w.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
const ready=w=>until(()=>js(w,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby',200);
const quiet=w=>js(w,`for(const k of ['voxora-field-hint','voxora-first-run-v2','voxora-glass-intro'])localStorage.setItem(k,'1');localStorage.setItem('voxora-seen-release','99.0');0`);
async function join(w,name,room='rooms12'){await ready(w);await quiet(w);await js(w,`document.querySelector('#lobbyJoinByAddress').click()`);await until(()=>js(w,'Boolean(document.querySelector("#room")?.getClientRects().length)'),'Form '+name);
 await js(w,`for(const [id,v] of [['name',${JSON.stringify(name)}],['room',${JSON.stringify(room)}]]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js(w,'Boolean(document.querySelector("#leave"))'),'Room '+name);}
const toasts=w=>js(w,'document.querySelector(".toast-host")?.innerText||""');
const openServers=async w=>{await js(w,'document.querySelector("#lobbyServer").click()');await until(()=>js(w,'Boolean(document.querySelector("#desktopServerList .desktop-server-row"))'),'server list',80);};
const rows=w=>js(w,'[...document.querySelectorAll("#desktopServerList .desktop-server-row")].map(r=>({name:r.querySelector(".desktop-server-row-text b")?.textContent||"",active:r.classList.contains("is-active"),unread:Boolean(r.querySelector(".desktop-server-row-icon i")),go:Boolean(r.querySelector("[data-server-go]"))}))');
async function run(){try{
 // A second real server for the «несколько серверов» part.
 const port=31000+Math.floor(Math.random()*2000),remote=`http://127.0.0.1:${port}`,data=fs.mkdtempSync(path.join(os.tmpdir(),'voxora-second-'));
 second=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,ELECTRON_RUN_AS_NODE:'1',PORT:String(port),HOST:'127.0.0.1',BUILTIN_STUN:'0',DATA_DIR:data,AFK_MINUTES:'0'},stdio:'ignore',windowsHide:true});
 for(let n=0;n<120;n++){try{if((await fetch(remote+'/api/health')).ok)break;}catch{}await wait(100);}
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,860);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();a.webContents.setBackgroundThrottling(false);
 await ready(a);await quiet(a);const local=new URL(a.webContents.getURL()).origin;
 // ---- 1. several servers ----
 await openServers(a);let list=await rows(a);
 assert.equal(list.length,1,'only the local core at first');assert.ok(list[0].active&&!list[0].go);
 assert.match(await js(a,'document.querySelector(".desktop-server-list-note")?.textContent||""'),/появится в этом списке/);
 const result=await js(a,`window.voxoraDesktop.connectToServer(${JSON.stringify(remote)})`);assert.equal(result.ok,true,JSON.stringify(result));
 await until(()=>a.webContents.getURL().startsWith(remote)&&!a.webContents.isLoading(),'the app switches to the second server',150);
 await ready(a);await quiet(a);await openServers(a);list=await rows(a);
 assert.equal(list.length,2,'the second server is remembered');assert.ok(list[1].active&&list[0].go,'the second server is the active one; the local core offers «Перейти»: '+JSON.stringify(list));
 await shot(a,'Rooms12-servers.png');
 await js(a,'document.querySelector("#desktopServerList [data-server-local] [data-server-go]").click()');
 await until(()=>a.webContents.getURL().startsWith(local)&&!a.webContents.isLoading(),'back to the local core in one click',150);
 await ready(a);
 // someone writes in a channel of the server I am not on → a dot next to it
 await wait(1200);
 const sent=await fetch(remote+'/api/channels/general/send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({memberKey:'ab'.repeat(32),name:'Андуча',text:'заходите'})});assert.equal(sent.status,200);
 await wait(10500);   // the list is refreshed at most once in ten seconds
 await openServers(a);list=await rows(a);
 assert.ok(list[1].unread&&!list[1].active,'a dot marks the server with new channel messages: '+JSON.stringify(list));
 await js(a,'document.querySelector("#desktopServerList .desktop-server-row:not([data-server-local]) [data-server-rename]").click()');
 await js(a,`(()=>{const i=document.querySelector('.desktop-server-rename input');i.value='Сервер друзей';i.closest('form').requestSubmit();})()`);
 await until(async()=>(await rows(a))[1]?.name==='Сервер друзей','renamed',60);
 await js(a,'document.querySelector("#desktopServerList .desktop-server-row:not([data-server-local]) [data-server-remove]").click()');
 await until(async()=>(await rows(a)).length===1,'removed from the list',60);
 await js(a,'document.querySelector("#closeDesktopServer").click()');
 // ---- 2. room topic and «только слушать» ----
 const open=async part=>{const w=new BrowserWindow({show:false,width:1280,height:860,webPreferences:{partition:part,backgroundThrottling:false}});w.setOpacity(0);w.setSkipTaskbar(true);w.showInactive();await w.loadURL(local+'/');return w;};
 b=await open('qa-r12-b');c=await open('qa-r12-c');await ready(c);await quiet(c);
 await join(a,'Пегма');
 await js(a,'document.querySelector("#settings").click()');await until(()=>js(a,'Boolean(document.querySelector(".settings-modal-v55 [data-settings-tab=room]"))'),'owner settings');
 await js(a,'document.querySelector(".settings-modal-v55 [data-settings-tab=room]").click()');
 await js(a,`(()=>{const i=document.querySelector('#roomTopicInput');i.value='Смотрим «Дюну» в 20:00';document.querySelector('#saveRoomTopic').click();})()`);
 await until(()=>js(a,'document.querySelector("#roomTopicLine")?.textContent==="Смотрим «Дюну» в 20:00"&&!document.querySelector("#roomTopicLine").hidden'),'topic under the room title',60);
 await js(a,`(()=>{const c=document.querySelector('#roomListenOnly');c.checked=true;c.dispatchEvent(new Event('change',{bubbles:true}));})()`);await wait(500);
 await js(a,'document.querySelector(".settings-modal-v55 #closeModal").click()');
 await js(c,'document.querySelector("[data-lobby-directory-refresh]").click()');
 await until(()=>js(c,'document.querySelector("[data-directory-room] .directory-topic")?.textContent==="Смотрим «Дюну» в 20:00"'),'topic on the lobby card',80);
 await join(b,'Андуча');await wait(1200);
 await until(async()=>/сначала слушают/.test(await toasts(b)),'the newcomer is told why the microphone is off',60);
 assert.equal(await js(b,'document.querySelector("#mute").getAttribute("aria-pressed")'),'true','a newcomer of a «только слушать» room starts with the microphone off');
 await js(b,'document.querySelector("#mute").click()');await wait(500);
 assert.equal(await js(b,'document.querySelector("#mute").getAttribute("aria-pressed")'),'true','pressing the microphone button does not un-mute a listener');
 // (that the server keeps a listener muted whatever the app sends is proved in tests/rooms-server.mjs)
 const state=async()=>{const r=await fetch(local+'/api/rooms');return (await r.json()).rooms.find(x=>x.id==='rooms12');};
 assert.equal((await state()).people.find(p=>p.name==='Андуча').speaking,false);
 // the owner gives the word from the person's card on the field
 await js(a,`(()=>{const root=document.querySelector('.r15-shell').shadowRoot;if(!root.querySelector('.r15-pop [data-r15-pop=word]'))root.querySelector('[data-r15-person]:not(.is-self)').click();})()`);
 await until(()=>js(a,'Boolean(document.querySelector(".r15-shell").shadowRoot.querySelector(".r15-pop [data-r15-pop=word]"))'),'«Дать слово» in the card',60);
 assert.match(await js(a,'document.querySelector(".r15-shell").shadowRoot.querySelector(".r15-pop [data-r15-pop=word]").textContent'),/Дать слово/);await shot(a,'Rooms12-give-word.png');
 await js(a,'document.querySelector(".r15-shell").shadowRoot.querySelector(".r15-pop [data-r15-pop=word]").click()');
 await until(async()=>/дали слово/.test(await toasts(b)),'the listener is told he may speak',60);
 await js(b,'document.querySelector("#mute").click()');
 await until(()=>js(b,'document.querySelector("#mute").getAttribute("aria-pressed")==="false"'),'with the word given the microphone button works',40);
 await js(a,`(()=>{const root=document.querySelector('.r15-shell').shadowRoot;if(!root.querySelector('.r15-pop [data-r15-pop=word]'))root.querySelector('[data-r15-person]:not(.is-self)').click();})()`);
 await until(()=>js(a,'/Забрать слово/.test(document.querySelector(".r15-shell").shadowRoot.querySelector(".r15-pop [data-r15-pop=word]")?.textContent||"")'),'the button now takes the word back',60);
 await js(a,'document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');
 // ---- 3. folders in the lobby (window C) ----
 await js(c,`fetch('/api/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({roomId:'r12-empty',roomTitle:'Тихая',name:'Сеятель'})}).then(r=>r.json()).then(d=>fetch('/api/leave',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({peerId:d.peer.id,token:d.token})}))`);
 await wait(500);await js(c,'document.querySelector("[data-lobby-directory-refresh]").click()');await until(()=>js(c,'document.querySelectorAll("[data-directory-room]").length>=2'),'two rooms in the catalogue',80);
 await js(c,'document.querySelector("[data-lobby-folder-new]").click()');await until(()=>js(c,'Boolean(document.querySelector(".folder-menu input"))'),'folder name field',40);
 await js(c,`(()=>{const i=document.querySelector('.folder-menu input');i.value='Кино и игры';i.closest('form').requestSubmit();})()`);
 await until(()=>js(c,'document.querySelector(".directory-folder .directory-folder-toggle b")?.textContent==="Кино и игры"'),'the folder appears in the list',60);
 assert.match(await js(c,'document.querySelector(".directory-folder-empty")?.textContent||""'),/Перетащи сюда/);
 await js(c,'[...document.querySelectorAll("[data-directory-room]")].find(x=>x.textContent.includes("rooms12")||x.querySelector(".directory-topic")).querySelector("[data-directory-folder]").click()');
 await until(()=>js(c,'Boolean(document.querySelector(".folder-menu [data-folder-pick]"))'),'folder menu of a room',40);
 await js(c,'document.querySelector(".folder-menu [data-folder-pick]").click()');
 await until(()=>js(c,'document.querySelectorAll(".directory-folder [data-directory-room]").length===1'),'the room moves into the folder',60);
 assert.equal(await js(c,'document.querySelectorAll("[data-folder-out] [data-directory-room]").length'),1,'…and leaves the common list (the other room stays there)');
 assert.ok(await js(c,'Boolean(document.querySelector("#lobbyJoinByAddress"))&&!document.querySelector("#leave")'),'picking a folder does not open the room');
 await shot(c,'Rooms12-folders.png');
 await js(c,'document.querySelector("[data-folder-toggle]").click()');
 await until(()=>js(c,'document.querySelector("[data-folder-toggle]").getAttribute("aria-expanded")==="false"&&document.querySelectorAll(".directory-folder [data-directory-room]").length===0'),'the folder folds',40);
 await new Promise(r=>{c.webContents.once('did-finish-load',r);c.webContents.reload();});await ready(c);
 await until(()=>js(c,'document.querySelector(".directory-folder .directory-folder-toggle b")?.textContent==="Кино и игры"&&document.querySelector("[data-folder-toggle]").getAttribute("aria-expanded")==="false"'),'folder and its folded state survive a reload',100);
 await js(c,'document.querySelector("[data-folder-toggle]").click()');
 // drag the second room onto the folder
 await js(c,`(()=>{const card=document.querySelector('[data-folder-out] [data-directory-room]'),zone=document.querySelector('[data-folder]'),dt=new DataTransfer();card.dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer:dt}));zone.dispatchEvent(new DragEvent('dragover',{bubbles:true,cancelable:true,dataTransfer:dt}));zone.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt}));})()`);
 await until(()=>js(c,'document.querySelectorAll(".directory-folder [data-directory-room]").length===2'),'a dragged room lands in the folder',60);
 await js(c,'document.querySelector("[data-folder-delete]").click()');
 await until(()=>js(c,'!document.querySelector(".directory-folder")&&document.querySelectorAll("[data-directory-room]").length>=2'),'removing a folder keeps its rooms',60);
 // ---- 4. server events ----
 await js(c,`localStorage.setItem('voxora-name','Сталкер');0`);
 await js(c,'document.querySelector("[data-channels-nav] [data-schedule-open]").click()');await until(()=>js(c,'Boolean(document.querySelector(".schedule-dialog [data-new]"))'),'events window',60);
 await js(c,'document.querySelector(".schedule-dialog [data-new]").click()');
 const at=Date.now()+600000+4000,localValue=(d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}T${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`)(new Date(at+60000));
 await until(()=>js(c,'document.querySelector(".schedule-form select").options.length>=2'),'rooms offered for the event',60);
 // (datetime-local has minute precision; the reminder part below creates its event through the same API with seconds)
 await js(c,`(()=>{const f=document.querySelector('.schedule-form');f.elements.title.value='Кино по пятницам';f.elements.at.value=${JSON.stringify(localValue)};f.elements.room.value='rooms12';f.elements.note.value='берите попкорн';f.requestSubmit();})()`);
 await until(()=>js(c,'document.querySelectorAll(".schedule-item").length===1'),'the event is in the list',80);
 const item=await js(c,'(()=>{const i=document.querySelector(".schedule-item");return {title:i.querySelector(".schedule-main>b").textContent,line:i.querySelector(".schedule-main span").textContent,note:i.querySelector(".schedule-main em")?.textContent,who:i.querySelector(".schedule-main small").textContent,going:i.classList.contains("is-going"),cancel:Boolean(i.querySelector("[data-cancel]"))};})()');
 assert.equal(item.title,'Кино по пятницам');assert.match(item.line,/сегодня|завтра/);assert.match(item.line,/комната «rooms12»/);assert.equal(item.note,'берите попкорн');assert.ok(item.going&&item.cancel,'the author goes and may cancel');
 await shot(c,'Rooms12-events.png');
 await until(()=>js(a,'/Кино по пятницам/.test(document.querySelector("[data-channels-nav] .schedule-link")?.textContent||"")'),'another person sees the event in the sidebar at once',80);
 await js(c,'document.querySelector(".schedule-dialog [data-close]").click()');
 // reminder: an event that starts in ten minutes and three seconds
 const key=await js(a,'localStorage.getItem("voxora-member-key")');
 const made=await (await fetch(local+'/api/schedule/create',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({memberKey:key,name:'Пегма',title:'Созвон',at:Date.now()+600000+3000})})).json();assert.ok(made.event?.id,JSON.stringify(made));
 await until(async()=>/Через 10 минут: «Созвон»/.test(await toasts(a)),'a reminder ten minutes before, for the person who goes',120);
 assert.ok(!/Созвон/.test(await toasts(c)),'no reminder for a person who did not press «Иду»');
 // ---- 5. «Отошёл» ----
 assert.equal(await js(b,'window.__voxoraDebug.afkTick(10)'),false,'ten seconds of silence is not «away» (the rule is one minute)');
 assert.equal(await js(b,'window.__voxoraDebug.afkTick(90)'),true,'a minute and a half is');
 await until(()=>js(b,'/Отошёл/.test(document.querySelector(".room-heading-line h2")?.textContent||"")&&Boolean(document.querySelector("#leave"))'),'moved to the «Отошёл» room',120);
 assert.match(await toasts(b),/перенесла тебя из «.*» в «Отошёл»/);
 await until(()=>js(a,'(document.querySelector(".r15-shell")?.shadowRoot.querySelectorAll("[data-r15-person]").length||0)===1'),'…and left the first room',80);
 await shot(b,'Rooms12-afk.png');
 console.log('PASS: several servers (list, switch, back, new-message dot, rename, remove); room topic in the header and on the lobby card; «только слушать» with «Дать слово»; room folders (create, pick, fold, reload, drag, remove); server events (create, live for others, reminder only for those who go); «Отошёл» move');code=0;
}catch(e){console.error(e);}finally{try{second?.kill();}catch{}app.emit('before-quit');app.exit(code);}}
run();

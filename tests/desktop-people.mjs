// 12.0 people, real app and three more clients: my profile (status with a term, about, local time) seen by a friend
// in his list and in my card; a private note; «друг зашёл в комнату» for a watched friend with a one-click join;
// a group conversation (create, message, unread, members, leave); the block list hides a person's channel messages
// and ends the friendship; sign-in on a new device by a code.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-people-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let p,a,s,d,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=(w,src)=>w.webContents.executeJavaScript(src,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return true;await wait(100);}throw Error('Timeout: '+label);}
async function shot(w,name){await wait(350);w.webContents.invalidate();await wait(150);fs.writeFileSync(path.join(out,name),(await w.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
const ready=w=>until(()=>js(w,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby',200);
const quiet=(w,name)=>js(w,`for(const k of ['voxora-field-hint','voxora-first-run-v2','voxora-glass-intro'])localStorage.setItem(k,'1');localStorage.setItem('voxora-seen-release','99.0');localStorage.setItem('voxora-name',${JSON.stringify(name)});0`);
const api=(w,pathName,body)=>js(w,`fetch(${JSON.stringify(pathName)},{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({memberKey:localStorage.getItem('voxora-member-key'),name:${JSON.stringify(body.name||'')},...${JSON.stringify(body)}})}).then(async r=>({status:r.status,body:await r.json().catch(()=>({}))}))`);
const toasts=w=>js(w,'document.querySelector(".toast-host")?.innerText||""');
const nav=w=>js(w,'document.querySelector("[data-friends-nav]")?.innerText||""');
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{p=BrowserWindow.getAllWindows()[0];return p&&!p.webContents.isLoading();},'Desktop');
 p.setContentSize(1280,860);p.setOpacity(0);p.setSkipTaskbar(true);p.showInactive();p.webContents.setBackgroundThrottling(false);
 const origin=new URL(p.webContents.getURL()).origin;
 const open=async part=>{const w=new BrowserWindow({show:false,width:1280,height:860,webPreferences:{partition:part,backgroundThrottling:false}});w.setOpacity(0);w.setSkipTaskbar(true);w.showInactive();await w.loadURL(origin+'/');await ready(w);return w;};
 await ready(p);a=await open('qa-pp-a');s=await open('qa-pp-s');
 const names=[[p,'Пегма'],[a,'Андуча'],[s,'Сталкер']];
 for(const [w,name] of names){await quiet(w,name);const r=await api(w,'/api/account/register',{name,password:'секрет123'});assert.equal(r.status,200,name+': '+JSON.stringify(r.body));}
 for(const [x,y] of [['Пегма','Андуча'],['Пегма','Сталкер']]){const wx=names.find(n=>n[1]===x)[0],wy=names.find(n=>n[1]===y)[0];await api(wx,'/api/friends/request',{name:y});await api(wy,'/api/friends/request',{name:x});}
 for(const [w] of names){await new Promise(r=>{w.webContents.once('did-finish-load',r);w.webContents.reload();});await ready(w);}
 await until(async()=>/Андуча/.test(await nav(p))&&/Сталкер/.test(await nav(p)),'P sees both friends',120);
 // ---- 1. my profile ----
 await js(p,'document.querySelector("[data-profile-edit]").click()');await until(()=>js(p,'Boolean(document.querySelector(".person-card .profile-form"))'),'profile window',60);
 await js(p,`(()=>{const f=document.querySelector('.profile-form');f.elements.status.value='в отпуске';f.elements.until.value='hour';f.elements.about.value='Играю по вечерам.\\nЛюблю кооператив.';f.elements.tz.checked=true;f.requestSubmit();})()`);
 await until(async()=>/в отпуске/.test(await js(p,'document.querySelector(".friends-me-name small")?.textContent||""')),'my status under my name',80);
 await until(async()=>/в отпуске/.test(await nav(a)),'a friend sees the status in his list without reloading',120);
 // ---- 2. the card of a friend, note, watch ----
 await js(a,'document.querySelector("[data-friend-card]").click()');await until(()=>js(a,'Boolean(document.querySelector(".person-card [data-note]"))'),'person card',80);
 const card=await js(a,'(()=>{const c=document.querySelector(".person-card");return {name:c.querySelector(".person-id b").textContent,status:c.querySelector(".person-status")?.textContent||"",about:c.querySelector(".person-about")?.textContent||"",time:c.querySelector(".person-time")?.textContent||""};})()');
 assert.equal(card.name,'Пегма');assert.match(card.status,/в отпуске.*до \d\d:\d\d/,'status with its term: '+card.status);assert.match(card.about,/Люблю кооператив/);assert.match(card.time,/Местное время: \d\d:\d\d · то же время/,'local time line: '+card.time);
 await js(a,`(()=>{const t=document.querySelector('.person-card [data-note]');t.value='должен мне пиццу';t.dispatchEvent(new Event('input',{bubbles:true}));const w=document.querySelector('.person-card [data-watch]');w.checked=true;w.dispatchEvent(new Event('change',{bubbles:true}));})()`);
 await shot(a,'People-card.png');await wait(1200);
 await js(a,'document.querySelector(".person-card [data-close]").click()');
 await js(a,'document.querySelector("[data-friend-card]").click()');await until(()=>js(a,'document.querySelector(".person-card [data-note]")?.value==="должен мне пиццу"'),'the note is kept',80);
 assert.equal(await js(a,'document.querySelector(".person-card [data-watch]").checked'),true);
 await js(a,'document.querySelector(".person-card [data-close]").click()');
 // ---- 3. «друг зашёл в комнату» ----
 await js(p,'document.querySelector("#lobbyJoinByAddress").click()');await until(()=>js(p,'Boolean(document.querySelector("#room")?.getClientRects().length)'),'join form');
 await js(p,`(()=>{const el=document.querySelector('#room');el.value='people-room';el.dispatchEvent(new Event('input'));document.querySelector('#join').click();})()`);await until(()=>js(p,'Boolean(document.querySelector("#leave"))'),'P in the room');
 await until(async()=>/Пегма зашёл\(ла\) в комнату «people-room»/.test(await toasts(a)),'the watching friend is told',120);
 assert.ok(!/Пегма зашёл/.test(await toasts(s)),'a friend who did not ask is not told');
 await until(()=>js(a,'Boolean(document.querySelector("[data-friend-join]"))'),'«зайти в комнату» next to the friend',60);
 await js(a,'document.querySelector("[data-friend-join]").click()');
 await until(()=>js(a,'Boolean(document.querySelector("#leave"))&&/people-room/.test(document.querySelector(".room-heading-line h2")?.textContent||"")'),'one click brings the friend into the same room',150);
 // ---- 4. a group conversation ----
 await js(p,'document.querySelector("[data-friends-nav] [data-group-new]").click()');await until(()=>js(p,'Boolean(document.querySelector(".group-pick"))'),'new group window',60);
 await js(p,`(()=>{document.querySelector('.conv-dialog input[name=name]').value='Кино-клуб';document.querySelectorAll('.group-pick input').forEach(x=>x.checked=true);document.querySelector('.conv-dialog form').requestSubmit();})()`);
 await until(()=>js(p,'document.querySelector(".channel-sheet")?.dataset.kind==="group"&&document.querySelector(".channel-title b").textContent==="Кино-клуб"'),'the group opens',100);
 await js(p,`(()=>{const t=document.querySelector('.channel-sheet textarea');t.value='в пятницу в 20:00?';t.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('.channel-sheet form').requestSubmit();})()`);
 await until(()=>js(s,'Boolean(document.querySelector("[data-group].is-unread"))'),'a member gets the unread mark',120);
 await js(s,'document.querySelector("[data-group]").click()');await until(()=>js(s,'/в пятницу в 20:00/.test(document.querySelector(".channel-sheet .channel-list")?.textContent||"")'),'…and reads the message',100);
 await js(s,'document.querySelector(".channel-sheet [data-group-info]").click()');await until(()=>js(s,'document.querySelectorAll(".group-members .profile-blocked-row").length===3'),'three members in the group window',60);
 await shot(s,'People-group.png');
 await js(s,'document.querySelector(".conv-dialog [data-leave]").click()');
 await until(()=>js(s,'!document.querySelector("[data-group]")&&!document.querySelector(".channel-sheet")'),'leaving removes the conversation for that person',100);
 await until(async()=>/2 человека/.test(await nav(p)),'the others see one member less',120);
 // ---- 5. the block list ----
 await api(s,'/api/channels/general/send',{name:'Сталкер',text:'сообщение от будущего заблокированного'});
 await js(p,'document.querySelector(".channel-sheet [data-close]")?.click()');
 await js(p,'[...document.querySelectorAll("[data-friend-card]")].find(b=>b.closest(".friend-row").textContent.includes("Сталкер")).click()');await until(()=>js(p,'Boolean(document.querySelector(".person-card [data-block]"))'),'card of the person to block',60);
 await js(p,'document.querySelector(".person-card [data-block]").click()');
 await until(async()=>!/Сталкер/.test((await nav(p)).split('БЕСЕДЫ')[0].split('Беседы')[0]),'a blocked person leaves the friend list',100);
 await js(p,'[...document.querySelectorAll("[data-channel-open]")].find(x=>x.offsetParent).click()');await until(()=>js(p,'document.querySelector(".channel-sheet")?.dataset.kind==="channel"'),'channel',60);await wait(900);
 assert.ok(!/будущего заблокированного/.test(await js(p,'document.querySelector(".channel-sheet .channel-list").textContent')),'channel messages of a blocked person are not shown');
 assert.ok(/будущего заблокированного/.test(await js(a,`fetch('/api/channels/general/messages').then(r=>r.json()).then(d=>JSON.stringify(d))`)),'(the message is there for everybody else)');
 await js(p,'document.querySelector(".channel-sheet [data-close]").click()');
 await js(p,'document.querySelector("[data-profile-edit]").click()');await until(()=>js(p,'/Чёрный список · 1/.test(document.querySelector("[data-blocklist]")?.textContent||"")'),'the block list in my profile',60);
 await js(p,'document.querySelector("[data-blocklist]").click()');await shot(p,'People-profile.png');
 await js(p,'document.querySelector("[data-unblock]").click()');await until(()=>js(p,'/Чёрный список · 0/.test(document.querySelector("[data-blocklist]").textContent)'),'unblocked',60);
 await js(p,'document.querySelector(".person-card [data-close]").click()');
 // ---- 6. sign in on a new device by a code ----
 await js(p,'document.querySelector("[data-account-code]").click()');await until(()=>js(p,'/^\\d{3} \\d{3}$/.test(document.querySelector(".link-code")?.textContent||"")'),'code window',60);
 const codeText=await js(p,'document.querySelector(".link-code").textContent');assert.match(await js(p,'document.querySelector(".conv-dialog [data-left]").textContent'),/действует ещё [45]:\d\d/);
 await shot(p,'People-code.png');
 d=await open('qa-pp-d');await quiet(d,'Пегма');
 await js(d,'document.querySelector("[data-friends-nav] [data-account-open]").click()');await until(()=>js(d,'Boolean(document.querySelector(".account-modal [data-mode=code]"))'),'account window on the new device',60);
 await js(d,'document.querySelector(".account-modal [data-mode=code]").click()');
 assert.equal(await js(d,'document.querySelector(".account-form [data-field=password]").hidden&&!document.querySelector(".account-form [data-field=code]").hidden'),true,'«По коду» asks for the code only');
 await js(d,`(()=>{const f=document.querySelector('.account-form');f.code.value=${JSON.stringify(codeText)};f.requestSubmit();})()`);
 await until(async()=>/Пегма/.test(await js(d,'document.querySelector(".friends-me-name span")?.textContent||""')),'the new device is signed in without a password',100);
 assert.match(await nav(d),/Андуча/,'…and sees the friends of the account');
 console.log('PASS: profile (status with a term, about, local time) reaches friends live; person card with a private note and the watch switch; «друг зашёл в комнату» + one-click join; group conversation (create, message, unread, members, leave); block list (friend list, hidden channel messages, unblock); sign-in on a new device by a code');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

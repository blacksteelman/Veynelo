// «Настройки → Сигналы → Уведомления вне приложения»: which events show a card, for how long, in which corner,
// and the «Проверить» button; the number of unread personal messages and mentions on the taskbar button.
// Real app, real server; the taskbar badge is observed at the call the app makes to Windows (setOverlayIcon) —
// how Windows draws it is checked by eye only.
import {app,BrowserWindow,screen} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';import crypto from 'node:crypto';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-notify-set-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,code=1;const others=new Set();const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=(s,w=a)=>w.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=120){for(let i=0;i<tries;i++){if(await fn())return true;await wait(100);}throw Error('Timeout: '+label);}
const cards=()=>BrowserWindow.getAllWindows().filter(w=>w!==a&&!others.has(w)&&!w.isDestroyed()&&w.getTitle()==='VEYNELO notification');
const cardTitle=c=>c.webContents.executeJavaScript('document.querySelector(".title").textContent');
const closeCards=async()=>{for(const c of cards())await c.webContents.executeJavaScript('document.querySelector(".x").click()').catch(()=>{});await until(()=>cards().length===0,'cards closed');};
async function join(w,name){await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))',w),'Lobby '+name);
 await js(`localStorage.setItem('voxora-field-hint','1');localStorage.setItem('voxora-first-run-v2','1');localStorage.setItem('voxora-glass-intro','1');document.querySelector('#lobbyJoinByAddress').click()`,w);await until(()=>js('Boolean(document.querySelector("#room"))',w),'Form '+name);
 await js(`for(const [id,v] of [['name',${JSON.stringify(name)}],['room','notify-set']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`,w);
 await until(()=>js('Boolean(document.querySelector("#leave"))',w),'Room '+name);}
async function guest(i,name){const w=new BrowserWindow({show:false,width:900,height:700,webPreferences:{partition:'qa-nset-'+i,backgroundThrottling:false}});others.add(w);w.setOpacity(0);w.setSkipTaskbar(true);w.showInactive();await w.loadURL(new URL(a.webContents.getURL()).origin+'/');await join(w,name);return w;}
const openSignals=async()=>{await js('document.querySelector("#settings").click()');await until(()=>js('Boolean(document.querySelector(".settings-modal-v55 [data-settings-tab=interface]"))'),'Settings');await js('document.querySelector(".settings-modal-v55 [data-settings-tab=interface]").click()');await until(()=>js('Boolean(document.querySelector(".notify-settings #notifyTest")?.getClientRects().length)'),'«Уведомления вне приложения» section');};
const closeSettings=()=>js('document.querySelector(".settings-modal-v55 #closeModal")?.click()');
const mention=(channel,text)=>js(`fetch('/api/channels/${channel}/send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({memberKey:${JSON.stringify(crypto.randomBytes(32).toString('hex'))},name:'Андуча',text:${JSON.stringify(text)}})}).then(r=>r.status)`);
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 const overlay=[];a.setOverlayIcon=(image,text)=>{overlay.push({icon:Boolean(image&&!image.isEmpty()),text});};
 await join(a,'Пегма');a.blur();
 const area=screen.getPrimaryDisplay().workArea;
 // ---- the section ----
 await openSignals();
 const ui=await js(`(()=>{const s=document.querySelector('.notify-settings'),m=s.closest('.modal,.settings-modal-v55').getBoundingClientRect();
   return {kinds:[...s.querySelectorAll('[data-notify-kind]')].map(c=>c.dataset.notifyKind+':'+c.checked).join(','),labels:[...s.querySelectorAll('.toggle-row b')].map(b=>b.textContent.trim()),seconds:s.querySelector('#notifySeconds').value,secondChoices:[...s.querySelector('#notifySeconds').options].map(o=>o.value).join(','),
     corner:s.querySelector('#notifyCorner').value,corners:s.querySelector('#notifyCorner').options.length,inside:[...s.querySelectorAll('input,select,button')].every(e=>{const r=e.closest('label')?.getBoundingClientRect()||e.getBoundingClientRect();return r.left>=m.left-1&&r.right<=m.right+1;})};})()`);
 assert.equal(ui.kinds,'dm:true,mention:true,room:true,friend:true,event:true,join:false','defaults: everything but «вошёл в комнату»');
 assert.deepEqual(ui.labels,['Личные сообщения','Упоминания (@имя)','Сообщения в комнате','Заявки в друзья','События сервера (напоминания)','Кто-то вошёл в комнату']);
 assert.equal(ui.seconds,'6');assert.equal(ui.secondChoices,'3,6,10');assert.equal(ui.corner,'bottom-right');assert.equal(ui.corners,4);assert.ok(ui.inside,'controls stay inside the settings window');
 await js('document.querySelector(".notify-settings").scrollIntoView({block:"center"})');a.webContents.invalidate();await wait(250);fs.writeFileSync(path.join(out,'Notify-settings.png'),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());
 // ---- «Проверить»: default corner ----
 await js('document.querySelector("#notifyTest").click()');await until(()=>cards().length===1&&cards()[0].isVisible(),'Test card');
 let b=cards()[0].getBounds();assert.ok(b.x>area.x+area.width/2&&b.y>area.y+area.height/2,'test card bottom-right: '+JSON.stringify(b));
 assert.match(await cardTitle(cards()[0]),/личное сообщение/);await closeCards();
 // ---- corner and duration ----
 await js(`(()=>{const set=(id,v)=>{const el=document.querySelector(id);el.value=v;el.dispatchEvent(new Event('change',{bubbles:true}));};set('#notifyCorner','top-left');set('#notifySeconds','3');})()`);
 const saved=JSON.parse(await js('localStorage.getItem("voxora-notify-prefs")'));assert.equal(saved.corner,'top-left');assert.equal(saved.seconds,3);
 await js('document.querySelector("#notifyTest").click()');await until(()=>cards().length===1&&cards()[0].isVisible(),'Test card 2');const shown=Date.now();
 b=cards()[0].getBounds();assert.ok(b.x<area.x+area.width/2&&b.y<area.y+area.height/2&&b.x>=area.x&&b.y>=area.y,'card moved to the top-left corner: '+JSON.stringify(b));
 await wait(1800);assert.equal(cards().length,1,'the card is still there after 1.8 s');
 await until(()=>cards().length===0,'3-second card leaves by itself',40);const life=Date.now()-shown;
 assert.ok(life>=2400&&life<=4600,'a 3-second card lives about 3 s: '+life+' ms');
 // ---- «Кто-то вошёл в комнату» is off by default ----
 await closeSettings();
 await guest(1,'Андуча');await until(()=>js('(document.querySelector(".r15-shell")?.shadowRoot.querySelectorAll("[data-r15-person]").length||0)>=2'),'Guest 1 seen');await wait(1800);
 assert.equal(cards().length,0,'no card for a join while this kind is off');
 await openSignals();await js(`(()=>{const c=document.querySelector('[data-notify-kind=join]');c.checked=true;c.dispatchEvent(new Event('change',{bubbles:true}));})()`);await closeSettings();
 assert.equal(JSON.parse(await js('localStorage.getItem("voxora-notify-prefs")')).join,true);
 await wait(3200);await guest(2,'Сталкер');
 await until(()=>cards().length>=1&&cards()[0].isVisible(),'Join card once the kind is on',60);
 assert.match(await cardTitle(cards()[0]),/вошёл в комнату/);b=cards()[0].getBounds();assert.ok(b.x<area.x+area.width/2&&b.y<area.y+area.height/2,'real cards use the chosen corner too');
 await closeCards();
 // ---- a mention: card + number on the taskbar button ----
 assert.equal(await mention('general','@Пегма глянь сюда'),200,'mention sent');
 await until(()=>cards().length>=1&&cards()[0].isVisible(),'Mention card',60);assert.match(await cardTitle(cards()[0]),/упоминает тебя/);await closeCards();
 await until(()=>overlay.some(o=>o.icon&&/Новых сообщений: 1/.test(o.text)),'taskbar badge «1»',50);
 // ---- mentions switched off: no card, the number still counts ----
 await openSignals();await js(`(()=>{const c=document.querySelector('[data-notify-kind=mention]');c.checked=false;c.dispatchEvent(new Event('change',{bubbles:true}));})()`);await closeSettings();
 const made=await js(`fetch('/api/channels/create',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({memberKey:${JSON.stringify(crypto.randomBytes(32).toString('hex'))},name:'вторник'})}).then(r=>r.json())`);
 assert.ok(made.channel?.id,'second channel: '+JSON.stringify(made).slice(0,120));await wait(600);
 assert.equal(await mention(made.channel.id,'@Пегма и сюда'),200);await wait(2600);
 assert.equal(cards().length,0,'no card for a mention while this kind is off');
 await until(()=>overlay.some(o=>o.icon&&/Новых сообщений: 2/.test(o.text)),'taskbar badge «2» (the count does not depend on cards)',50);
 // ---- reading clears the number ----
 for(const name of ['общий','вторник']){await js(`[...document.querySelectorAll('[data-channels-nav] button,[data-channels-nav] a')].find(x=>x.textContent.includes(${JSON.stringify(name)}))?.click()`);await wait(900);}
 await until(()=>{const last=overlay.at(-1);return last&&!last.icon&&last.text==='';},'taskbar badge removed after reading',60);
 console.log(`PASS: notification settings — 6 kinds (join off by default), «Проверить», corner (top-left) and duration (3 s → ${life} ms) are applied and saved, a switched-off kind shows no card, taskbar count 1 → 2 → cleared after reading`);code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

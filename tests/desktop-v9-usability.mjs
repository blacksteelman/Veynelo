// 9.0 usability between two clients: @mention in a channel (badge, highlight, desktop notification), threads,
// the mention picker, swipe to reply (touch) and keyboard focus rings on sidebar widgets.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-v9u-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream'); // never depend on the real microphone
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,b,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=(w,s)=>w.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
const THEME=process.env.VOXORA_THEME,TAG=THEME?`-${THEME}-${process.env.VOXORA_SCHEME||'dark'}`:'';
async function lobby(w,name){await until(()=>js(w,'Boolean(document.querySelector("[data-channels-nav] [data-channel-open]"))'),'Channels list '+name);
 if(THEME){await js(w,`sessionStorage.setItem('voxora-termlink-boot','1');sessionStorage.setItem('voxora-pda-boot','1');localStorage.setItem('voxora-design-v1',${JSON.stringify(JSON.stringify({surface:THEME,accent:'#d9a441',radius:14,mode:process.env.VOXORA_SCHEME||'dark'}))});location.reload()`);
  await until(()=>js(w,`document.documentElement.dataset.design===${JSON.stringify(THEME)}&&Boolean(document.querySelector("[data-channels-nav] [data-channel-open]"))`),'Themed lobby '+name);}
 await js(w,`localStorage.setItem('voxora-glass-intro','1');localStorage.setItem('voxora-first-run-v2','1');document.querySelector('.first-run-bg')?.remove();(()=>{const i=document.querySelector('#name');if(i){i.value=${JSON.stringify(name)};i.dispatchEvent(new Event('input'));}})()`);}
async function shot(w,name){await wait(500);w.webContents.invalidate();await wait(150);fs.writeFileSync(path.join(out,name),(await w.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
const send=(w,t)=>js(w,`(()=>{const x=document.querySelector('.channel-sheet textarea');x.value=${JSON.stringify(t)};x.closest('form').requestSubmit();})()`);
const openGeneral=w=>js(w,'document.querySelector("[data-channel-open=general]").click()');
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 const origin=new URL(a.webContents.getURL()).origin;
 // «Что нового» for this release shows once to someone updating from 9.0.
 await until(()=>js(a,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby A');
 await js(a,`localStorage.setItem('voxora-seen-release','9.0');localStorage.setItem('voxora-recent-rooms',JSON.stringify([{id:'old',title:'old'}]));sessionStorage.removeItem('voxora-session');location.reload()`);
 // The window of the CURRENT release (whatever it is called this time): a title and at least three points.
 await until(()=>js(a,'(document.querySelector(".whats-new h3")?.textContent||"").trim().length>3&&document.querySelectorAll(".whats-new li").length>=3'),'Whats new of the current release');
 await shot(a,'V9-whats-new.png');await js(a,'document.querySelector("[data-whats-new-ok]").click()');
 b=new BrowserWindow({show:false,width:1280,height:800,webPreferences:{partition:'qa-v9u-b',backgroundThrottling:false}});b.setOpacity(0);b.setSkipTaskbar(true);b.showInactive();await b.loadURL(origin+'/');
 await lobby(a,'Пегма');await lobby(b,'Андуча');
 // B collects desktop notifications (a plain window has no bridge: give it a recording one).
 await js(b,'window.__n=[];window.voxoraDesktop={notify:p=>{window.__n.push(p);return Promise.resolve(true);}};0');
 // A writes in #общий; the picker offers B once B has written there.
 await openGeneral(b);await until(()=>js(b,'Boolean(document.querySelector(".channel-sheet"))'),'B sheet');
 await send(b,'Всем привет');await wait(400);await js(b,'document.querySelector(".channel-sheet [data-close]").click()');
 await openGeneral(a);await until(()=>js(a,'[...document.querySelectorAll(".channel-sheet .channel-message")].some(m=>m.textContent.includes("Всем привет"))'),'A sees B message');
 await js(a,`(()=>{const t=document.querySelector('.channel-sheet textarea');t.focus();t.value='@Анд';t.setSelectionRange(4,4);t.dispatchEvent(new Event('input',{bubbles:true}));})()`);
 await until(()=>js(a,'document.querySelector(".channel-sheet .chat-mention-picker:not([hidden]) button")?.textContent==="@Андуча"'),'Mention picker offers Андуча');
 await js(a,'document.querySelector(".channel-sheet .chat-mention-picker button").click()');
 assert.equal(await js(a,'document.querySelector(".channel-sheet textarea").value'),'@Андуча ','picker inserts the name');
 await send(a,'@Андуча глянь трейлер');
 // B: @ badge on the channel, a notification with the conversation action.
 await until(()=>js(b,'document.querySelector("[data-channel-open=general] .channel-at")?.textContent==="@"'),'B gets @ badge');
 const n=await js(b,'window.__n.at(-1)');assert.ok(n&&n.title.includes('упоминает тебя')&&n.action==='open-conversation'&&n.urgent,'mention notification '+JSON.stringify(n));
 await shot(b,`V9-channel-mention-badge${TAG}.png`);
 // Opening the channel clears the badge and highlights the mention.
 await openGeneral(b);
 await until(()=>js(b,'Boolean(document.querySelector(".channel-sheet mark.chat-mention.is-me"))'),'Mention highlighted for B');
 assert.equal(await js(b,'Boolean(document.querySelector("[data-channel-open=general] .channel-at"))'),false,'badge cleared');
 // Swipe to reply (touch): drag A's message to the right.
 await js(b,`(()=>{const el=[...document.querySelectorAll('.channel-sheet .channel-message')].find(m=>m.textContent.includes('трейлер')).querySelector('p');
   const t=(x)=>new Touch({identifier:1,target:el,clientX:x,clientY:300});const ev=(type,x)=>el.dispatchEvent(new TouchEvent(type,{bubbles:true,cancelable:true,touches:type==='touchend'?[]:[t(x)],changedTouches:[t(x)]}));
   ev('touchstart',100);ev('touchmove',120);ev('touchmove',150);ev('touchmove',175);ev('touchend',175);})()`);
 await until(()=>js(b,'/Ответ/.test(document.querySelector(".channel-sheet .channel-context:not([hidden])")?.textContent||"")'),'Swipe starts a reply');
 await send(b,'уже смотрю');
 // Thread: A sees «1 ответ» under the root, opens the thread, writes into it.
 await until(()=>js(a,'document.querySelector(".channel-sheet .channel-thread-link")?.textContent.trim()==="1 ответ"'),'A sees thread link');
 await js(a,'document.querySelector(".channel-sheet .channel-thread-link").click()');
 await until(()=>js(a,'document.querySelector(".channel-sheet.is-thread")&&document.querySelectorAll(".channel-sheet .channel-message").length===2'),'Thread shows root + reply');
 assert.ok(await js(a,'/В ветке/.test(document.querySelector(".channel-sheet .channel-context").textContent)'),'composer is in the thread');
 await send(a,'и я присоединюсь');
 await until(()=>js(a,'document.querySelectorAll(".channel-sheet .channel-message").length===3'),'Thread grows');
 await shot(a,`V9-channel-thread${TAG}.png`);
 await until(()=>js(b,'document.querySelector(".channel-sheet .channel-thread-link")?.textContent.trim()==="2 ответа"'),'B sees 2 replies');
 await js(a,'document.querySelector(".channel-sheet textarea").dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');
 await until(()=>js(a,'!document.querySelector(".channel-sheet.is-thread")&&document.querySelectorAll(".channel-sheet .channel-message").length>=4'),'Escape leaves the thread');
 // Keyboard focus ring on sidebar widgets.
 a.focus();a.webContents.focus();for(const type of ['keyDown','keyUp'])a.webContents.sendInputEvent({type,keyCode:'Shift'});await wait(100);
 const ring=await js(a,'(()=>{const el=document.querySelector("[data-channel-open=general]");el.focus();const s=getComputedStyle(el);return s.outlineStyle+" "+s.outlineWidth+" "+el.matches(":focus-visible");})()');
 assert.match(ring,/^(solid 2px|dotted [12]px)/,'channel link focus ring '+ring);
 // Room chat: swipe a message to the right → reply bar.
 await js(a,'document.querySelector(".channel-sheet [data-close]")?.click();document.querySelector("#lobbyJoinByAddress").click()');await until(()=>js(a,'Boolean(document.querySelector("#room"))'),'Connect form');
 await js(a,`for(const [id,v] of [['name','Пегма'],['room','swipe']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js(a,'Boolean(document.querySelector("#leave"))'),'Room');
 await js(a,'if(!document.querySelector("#chatComposer")?.getClientRects().length)document.querySelector("#chatToggle")?.click()');await wait(400);
 await js(a,`(()=>{const i=document.querySelector('#chatComposer');i.value='свайпни меня';i.closest('form').requestSubmit();})()`);
 await until(()=>js(a,'Boolean(document.querySelector("[data-chat-message] p"))'),'Room message');
 await js(a,`(()=>{const el=[...document.querySelectorAll('[data-chat-message] p')].at(-1);
   const t=(x)=>new Touch({identifier:2,target:el,clientX:x,clientY:300});const ev=(type,x)=>el.dispatchEvent(new TouchEvent(type,{bubbles:true,cancelable:true,touches:type==='touchend'?[]:[t(x)],changedTouches:[t(x)]}));
   ev('touchstart',100);ev('touchmove',125);ev('touchmove',160);ev('touchmove',180);ev('touchend',180);})()`);
 await until(()=>js(a,'/Ответ для/.test(document.querySelector("#chatComposeContext:not([hidden])")?.textContent||"")'),'Room swipe starts a reply');
 console.log('PASS: whats-new of the current release; channel @mention picker, badge, notification, highlight; swipe to reply (channel + room chat); threads (open, write, count, Escape); focus ring');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

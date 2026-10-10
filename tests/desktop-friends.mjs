// Accounts, friends, direct messages and a personal call between two clients, all through the interface.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-friends-')));
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,b,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=(w,s)=>w.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function shot(w,name){await wait(500);w.webContents.invalidate();await wait(150);fs.writeFileSync(path.join(out,name),(await w.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
const suffix=Math.random().toString(16).slice(2,6);
async function register(w,name){
 await until(()=>js(w,'Boolean(document.querySelector("[data-friends-nav] [data-account-open]"))'),'Login button '+name);
 await js(w,`localStorage.setItem('voxora-glass-intro','1');localStorage.setItem('voxora-field-hint','1');document.querySelector('[data-friends-nav] [data-account-open]').click()`);
 await until(()=>js(w,'Boolean(document.querySelector(".account-modal form"))'),'Account dialog');
 await js(w,`(()=>{document.querySelector('.account-modal [data-mode=register]').click();const f=document.querySelector('.account-modal form');f.name.value=${JSON.stringify(name)};f.password.value='пароль-${suffix}';f.requestSubmit();})()`);
 await until(()=>js(w,`document.querySelector('[data-friends-nav] .friends-me span')?.textContent===${JSON.stringify(name)}`),'Signed in '+name);
}
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 const origin=new URL(a.webContents.getURL()).origin;
 b=new BrowserWindow({show:false,width:1280,height:800,webPreferences:{partition:'qa-friends-b',backgroundThrottling:false}});b.setOpacity(0);b.setSkipTaskbar(true);b.showInactive();await b.loadURL(origin+'/');
 const nameA='Пегма'+suffix,nameB='Андуча'+suffix;
 await register(a,nameA);await register(b,nameB);
 if(process.env.VOXORA_DIAG)console.log('SIDEBAR',await js(b,`JSON.stringify([...document.querySelectorAll('.v55-sidebar nav, .v55-sidebar nav > *')].map(e=>{const r=e.getBoundingClientRect(),c=getComputedStyle(e);return e.className.split(' ')[0]+' '+Math.round(r.top)+'-'+Math.round(r.bottom)+' pos:'+c.position+' h:'+c.height+' ov:'+c.overflow+' mh:'+c.maxHeight+' d:'+c.display+' gtr:'+c.gridTemplateRows}))`));
 assert.equal(await js(a,'document.querySelector("#name")?.value||""'),nameA,'account name fills the empty nick');
 // A → friend request → B accepts.
 await js(a,'document.querySelector("[data-friends-nav] [data-friend-add]").click()');
 await js(a,`(()=>{const f=document.querySelector('[data-friends-nav] .channel-new');f.querySelector('input').value=${JSON.stringify(nameB.toLowerCase())};f.requestSubmit();})()`);
 await until(()=>js(b,'Boolean(document.querySelector("[data-friends-nav] [data-accept]"))'),'B sees the request',200);
 await js(b,'document.querySelector("[data-friends-nav] [data-accept]").click()');
 await until(()=>js(a,`Boolean([...document.querySelectorAll('[data-friend]')].find(x=>x.textContent.includes(${JSON.stringify(nameB)})))`),'A sees B as a friend',200);
 await until(()=>js(b,`document.querySelector('[data-friend]')?.classList.contains('is-online')`),'B sees A online',400);
 await js(b,'window.__n=[];window.voxoraDesktop={notify:p=>{window.__n.push(p);return Promise.resolve(true);}};0');
 // A writes privately; B gets an unread mark, opens, reads.
 await js(a,'document.querySelector("[data-friend]").click()');
 await until(()=>js(a,'document.querySelector(".channel-sheet")?.dataset.kind==="dm"'),'DM sheet');
 await js(a,`(()=>{const t=document.querySelector('.channel-sheet textarea');t.value='Привет, это лично';t.closest('form').requestSubmit();})()`);
 await until(()=>js(b,'Boolean(document.querySelector("[data-friend].is-unread"))'),'B unread DM');
 { const n=await js(b,'window.__n.at(-1)'); assert.ok(n&&n.title.includes('личное сообщение')&&n.action==='open-conversation','DM notification '+JSON.stringify(n)); }
 await js(b,'document.querySelector("[data-friend]").click()');
 await until(()=>js(b,'[...document.querySelectorAll(".channel-sheet .channel-message p")].some(p=>p.textContent.includes("это лично"))'),'B reads the DM');
 await shot(b,'Friends-dm.png');
 // A calls: A lands in a fresh room; B presses «Присоединиться» on the call card and joins the same room.
 await js(a,'document.querySelector(".channel-sheet [data-call]").click()');
 await until(()=>js(a,'Boolean(document.querySelector("#leave"))'),'A in the call room',300);
 const roomA=await js(a,'location.pathname');assert.match(roomA,/^\/room\/call-[a-f0-9]{10}$/);
 await until(()=>js(b,'Boolean(document.querySelector(".channel-sheet [data-call-room]"))'),'B sees the call card');
 await js(b,'document.querySelector(".channel-sheet [data-call-room]").click()');
 await until(()=>js(b,'Boolean(document.querySelector("#leave"))'),'B joins the call',300);
 assert.equal(await js(b,'location.pathname'),roomA,'same room');
 await until(()=>js(a,`(document.querySelector('.r15-shell')?.shadowRoot.querySelectorAll('[data-r15-person]').length||0)>=2`),'Both on the field',300);
 await shot(a,'Friends-call.png');
 console.log('PASS: accounts from the dialog, friend request + accept, DM with unread + desktop notification, personal call joins both into one room');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

// Text channels between two clients: A creates a channel from the sidebar and writes; B sees it unread,
// opens it, replies; A gets the reply live. Drafts survive closing the sheet; search jumps to a message.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-channels-')));
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,b,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=(w,s)=>w.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function lobby(w,name){await wait(2500);console.log('DIAG',name,await js(w,`JSON.stringify({nav:document.querySelectorAll('[data-channels-nav]').length,html:(document.querySelector('[data-channels-nav]')?.innerHTML||'').slice(0,160),phase:document.querySelector('#lobbyJoinByAddress')?'lobby':'?'})`));
 await until(()=>js(w,'Boolean(document.querySelector("[data-channels-nav] [data-channel-open]"))'),'Channels list '+name);
 await js(w,`localStorage.setItem('voxora-glass-intro','1');(()=>{const i=document.querySelector('#name');if(i){i.value=${JSON.stringify(name)};i.dispatchEvent(new Event('input'));}})()`);}
async function shot(w,name){await wait(500);w.webContents.invalidate();await wait(150);fs.writeFileSync(path.join(out,name),(await w.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 const origin=new URL(a.webContents.getURL()).origin;
 b=new BrowserWindow({show:false,width:1280,height:800,webPreferences:{partition:'qa-channels-b',backgroundThrottling:false}});b.setOpacity(0);b.setSkipTaskbar(true);b.showInactive();await b.loadURL(origin+'/');
 await lobby(a,'Пегма');await lobby(b,'Андуча');
 // A: «+» → name → Создать → the sheet opens on the new channel.
 await js(a,'document.querySelector("[data-channels-nav] [data-channel-create]").click()');
 await until(()=>js(a,'Boolean(document.querySelector(".channel-new input"))'),'Inline create form');
 await js(a,`(()=>{const f=document.querySelector('.channel-new');f.querySelector('input').value='Кино';f.requestSubmit();})()`);
 await until(()=>js(a,'document.querySelector(".channel-sheet .channel-title b")?.textContent==="#кино"'),'Channel sheet opened');
 await js(a,`(()=>{const t=document.querySelector('.channel-sheet textarea');t.value='Кто сегодня смотрит **Дюну**?';t.closest('form').requestSubmit();})()`);
 await until(()=>js(a,'document.querySelectorAll(".channel-sheet .channel-message").length===1'),'A sees own message');
 // B: channel appears unread; open it; message is there with formatting.
 await until(()=>js(b,'Boolean([...document.querySelectorAll("[data-channel-open]")].find(x=>x.textContent.includes("кино")&&x.classList.contains("is-unread")))'),'B sees unread channel');
 await js(b,'[...document.querySelectorAll("[data-channel-open]")].find(x=>x.textContent.includes("кино")).click()');
 await until(()=>js(b,'document.querySelector(".channel-sheet .channel-message p b")?.textContent==="Дюну"'),'B sees formatted message');
 // B replies; A receives it live, marked as a reply.
 await js(b,'document.querySelector(".channel-sheet [data-act=reply]").click()');
 await js(b,`(()=>{const t=document.querySelector('.channel-sheet textarea');t.value='Я! Через час';t.closest('form').requestSubmit();})()`);
 await until(()=>js(a,'[...document.querySelectorAll(".channel-sheet .channel-message")].some(m=>m.textContent.includes("Через час")&&m.querySelector(".vox-chat-reply-ref"))'),'A gets the reply live');
 assert.equal(await js(b,'document.querySelector("[data-channel-open].is-unread")?.textContent.includes("кино")||false'),false,'open channel is read');
 await shot(a,'Channels-sheet.png');
 // Draft: type, close, reopen — text is back.
 await js(b,`(()=>{const t=document.querySelector('.channel-sheet textarea');t.value='черновик про попкорн';t.dispatchEvent(new Event('input'));})()`);
 await js(b,'document.querySelector(".channel-sheet [data-close]").click()');await wait(200);
 await js(b,'[...document.querySelectorAll("[data-channel-open]")].find(x=>x.textContent.includes("кино")).click()');
 await until(()=>js(b,'document.querySelector(".channel-sheet textarea")?.value==="черновик про попкорн"'),'Draft restored');
 // Search finds A's message and highlights it.
 await js(b,'document.querySelector(".channel-sheet [data-search]").click()');
 await js(b,`(()=>{const i=document.querySelector('.channel-search input');i.value='дюну';i.dispatchEvent(new Event('input'));})()`);
 await until(()=>js(b,'Boolean(document.querySelector(".channel-results [data-hit]"))'),'Search hit');
 await js(b,'document.querySelector(".channel-results [data-hit]").click()');
 await until(()=>js(b,'Boolean(document.querySelector(".channel-message.is-found"))'),'Search jump');
 await shot(b,'Channels-search.png');
 console.log('PASS: channels — create from sidebar, live message + reply between two clients, unread, draft, search jump');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

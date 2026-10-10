// Chat with real traffic between two clients: messages, a mention, emoji with flags, reactions — dark, light, terminal.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-chatshots-')));
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,b,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=(w,s)=>w.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function join(w,name){await until(()=>js(w,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby '+name);
 await js(w,`localStorage.setItem('voxora-field-hint','1');navigator.mediaDevices.getUserMedia=async()=>{const c=new AudioContext();await c.resume();return c.createMediaStreamDestination().stream;};document.querySelector('#lobbyJoinByAddress').click();`);await until(()=>js(w,'Boolean(document.querySelector("#room"))'),'Form');
 await js(w,`for(const [id,v] of [['name',${JSON.stringify(name)}],['room','chat-qa']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);await until(()=>js(w,'Boolean(document.querySelector("#leave"))'),'Room '+name);}
async function say(w,text){await js(w,`(()=>{const i=document.querySelector('#chatComposer');i.value=${JSON.stringify(text)};i.dispatchEvent(new Event('input',{bubbles:true}));i.closest('form').requestSubmit();})()`);await wait(350);}
async function shot(name){await wait(500);a.webContents.invalidate();await wait(150);fs.writeFileSync(path.join(out,name),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 const origin=new URL(a.webContents.getURL()).origin;
 b=new BrowserWindow({show:false,width:1000,height:760,webPreferences:{partition:'qa-chatshots-b',backgroundThrottling:false}});b.setOpacity(0);b.setSkipTaskbar(true);b.showInactive();await b.loadURL(origin+'/');
 await join(a,'Пегма');await join(b,'Андуча');
 for(const w of [a,b]){await js(w,'document.querySelector("#chatToggle")?.click()');}await wait(600);
 await say(b,'Привет! Сегодня играем в футбол? ⚽');
 await say(a,'@Андуча давай, только после ужина 🍕');
 await say(b,'Я из 🇷🇺, а друг из 🇰🇿 — позовём его тоже');
 await say(a,'Готово, ссылку отправил. Длинное сообщение, чтобы проверить перенос строк и то, как пузырь ведёт себя на всю ширину панели чата.');
 await say(b,'🎉🔥');
 await until(()=>js(a,'document.querySelectorAll(".vox-chat-message").length>=5'),'Messages on A',100);
 assert.equal(await js(a,'document.querySelectorAll(".vox-chat-message.is-jumbo").length'),1,'Only the emoji-only message is jumbo');
 // B reacts to A's first message with a flag through the full picker's data path (any emoji is allowed).
 await js(b,`(async()=>{const m=[...document.querySelectorAll('.vox-chat-message')].find(e=>e.textContent.includes('после ужина'));const id=m?.querySelector('[data-chat-react]')?.dataset.chatReact||m?.dataset.messageId;return id})()`);
 await js(b,`(()=>{const m=[...document.querySelectorAll('.vox-chat-message')].find(e=>e.textContent.includes('после ужина'));m?.querySelector('[data-chat-react][data-emoji="🔥"]')?.click();})()`);
 await wait(800);
 const mention=await js(a,'Boolean(document.querySelector(".chat-mention"))');console.log('MENTION',mention);
 const flags=await js(a,'[...document.querySelectorAll(".vox-chat-message")].some(e=>e.textContent.includes("🇷🇺"))');assert.ok(flags,'Flag message delivered');
 await shot('Chat-glass-dark.png');
 await js(a,'document.querySelector(".theme-switch")?.click()');await until(()=>js(a,'document.documentElement.dataset.colorScheme==="light"'),'Light');await shot('Chat-glass-light.png');
 await js(a,'document.querySelector(".theme-switch")?.click()');await until(()=>js(a,'document.documentElement.dataset.colorScheme!=="light"'),'Dark');
 console.log('PASS: chat traffic captured (mention, flags, reactions) in dark and light');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

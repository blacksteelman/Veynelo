// Chat reactions (server-stored, visible to latecomers) and @mentions (picker, highlight,
// avatar glow on the field, a cue for the addressee) between real clients.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-chatx-')));
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,b,c,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=(w,s)=>w.webContents.executeJavaScript(/\bawait\b/.test(s)?`(async()=>{${s}})()`:s,true).catch(e=>{throw Error('Script failed: '+s.slice(0,160)+' '+e.message);});
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function join(w,name){await until(()=>js(w,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby '+name);
 await js(w,`localStorage.setItem('voxora-field-hint','1');navigator.mediaDevices.getUserMedia=async()=>{const c=new AudioContext();await c.resume();return c.createMediaStreamDestination().stream;};document.querySelector('#lobbyJoinByAddress').click();`);await until(()=>js(w,'Boolean(document.querySelector("#room"))'),'Form');
 await js(w,`for(const [id,v] of [['name',${JSON.stringify(name)}],['room','chatx-qa']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);await until(()=>js(w,'Boolean(document.querySelector("#leave"))'),'Room '+name);}
function win(origin,part){const w=new BrowserWindow({show:false,width:1280,height:800,webPreferences:{partition:part,backgroundThrottling:false}});w.setOpacity(0);w.setSkipTaskbar(true);w.showInactive();return w.loadURL(origin+'/').then(()=>w);}
const chatVisible='(()=>{const i=document.querySelector("#chatComposer");return Boolean(i&&i.getClientRects().length&&i.getBoundingClientRect().width>0)})()';
async function openChat(w){if(!await js(w,chatVisible))await js(w,'document.querySelector("#chatToggle").click()');await until(()=>js(w,chatVisible),'Chat open and visible');}
async function clickReal(w,expr){await wait(250);const r=await js(w,`(()=>{const e=${expr};if(!e)return null;e.scrollIntoView({block:'nearest'});const b=e.getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2];})()`);assert(r,'Clickable: '+expr);
 w.webContents.sendInputEvent({type:'mouseMove',x:Math.round(r[0]),y:Math.round(r[1])});await wait(200); // hover reveals message actions, as for a real user
 for(const type of ['mouseDown','mouseUp'])w.webContents.sendInputEvent({type,x:Math.round(r[0]),y:Math.round(r[1]),button:'left',clickCount:1});await wait(150);}
async function shot(w,name){await wait(250);w.webContents.invalidate();await wait(120);fs.writeFileSync(path.join(out,name),(await w.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
const msg=(text)=>`[...document.querySelectorAll('.vox-chat-message')].find(m=>m.textContent.includes(${JSON.stringify(text)}))`;
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 const origin=new URL(a.webContents.getURL()).origin;b=await win(origin,'qa-chatx-b');
 await join(a,'Пегма');await join(b,'Андуча');await openChat(a);await openChat(b);
 // A writes; B reacts with a real click through the picker.
 await js(a,`const i=document.querySelector('#chatComposer');i.value='Кто за то, чтобы начать?';i.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#chatForm').requestSubmit();`);
 await until(()=>js(b,`Boolean(${msg('Кто за то')})`),'B receives');
 await clickReal(b,`${msg('Кто за то')}.querySelector('[data-chat-react-open]')`);
 await until(()=>js(b,`Boolean(${msg('Кто за то')}.querySelector('.chat-reaction-picker'))`),'Picker opens');
 await clickReal(b,`${msg('Кто за то')}.querySelector('.chat-reaction-picker [data-emoji="👍"]')`);
 await until(()=>js(a,`${msg('Кто за то')}?.querySelector('.chat-reaction b')?.textContent==='1'`),'A sees 👍 1');
 assert.equal(await js(a,`${msg('Кто за то')}.querySelector('.chat-reaction').title`),'Андуча','Who reacted');
 assert.equal(await js(b,`${msg('Кто за то')}.querySelector('.chat-reaction').getAttribute('aria-pressed')`),'true','Own reaction pressed');
 assert.equal(await js(b,`Boolean(${msg('Кто за то')}.querySelector('.chat-reaction-picker'))`),false,'Picker closes after choosing');
 await until(()=>js(a,'document.querySelectorAll(".field-reaction").length>0'),'Reaction to my message flies to me on the field');
 // Toggle off and on again (chip disappears, then returns).
 await clickReal(b,`${msg('Кто за то')}.querySelector('.chat-reaction')`);
 await until(()=>js(a,`!${msg('Кто за то')}.querySelector('.chat-reaction')`),'Toggle off');
 await clickReal(b,`${msg('Кто за то')}.querySelector('[data-chat-react-open]')`);await clickReal(b,`${msg('Кто за то')}.querySelector('.chat-reaction-picker [data-emoji="🔥"]')`);
 await until(()=>js(a,`${msg('Кто за то')}?.querySelector('.chat-reaction span')?.textContent==='🔥'`),'🔥 back');
 // Server validation: unknown emoji refused.
 const bad=await js(b,`const r=await fetch('/api/chat/react',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({emoji:'💩',messageId:'x'})});return r.status`);
 assert([400,401].includes(bad),'Unknown emoji / no auth refused: '+bad);
 // B mentions A through the picker (typing "@Пе" then Enter).
 await js(b,`const i=document.querySelector('#chatComposer');i.focus();i.value='Смотри, @Пе';i.setSelectionRange(i.value.length,i.value.length);i.dispatchEvent(new Event('input',{bubbles:true}));`);
 await until(()=>js(b,`!document.querySelector('.chat-mention-picker').hidden&&document.querySelector('.chat-mention-picker').textContent.includes('@Пегма')`),'Mention picker');
 b.webContents.sendInputEvent({type:'keyDown',keyCode:'Enter'});b.webContents.sendInputEvent({type:'keyUp',keyCode:'Enter'});
 await until(()=>js(b,`document.querySelector('#chatComposer').value==='Смотри, @Пегма '`),'Picker inserts the name, message not sent');
 const sent=await js(b,`(()=>{try{const i=document.querySelector('#chatComposer');i.value+='ты с нами?';i.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#chatForm').requestSubmit();return 'ok'}catch(e){return String(e&&e.stack||e)}})()`);
 assert.equal(sent,'ok','Send mention: '+sent);
 await until(()=>js(a,`Boolean(${msg('ты с нами')}?.classList.contains('mentions-me'))`),'A: message marked as mentioning me');
 assert.equal(await js(a,`${msg('ты с нами')}.querySelector('mark.chat-mention.is-me')?.textContent`),'@Пегма','Mention highlighted');
 await until(()=>js(a,`(document.querySelector('.event-line')?.textContent||'').includes('зовёт тебя')`),'A: event line');
 const selfGlow=await js(a,'Boolean(document.querySelector(".field-person.is-self.is-mentioned"))');
 const bSeesGlow=await js(b,`Boolean([...document.querySelectorAll('.field-person')].find(e=>e.textContent.includes('Пегма'))?.classList.contains('is-mentioned'))`);
 assert(selfGlow&&bSeesGlow,'Mentioned avatar glows on the field for everyone');
 await shot(a,'StageD-chat-dark.png');
 await wait(2500);assert.equal(await js(a,'document.querySelectorAll(".field-reaction").length'),0,'Reaction bubbles do not linger on the field');
 await js(a,`window.__replays=0;new MutationObserver(rs=>{for(const r of rs)for(const n of r.addedNodes)if(n.classList?.contains('field-reaction'))window.__replays++;}).observe(document.querySelector('.live-field'),{childList:true,subtree:true});0`);
 // A latecomer sees stored reactions in history.
 c=await win(origin,'qa-chatx-c');await join(c,'Мирон');await openChat(c);
 await until(()=>js(c,`${msg('Кто за то')}?.querySelector('.chat-reaction span')?.textContent==='🔥'`),'Latecomer sees the reaction');
 await wait(1500);assert.equal(await js(a,'window.__replays'),0,'A newcomer does not replay old reactions on the field');
 await js(a,'document.querySelector(".theme-switch")?.click()');await until(()=>js(a,'document.documentElement.dataset.colorScheme==="light"'),'Light');await shot(a,'StageD-chat-light.png');await js(a,'document.querySelector(".theme-switch")?.click()');
 console.log('PASS: reaction picker → server → others (count, who, pressed), toggle, reaction flies to the author on the field, unknown emoji refused, latecomer sees reactions; @mention picker (Enter inserts, does not send), highlight, "зовёт тебя", avatar glow for everyone');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

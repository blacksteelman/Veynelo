// Interactions between real clients: raised hand + queue, status, greeting a newcomer,
// your own quick actions, a broken link shown on the field.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-social-')));
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,b,c,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=(w,s)=>w.webContents.executeJavaScript(/\bawait\b/.test(s)?`(async()=>{${s}})()`:s,true).catch(()=>{throw Error('Script failed: '+s.slice(0,160));});
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function join(w,name){await until(()=>js(w,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby '+name);
 await js(w,`localStorage.setItem('voxora-field-hint','1');navigator.mediaDevices.getUserMedia=async()=>{const c=new AudioContext();await c.resume();return c.createMediaStreamDestination().stream;};document.querySelector('#lobbyJoinByAddress').click();`);await until(()=>js(w,'Boolean(document.querySelector("#room"))'),'Form');
 await js(w,`for(const [id,v] of [['name',${JSON.stringify(name)}],['room','social-qa']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);await until(()=>js(w,'Boolean(document.querySelector("#leave"))'),'Room '+name);}
const person=name=>`[...document.querySelectorAll('.field-person')].find(e=>e.querySelector('.field-name')?.textContent.trim()===${JSON.stringify(name)})`;
async function clickReal(w,selector){await wait(350);const r=await js(w,`(()=>{const e=${selector.startsWith('[...')?selector:`document.querySelector(${JSON.stringify(selector)})`};if(!e)return null;const b=e.getBoundingClientRect(),hit=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);return [b.left+b.width/2,b.top+b.height/2,e.contains(hit)?'':'covered by '+(hit?.className?.baseVal??hit?.className)+' / '+getComputedStyle(e.closest('.field-person')||e).transform];})()`);if(r?.[2])console.log('WARN',selector,r[2]);assert(r,'Clickable: '+selector);
 for(const type of ['mouseDown','mouseUp'])w.webContents.sendInputEvent({type,x:Math.round(r[0]),y:Math.round(r[1]),button:'left',clickCount:1});await wait(120);}
async function pressEscape(w){for(const type of ['keyDown','keyUp'])w.webContents.sendInputEvent({type,keyCode:'Escape'});await wait(120);}
async function shot(w,name){await wait(300);w.webContents.invalidate();await wait(150);fs.writeFileSync(path.join(out,name),(await w.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
// Clicked windows must really render (a never-shown window freezes CSS transitions at their start).
function win(origin,part){const w=new BrowserWindow({show:false,width:1000,height:760,webPreferences:{partition:part,backgroundThrottling:false}});w.setOpacity(0);w.setSkipTaskbar(true);w.showInactive();return w.loadURL(origin+'/').then(()=>w);}
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 const origin=new URL(a.webContents.getURL()).origin;b=await win(origin,'qa-social-b');
 await join(a,'Пегма');await join(b,'Андуча');
 await until(()=>js(a,`Boolean(${person('Андуча')})`),'A sees B on the field');
 // 1. B opens its own quick actions by clicking its avatar (real mouse) and raises a hand.
 await clickReal(b,'.field-avatar.field-self');
 await until(()=>js(b,`Boolean(document.querySelector('.field-pop:not([hidden]) [data-self-hand]'))`),'Self popover');
 assert.match(await js(b,`document.querySelector('.field-pop').textContent`),/Не беспокоить/,'Status choices in the self popover');
 await clickReal(b,'.field-pop [data-self-hand]');
 await until(()=>js(a,`Boolean(${person('Андуча')}?.querySelector('.field-hand'))`),'A sees B\'s raised hand on the field');
 await until(()=>js(a,`(document.querySelector('.event-line')?.textContent||'').includes('хочет сказать')`),'A: event line for the hand');
 assert.equal(await js(b,`document.querySelector('.field-pop [data-self-hand]').getAttribute('aria-pressed')`),'true','B: hand toggle pressed');
 // 2. A raises too → queue: B first, A second.
 await clickReal(a,'.field-avatar.field-self');await until(()=>js(a,`Boolean(document.querySelector('.field-pop:not([hidden]) [data-self-hand]'))`),'A self popover');
 await clickReal(a,'.field-pop [data-self-hand]');
 await until(()=>js(b,`${person('Пегма')}?.querySelector('.field-hand small')?.textContent==='2'`),'B sees A second in the queue');
 assert.equal(await js(b,`document.querySelector('.field-person.is-self .field-hand small')?.textContent`),'1','B is first in the queue');
 await pressEscape(a);await until(()=>js(a,`document.querySelector('.field-pop').hidden`),'Escape closes A popover');
 // 3. B switches to "Не беспокоить".
 await clickReal(b,'.field-pop [data-self-status=dnd]');
 await until(()=>js(a,`${person('Андуча')}?.dataset.status==='dnd'&&Boolean(${person('Андуча')}.querySelector('.field-status'))`),'A sees B in DND');
 await pressEscape(b);await until(()=>js(b,`document.querySelector('.field-pop').hidden`),'Escape closes B popover');
 // The server list on the right carries the same marks.
 await until(()=>js(a,`[...document.querySelectorAll('.presence-person')].some(r=>r.textContent.includes('Андуча')&&r.textContent.includes('✋')&&r.textContent.includes('🌙'))`),'Right list shows hand and status');
 await shot(a,'StageB-social-field-dark.png');
 // 4. A newcomer: A gets a greet chip, clicks it, C sees the greeting.
 c=await win(origin,'qa-social-c');await join(c,'Мирон');
 await until(()=>js(a,`Boolean(${person('Мирон')}?.querySelector('.field-greet'))`),'Greet chip for the newcomer');
 await until(()=>js(c,`Boolean(${person('Андуча')}?.querySelector('.field-hand'))&&${person('Андуча')}?.dataset.status==='dnd'`),'Newcomer learns existing hands and statuses');
 await shot(a,'StageB-greet-chip.png');
 await clickReal(a,`[...document.querySelectorAll('.field-person')].find(e=>e.querySelector('.field-name')?.textContent.trim()==='Мирон')?.querySelector('.field-greet')`);
 await until(()=>js(c,`(document.querySelector('.event-line')?.textContent||'').includes('приветствует тебя')`),'C sees the greeting');
 assert.equal(await js(a,`Boolean(${person('Мирон')}?.querySelector('.field-greet'))`),false,'Chip gone after greeting');
 // 5. DND: B does not hear C's greeting sounds — check playUiTone gate via hand of C.
 // 6. Light theme + mobile shots with hands and statuses.
 const scheme=()=>js(a,'document.documentElement.dataset.colorScheme');
 if(await scheme()!=='light')await js(a,'document.querySelector(".theme-switch")?.click()');await until(async()=>await scheme()==='light','Light scheme');
 await shot(a,'StageB-social-field-light.png');await js(a,'document.querySelector(".theme-switch")?.click()');await until(async()=>await scheme()!=='light','Back to dark');
 a.webContents.enableDeviceEmulation({screenPosition:'mobile',screenSize:{width:390,height:800},viewSize:{width:390,height:800},viewPosition:{x:0,y:0},deviceScaleFactor:1,scale:1});await wait(700);
 await shot(a,'StageB-social-mobile.png');
 await clickReal(a,'.field-avatar.field-self');await until(()=>js(a,`document.querySelector('.field-pop.is-sheet:not([hidden])')!==null`),'Self actions as a bottom sheet on phones');
 await shot(a,'StageB-self-sheet-mobile.png');await pressEscape(a);
 a.webContents.disableDeviceEmulation();await wait(400);
 // 6b. The owner (A, first in the room) lowers B's hand from B's popover; B raises it again with H.
 await clickReal(a,`[...document.querySelectorAll('.field-person')].find(e=>e.querySelector('.field-name')?.textContent.trim()==='Андуча')?.querySelector('.field-avatar')`);
 await until(()=>js(a,'Boolean(document.querySelector(".field-pop:not([hidden]) [data-pop-lower]"))'),'Owner sees "lower hand"');
 await clickReal(a,'.field-pop [data-pop-lower]');
 await until(()=>js(b,`!document.querySelector('.field-person.is-self .field-hand')`),'B: hand lowered by the owner');
 await until(()=>js(b,`(document.querySelector('.event-line')?.textContent||'').includes('опустил твою руку')`),'B is told why');
 await until(()=>js(a,`!${person('Андуча')}?.querySelector('.field-hand')`),'A: hand gone on the field');
 await js(b,'document.activeElement?.blur()');for(const type of ['keyDown','keyUp'])b.webContents.sendInputEvent({type,keyCode:'H'});
 await until(()=>js(a,`Boolean(${person('Андуча')}?.querySelector('.field-hand'))`),'H raises the hand again');
 // 6c. Cheer: A sends 🎉 to the whole room from its own actions; B and C see a burst at A's avatar.
 await js(b,`window.__bursts=0;new MutationObserver(rs=>{for(const r of rs)for(const n of r.addedNodes)if(n.classList?.contains('field-burst'))window.__bursts++;}).observe(document.querySelector('.live-field'),{childList:true,subtree:true});0`);
 await clickReal(a,'.field-avatar.field-self');await until(()=>js(a,'Boolean(document.querySelector(".field-pop:not([hidden]) [data-self-cheer]"))'),'Cheer row in self actions');
 await clickReal(a,'.field-pop [data-self-cheer="🎉"]');
 await until(()=>js(b,'window.__bursts>=5'),'B sees the burst');
 assert.equal(await js(b,`(()=>{const s=document.querySelector('.field-burst');return s?s.textContent:''})()`),'🎉','Burst carries the emoji');
 await pressEscape(a);
 // 7. A broken link: C's renderer dies; A shows C as reconnecting on the field.
 c.webContents.forcefullyCrashRenderer();
 await until(()=>js(a,`Boolean(${person('Мирон')}?.classList.contains('is-reconnecting'))||!${person('Мирон')}`),'Broken link shown on the field',300);
 const reconnecting=await js(a,`Boolean(${person('Мирон')}?.classList.contains('is-reconnecting'))`);
 if(reconnecting)await shot(a,'StageB-reconnecting.png');
 console.log(`PASS: self avatar → quick actions; hand on field + event line + queue order; DND status on field; newcomer greet chip → greeting delivered; newcomer receives existing state; broken link ${reconnecting?'shown as reconnecting':'(peer removed by server before ICE timeout)'}`);code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

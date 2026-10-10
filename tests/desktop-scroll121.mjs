// 12.1 block 3: useless scrolling. On every screen it finds the areas that can be scrolled and judges each:
//   • USELESS  — scrolls by less than 28 px (everything nearly fits: the bar and the wheel only make the content jitter);
//   • SIDEWAYS — can be scrolled horizontally (nothing in VEYNELO is meant to);
//   • DOUBLE   — a scrolling area inside another scrolling area along the same axis, both really scrolling;
//   • PAGE     — the page itself scrolls (the app is one screen).
// Long lists (rooms, people, chat, settings content) may scroll — they are listed with VOXORA_SCROLL_LIST=1.
// VOXORA_THEME / VOXORA_SCHEME pick the look, VOXORA_SCROLL_SIZES=900x640,1280x800,1920x1080 the window sizes.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-scroll-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
const THEME=process.env.VOXORA_THEME||'olive',SCHEME=process.env.VOXORA_SCHEME||'dark',LIST=process.env.VOXORA_SCROLL_LIST==='1',SHOTS=process.env.VOXORA_SCROLL_SHOTS||'';
const SIZES=(process.env.VOXORA_SCROLL_SIZES||'900x640,1280x800,1920x1080').split(',').map(s=>s.split('x').map(Number));
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return true;await wait(100);}throw Error('Timeout: '+label);}
const SCAN=`(()=>{const out=[];const name=e=>e===document.scrollingElement?'PAGE':(e.id?'#'+e.id:e.tagName.toLowerCase()+(typeof e.className==='string'&&e.className.trim()?'.'+e.className.trim().split(/\\s+/).slice(0,2).join('.'):''));
 const scrolls=(e,axis)=>{const cs=getComputedStyle(e),o=axis==='y'?cs.overflowY:cs.overflowX;if(e!==document.scrollingElement&&!/auto|scroll/.test(o))return 0;return axis==='y'?e.scrollHeight-e.clientHeight:e.scrollWidth-e.clientWidth;};
 for(const e of [document.scrollingElement,...document.querySelectorAll('body *')]){if(!e||e.closest?.('[hidden]'))continue;const r=e.getBoundingClientRect?.();if(e!==document.scrollingElement&&(!r||r.width<24||r.height<24))continue;
  if(e!==document.scrollingElement){const cs=getComputedStyle(e);if(cs.visibility==='hidden'||cs.display==='none')continue;if(e.matches('textarea,select,input,pre,code'))continue;}
  const y=scrolls(e,'y'),x=scrolls(e,'x');if(y<=1&&x<=1)continue;
  let inner='';if(y>1)for(let p=e.parentElement;p&&p!==document.documentElement;p=p.parentElement)if(scrolls(p,'y')>1){inner=name(p);break;}
  out.push({el:name(e),y:Math.max(0,Math.round(y)),x:Math.max(0,Math.round(x)),h:Math.round(e.clientHeight),inside:inner});}
 return out;})()`;
const suffix=Math.random().toString(16).slice(2,6);
const click=sel=>js(`document.querySelector(${JSON.stringify(sel)})?.click()`);
const closeAll=()=>js('document.querySelector("#closeLobbyConnect")?.click();document.querySelectorAll(".modal-bg").forEach(m=>m.remove());document.querySelector(".channel-sheet [data-close]")?.click();document.querySelector(".notify-center")?.remove();0');
const settings=tab=>async()=>{await click((await js('Boolean(document.querySelector("#leave"))'))?'#settings':'#lobbySettings');await wait(450);await click(`.settings-modal-v55 [data-settings-tab="${tab}"]`);await wait(200);};
const LOBBY=[['lobby',null],['settings: Звук',settings('audio')],['settings: Голос',settings('voice')],['settings: Уведомления',settings('interface')],['settings: Клавиши',settings('keys')],['settings: Приложение',settings('app')],['settings: Сеть',settings('diagnostics')],
 ['server window',async()=>{await click('#lobbyServer');await wait(450);}],['help',async()=>{await click('#lobbyHow');await wait(350);}],['events',async()=>{await click('[data-schedule-open]');await wait(350);}],['channel',async()=>{await click('.channel-link:not(.schedule-link)');await wait(500);}]];
const ROOM=[['room',null],['room chat',async()=>{await js('if(!document.querySelector("#chatComposer")?.getClientRects().length)document.querySelector("#chatToggle")?.click()');await wait(500);}],['room settings',settings('room')],['room centre',async()=>{await click('#roomCenterHeader');await wait(350);}],
 ['soundboard',async()=>{await click('#soundboard');await wait(450);}],['invite',async()=>{await click('#copy');await wait(350);}]];
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();a.webContents.setAudioMuted(true);
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
 await js(`for(const k of ['voxora-glass-intro','voxora-field-hint','voxora-first-run-v2','voxora-hint-wrist','voxora-hint-pda'])localStorage.setItem(k,'1');localStorage.setItem('voxora-name','Пегма');localStorage.setItem('voxora-hints','0');
  sessionStorage.setItem('voxora-termlink-boot','1');sessionStorage.setItem('voxora-pda-boot','1');localStorage.setItem('voxora-design-v1',${JSON.stringify(JSON.stringify({surface:THEME,accent:'#d9a441',radius:14,mode:SCHEME}))});location.reload()`);
 await until(()=>js(`document.documentElement.dataset.design===${JSON.stringify(THEME)}&&Boolean(document.querySelector("#lobbyJoinByAddress"))`),'Themed lobby');await wait(1500);
 const problems=[],all=[];
 const judge=(size,screen,list)=>{for(const s of list){const tag=`${size} ${screen}: ${s.el}`;all.push(`${tag} — scrolls ${s.y}px down${s.x?`, ${s.x}px sideways`:''} (area ${s.h}px)${s.inside?' inside '+s.inside:''}`);
  if(s.el==='PAGE'){problems.push(`PAGE     ${tag}: the page itself scrolls by ${s.y||s.x}px`);continue;}
  if(s.x>1)problems.push(`SIDEWAYS ${tag}: ${s.x}px`);
  if(s.y>1&&s.y<28)problems.push(`USELESS  ${tag}: only ${s.y}px (area ${s.h}px)`);
  if(s.y>=28&&s.inside)problems.push(`DOUBLE   ${tag}: scrolls ${s.y}px inside ${s.inside}`);}};
 for(const [w,h] of SIZES){
  a.setContentSize(w,h);await wait(700);const size=`${w}x${h}`,got=await js('[innerWidth,innerHeight]');if(Math.abs(got[0]-w)>4||Math.abs(got[1]-h)>4){console.log(`SKIP ${size}: the window became ${got.join('x')}`);continue;}
  for(const [name,open] of LOBBY){await closeAll();await wait(150);if(open)await open();judge(size,name,await js(SCAN));
   if(SHOTS&&SHOTS.split(',').includes(name)){a.webContents.invalidate();await wait(200);fs.writeFileSync(path.join(out,`Scroll-${THEME}-${size}-${name.replace(/[^a-zа-я0-9]+/gi,'-')}.png`),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}}
  await closeAll();await click('#lobbyJoinByAddress');await until(()=>js('Boolean(document.querySelector("#room"))'),'Form');
  await js(`for(const [id,v] of [['name','Пегма'],['room','scroll-${suffix}']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
  await until(()=>js('Boolean(document.querySelector("#leave"))'),'Room');await wait(1200);
  for(const [name,open] of ROOM){await closeAll();await wait(150);if(open)await open();judge(size,name,await js(SCAN));
   if(SHOTS&&SHOTS.split(',').includes(name)){a.webContents.invalidate();await wait(200);fs.writeFileSync(path.join(out,`Scroll-${THEME}-${size}-${name.replace(/[^a-zа-я0-9]+/gi,'-')}.png`),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}}
  await closeAll();await click('#leave');await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby again');await wait(3400);
 }
 if(LIST)for(const x of all)console.log('SCROLL '+x);
 const uniq=[...new Set(problems)];for(const p of uniq)console.log('BAD '+p);
 console.log(`SUMMARY ${THEME}-${SCHEME}: ${all.length} scrolling areas seen on ${SIZES.length} sizes, problems ${uniq.length}`);
 if(!uniq.length){console.log(`PASS: no useless scrolling (${THEME}-${SCHEME}) — nothing scrolls by a few pixels, nothing scrolls sideways, no double bars, the page itself does not scroll`);code=0;}else console.log('FAIL: '+uniq.length+' scrolling problems');
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

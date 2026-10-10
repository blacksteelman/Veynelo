// 12.0 block 8: every window of the app is built the same way — the title at one size and one distance from the
// edge, the close button drawn (not a text «×»), one size, in one corner; no text below 12 px; the window stays
// inside the screen. VOXORA_THEME / VOXORA_SCHEME pick the look, VOXORA_FIELD_SIZE=WxH the window size,
// VOXORA_WINDOWS_DUMP=1 prints the raw numbers of every window instead of judging them.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {auditScan} from './audit-scan.mjs';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-windows-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
const THEME=process.env.VOXORA_THEME||'',SCHEME=process.env.VOXORA_SCHEME||'dark',[W,H]=(process.env.VOXORA_FIELD_SIZE||'1280x800').split('x').map(Number),TAG=`${THEME||'default'}${SCHEME==='light'?'-light':''}-${W}x${H}`;
const DUMP=process.env.VOXORA_WINDOWS_DUMP==='1',SHOTS=process.env.VOXORA_WINDOWS_SHOTS==='1';
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=(w,s)=>w.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=120){for(let i=0;i<tries;i++){if(await fn())return true;await wait(100);}throw Error('Timeout: '+label);}
const suffix=Math.random().toString(16).slice(2,6),problems=[],seen=[];
const ROOT='.modal-bg:last-of-type .modal,.modal-bg:last-of-type > *';
const MEASURE=`(()=>{const bg=[...document.querySelectorAll('.modal-bg')].pop();if(!bg)return null;const w=bg.querySelector('.modal')||bg.firstElementChild;if(!w)return null;
  const r=w.getBoundingClientRect(),t=w.querySelector('h3,h2'),tr=t?.getBoundingClientRect(),ts=t?getComputedStyle(t):null;
  const x=[...w.querySelectorAll('button')].find(b=>(/^Закрыть/.test(b.getAttribute('aria-label')||'')||b.textContent.trim()==='×')&&b.getClientRects().length),xr=x?.getBoundingClientRect(),xs=x?getComputedStyle(x):null;
  const acts=[...w.querySelectorAll('button.primary,button.secondary-button,button.danger,.conv-dialog-actions button,footer button')].filter(b=>b.getClientRects().length&&!b.closest('header')).map(b=>Math.round(b.getBoundingClientRect().height));
  return {cls:String(w.className).replace(/^modal\\s*/,'').slice(0,40),box:[Math.round(r.left),Math.round(r.top),Math.round(r.right),Math.round(r.bottom)],vw:innerWidth,vh:innerHeight,radius:getComputedStyle(w).borderTopLeftRadius,
    title:t?{fs:parseFloat(ts.fontSize),fw:ts.fontWeight,left:Math.round(tr.left-r.left),top:Math.round(tr.top-r.top)}:null,
    close:x?{w:Math.round(xr.width),h:Math.round(xr.height),right:Math.round(r.left+w.clientLeft+w.clientWidth-xr.right),top:Math.round(xr.top-r.top),glyph:parseFloat(xs.fontSize)>0&&!x.querySelector('svg')?x.textContent.trim():'',fs:xs.fontSize}:null,
    acts:[...new Set(acts)]};})()`;
async function look(name){
 await wait(450);const m=await js(a,MEASURE);if(!m){problems.push(`${name}: did not open`);return;}
 const small=(await js(a,auditScan(12,ROOT))).filter(x=>!/ 0px /.test(x));seen.push({name,...m,small});
 if(DUMP)console.log(`${name.padEnd(16)} ${m.cls.padEnd(28)} title ${m.title?`${m.title.fs}/${m.title.fw} @${m.title.left},${m.title.top}`:'—'}  close ${m.close?`${m.close.w}x${m.close.h} r${m.close.right} t${m.close.top} «${m.close.glyph}»`:'—'}  acts ${m.acts.join('/')||'—'}  r ${m.radius}  small ${small.length}${small.length?' e.g. '+small.slice(0,3).join(' | '):''}`);
 if(m.box[0]<-2||m.box[1]<-2||m.box[2]>m.vw+2||m.box[3]>m.vh+2)problems.push(`${name}: leaves the window ${m.box.join(',')} of ${m.vw}x${m.vh}`);
 for(const p of small)problems.push(`${name}: ${p}`);
 if(m.close){if(m.close.glyph)problems.push(`${name}: close button is a text glyph «${m.close.glyph}»`);
  if(Math.abs(m.close.w-36)>1||Math.abs(m.close.h-36)>1)problems.push(`${name}: close button ${m.close.w}x${m.close.h}, expected 36x36`);}
 if(SHOTS){a.webContents.invalidate();await wait(150);fs.writeFileSync(path.join(out,`Win-${TAG}-${name.replace(/[^a-zа-я0-9]+/gi,'-')}.png`),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
}
const shut=()=>js(a,'document.querySelectorAll(".modal-bg").forEach(m=>{(m.querySelector("[data-close],[data-feature-close],#closeModal")||{click(){}}).click();m.remove();});document.querySelector(".notify-center")?.remove();0');
async function show(name,opener,ready='.modal-bg'){
 await shut();await wait(120);await js(a,opener).catch(e=>problems.push(`${name}: opener failed ${e.message}`));
 try{await until(()=>js(a,`Boolean(document.querySelector(${JSON.stringify(ready)}))`),name,40);}catch{problems.push(`${name}: did not open`);return;}
 await look(name);}
const click=sel=>`(()=>{const el=document.querySelector(${JSON.stringify(sel)});if(!el)throw Error('no '+${JSON.stringify(sel)});el.click();})()`;
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop',200);
 a.setContentSize(W,H);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 await until(()=>js(a,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby',200);
 await js(a,`for(const k of ['voxora-glass-intro','voxora-field-hint','voxora-first-run-v2','voxora-hint-wrist','voxora-hint-pda'])localStorage.setItem(k,'1');0`);
 if(THEME){await js(a,`sessionStorage.setItem('voxora-termlink-boot','1');sessionStorage.setItem('voxora-pda-boot','1');localStorage.setItem('voxora-design-v1',${JSON.stringify(JSON.stringify({surface:THEME,accent:'#d9a441',radius:14,mode:SCHEME}))});location.reload()`);
  await until(()=>js(a,`document.documentElement.dataset.design===${JSON.stringify(THEME)}&&Boolean(document.querySelector("#lobbyJoinByAddress"))`),'Themed lobby',200);}
 await wait(1800);await shut();
 const sidebar=async()=>{if(await js(a,'!document.querySelector("[data-friends-nav]")?.getClientRects().length'))await js(a,'document.querySelector("#mobileNavToggle,#sidebarToggle,.mobile-nav-toggle,[data-sidebar-toggle]")?.click()');await wait(250);};
 // ---- lobby ----
 await sidebar();await show('account',click('[data-friends-nav] [data-account-open]'),'.account-modal form');
 const name='Окна'+suffix;
 await js(a,`(()=>{document.querySelector('.account-modal [data-mode=register]').click();const f=document.querySelector('.account-modal form');f.name.value=${JSON.stringify(name)};f.password.value='пароль-${suffix}';f.requestSubmit();})()`);
 await until(()=>js(a,`document.querySelector('[data-friends-nav] .friends-me span')?.textContent===${JSON.stringify(name)}`),'Signed in');
 await show('profile',click('[data-friends-nav] [data-profile-edit]'));
 await show('sign-in code',click('[data-friends-nav] [data-account-code]'));
 await show('schedule',click('[data-schedule-open]'));
 await show('search',click('[data-global-search]'));
 await show('saved',click('[data-saved-open]'));
 await show('settings',click('#lobbySettings'));
 await show('help',click('#lobbyHow'));
 await show('server',click('#lobbyServer'));
 if(await js(a,'Boolean(document.querySelector("#lobbyQuickSetup"))'))await show('first run',click('#lobbyQuickSetup'));
 await show('palette',`document.dispatchEvent(new KeyboardEvent('keydown',{key:'k',code:'KeyK',ctrlKey:true,bubbles:true}))`,'.command-palette');
 await show('keys',`(async()=>{document.dispatchEvent(new KeyboardEvent('keydown',{key:'k',code:'KeyK',ctrlKey:true,bubbles:true}));await new Promise(r=>setTimeout(r,300));[...document.querySelectorAll('.command-item')].find(b=>/Назначить свои клавиши/.test(b.textContent)).click();})()`,'.keymap-dialog');
 await show('appearance',`(async()=>{document.dispatchEvent(new KeyboardEvent('keydown',{key:'k',code:'KeyK',ctrlKey:true,bubbles:true}));await new Promise(r=>setTimeout(r,300));([...document.querySelectorAll('.command-item')].find(b=>/Оформлени|Профиль|Внешн/.test(b.textContent))||document.querySelector('#lobbyProfile,#openAppearance,[data-open-appearance]')).click();})()`,'.profile-studio-bg');
 // ---- room ----
 await shut();await js(a,click('#lobbyJoinByAddress'));await until(()=>js(a,'Boolean(document.querySelector("#room"))'),'Join form');
 await js(a,`for(const [id,v] of [['name',${JSON.stringify(name)}],['room','windows-${suffix}']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js(a,'Boolean(document.querySelector("#leave"))'),'Room',200);await wait(600);
 await show('invite',click('#copy'));
 await show('room view',click('#roomViewQuick'));
 await show('room centre',click('#roomCenterHeader'));
 await show('room events',click('#eventsRail'));
 await show('shortcuts',`document.dispatchEvent(new KeyboardEvent('keydown',{key:'?',code:'Slash',shiftKey:true,bubbles:true}))`);
 await show('soundboard',click('#soundboard'));
 await show('room settings',click('#settings'));
 await show('watch together',click('#watchTogetherButton'),'.watch-start');
 await shut();
 // One device for all: the same title size, the same place of the title and of the close button.
 const mode=list=>{const c=new Map();for(const v of list)c.set(v,(c.get(v)||0)+1);return [...c].sort((x,y)=>y[1]-x[1])[0]?.[0];};
 const titled=seen.filter(s=>s.title&&!/command-palette|first-run|profile-studio/.test(s.cls)),closed=seen.filter(s=>s.close);
 const fs0=mode(titled.map(s=>s.title.fs)),left0=mode(titled.map(s=>s.title.left)),cr=mode(closed.map(s=>s.close.right)),ct=mode(closed.map(s=>s.close.top));
 // 15.0: settings are a page with its own large title (decided by the owner) — its title is not held to the windows' size and offset
 for(const s of titled){if(s.name==='settings')continue;if(s.title.fs!==fs0)problems.push(`${s.name}: title ${s.title.fs}px, the others ${fs0}px`);if(Math.abs(s.title.left-left0)>1)problems.push(`${s.name}: title starts at ${s.title.left}px, the others at ${left0}px`);}
 for(const s of closed){if(Math.abs(s.close.right-cr)>1||Math.abs(s.close.top-ct)>1)problems.push(`${s.name}: close button at right ${s.close.right}/top ${s.close.top}, the others ${cr}/${ct}`);}
 const acts=mode(seen.flatMap(s=>s.acts));for(const s of seen)for(const h of s.acts)if(Math.abs(h-acts)>2)problems.push(`${s.name}: a button ${h}px high, the others ${acts}px`);
 const uniq=[...new Set(problems)];
 if(uniq.length){console.log(`== ${TAG}: ${uniq.length}`);uniq.slice(0,DUMP?400:60).forEach(x=>console.log('  '+x));console.log('FAIL: '+uniq.length+' problems in '+seen.length+' windows');}
 else{console.log(`PASS: ${seen.length} windows (${TAG}) — title ${fs0}px at ${left0}px, close button 36x36 drawn at ${cr}/${ct}, buttons ${acts}px, nothing below 12px, all inside the screen`);code=0;}
}catch(e){console.error(e);problems.forEach(x=>console.log('  '+x));}finally{app.emit('before-quit');app.exit(code);}}
run();

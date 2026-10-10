// Nothing lies on anything else — on every screen, in every theme, at every window size.
// Six people in a room, one window walks through the screens; on each screen every size is checked:
//  • layout columns (side panels, room, chat / people panel), header, bottom bar, device keys do not intersect;
//  • every visible control is hit in five points (centre + four corners) — nothing unrelated covers it;
//  • no control lies under the window buttons (top-right 140 × 34); nothing sticks out of the window;
//  • the page has no horizontal scroll; button text is not cut without an ellipsis.
// Defaults are a quick set. Full matrix: VOXORA_NO_OVERLAP_THEMES=all VOXORA_NO_OVERLAP_SIZES=all.
//   VOXORA_NO_OVERLAP_THEMES=glass-dark,olive-dark   VOXORA_NO_OVERLAP_SIZES=1024x700,1784x1080
//   VOXORA_NO_OVERLAP_SCREENS=lobby,field,chat       (names as printed)
import {app,BrowserWindow,ipcMain,screen} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-nooverlap-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
const ALL_THEMES=['glass-dark','glass-light','olive-dark'];
const ALL_SIZES=['900x640','940x700','1024x700','1100x1000','1280x800','1366x768','1600x900','1784x1080','1920x1080','2560x1440'];
const pick=(v,all,quick)=>!v?quick:v==='all'?all:v.split(',').map(x=>x.trim()).filter(Boolean);
const THEMES=pick(process.env.VOXORA_NO_OVERLAP_THEMES,ALL_THEMES,['glass-dark','glass-light','olive-dark']);
const SIZES=pick(process.env.VOXORA_NO_OVERLAP_SIZES,ALL_SIZES,['1024x700','1280x800','1920x1080']);
const ONLY=process.env.VOXORA_NO_OVERLAP_SCREENS?process.env.VOXORA_NO_OVERLAP_SCREENS.split(','):null;
const NAMES=['Пегма','Андуча','Очень Длинное Имя Участника','Кот 🐈','Сталкер','Шестой'];
try{fs.rmSync(path.join(out,'NoOverlap-problems.txt'),{force:true});}catch{}
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=(w,s)=>w.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=200){for(let i=0;i<tries;i++){if(await fn())return true;await wait(100);}throw Error('Timeout: '+label);}
const soft=(fn,label,tries=40)=>until(fn,label,tries).catch(()=>false);
// Runs in the page. Returns a list of problems for the screen as it is now.
const CHECK=`(()=>{const W=innerWidth,H=innerHeight,bad=[];
  const vis=el=>{if(!el||!el.getClientRects().length)return false;if(el.checkVisibility&&!el.checkVisibility({contentVisibilityAuto:true,visibilityProperty:true,opacityProperty:true}))return false;const d=el.closest('details:not([open])');if(d&&!el.closest('summary'))return false;const s=getComputedStyle(el);return s.visibility!=='hidden'&&s.display!=='none'&&+s.opacity>0.02;};
  // What is really painted of a box: clipped by scrolling / hidden-overflow ancestors.
  const shown=el=>{const r=el.getBoundingClientRect();let v={left:r.left,top:r.top,right:r.right,bottom:r.bottom};for(let p=el.parentElement;p&&p!==document.body;p=p.parentElement){const ps=getComputedStyle(p);if(/auto|scroll|hidden|clip/.test(ps.overflowX+ps.overflowY)){const q=p.getBoundingClientRect();v={left:Math.max(v.left,q.left),top:Math.max(v.top,q.top),right:Math.min(v.right,q.right),bottom:Math.min(v.bottom,q.bottom)};}if(ps.position==='fixed')break;}return v;};
  const name=el=>(el.id?'#'+el.id:'')+(typeof el.className==='string'&&el.className.trim()?'.'+el.className.trim().split(/\\s+/)[0]:'')||el.tagName.toLowerCase();
  const label=el=>name(el)+' «'+((el.getAttribute('aria-label')||el.textContent||el.value||'').trim().replace(/\\s+/g,' ').slice(0,22))+'»';
  const lap=(p,q)=>{const x=Math.min(p.right,q.right)-Math.max(p.left,q.left),y=Math.min(p.bottom,q.bottom)-Math.max(p.top,q.top);return x>2&&y>2?[Math.round(x),Math.round(y)]:null;};
  const layer=[...document.querySelectorAll('.modal-bg,.profile-studio,main.lobby-v55.connect-open')].filter(vis).pop()||null;
  // 1. Layout blocks: columns of the shell, parts of the room column, device keys against the screen.
  if(!layer){
    const groups=[];
    for(const sel of ['.room-shell','.v55-workspace']){const box=document.querySelector(sel);if(box&&vis(box))groups.push([...box.children].filter(c=>vis(c)&&c.getBoundingClientRect().width>40&&c.getBoundingClientRect().height>40&&!c.matches('.channel-sheet,.toast-host,[hidden]')));}
    const room=document.querySelector('.room-app');if(room&&vis(room))groups.push([...room.querySelectorAll(':scope > .room-header, :scope .control-dock, :scope .live-field-host, :scope .people-grid')].filter(vis));
    const top=document.querySelector('.v55-topbar'),ws=document.querySelector('.v55-workspace');if(top&&ws&&vis(top)&&vis(ws))groups.push([top,ws]);
    for(const g of groups)for(let i=0;i<g.length;i++)for(let j=i+1;j<g.length;j++){if(g[i].contains(g[j])||g[j].contains(g[i]))continue;const o=lap(shown(g[i]),shown(g[j]));if(o)bad.push(name(g[i])+' пересекает '+name(g[j])+' на '+o[0]+'×'+o[1]+' px');}
    const appBox=document.getElementById('app').getBoundingClientRect();
    for(const sel of ['#vxPdaStrip','#vxWristKeys','#vxPdaKeys','#vxWrist .vx-knob','#vxWrist .vx-wheel','#vxWrist .vx-gauge']){const el=document.querySelector(sel);if(!el||!vis(el))continue;const r=el.getBoundingClientRect();
      const o=lap(r,appBox);if(o)bad.push(sel+' пересекает экран приложения на '+o[0]+'×'+o[1]+' px');if(r.left<-1||r.top<-1||r.right>W+1||r.bottom>H+1)bad.push(sel+' выходит за окно');}
  }
  // 2. Controls: five-point hit test, window buttons, window edges, cut text.
  const scope=layer||document.body,frame=document.documentElement.classList.contains('vx-own-frame')?{left:W-140,top:0,right:W,bottom:34}:null;
  const sheet=!layer&&[...document.querySelectorAll('.channel-sheet,.field-pop:not([hidden]),.emoji-picker')].filter(vis).pop();
  for(const el of scope.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea,[role=button],[role=tab],[role=slider],summary')){
    if(!vis(el)||el.disabled||el.closest('[aria-hidden=true],[inert]'))continue;
    let r=el.getBoundingClientRect();if(r.width<6||r.height<6)continue;
    // Visible part: clipped by scrolling / hidden-overflow ancestors and by the window.
    let v={left:r.left,top:r.top,right:r.right,bottom:r.bottom},fixed=getComputedStyle(el).position==='fixed';
    const up=n=>n.assignedSlot||n.parentElement||(n.getRootNode&&n.getRootNode().host)||null;
    for(let p=up(el);p&&!fixed;p=up(p)){const s=getComputedStyle(p);if(s.position==='fixed')fixed=true;
      if(/auto|scroll|hidden|clip/.test(s.overflowX+s.overflowY)){const q=p.getBoundingClientRect();v={left:Math.max(v.left,q.left),top:Math.max(v.top,q.top),right:Math.min(v.right,q.right),bottom:Math.min(v.bottom,q.bottom)};}}
    const cutByParent=v.right-v.left<r.width-1||v.bottom-v.top<r.height-1;
    v={left:Math.max(v.left,0),top:Math.max(v.top,0),right:Math.min(v.right,W),bottom:Math.min(v.bottom,H)};
    if(v.right-v.left<8||v.bottom-v.top<8){if(!cutByParent&&(r.right>W+2||r.bottom>H+2||r.left<-2||r.top<-2))bad.push(label(el)+' за пределами окна');continue;}
    if(!cutByParent&&(r.right>W+2||r.left<-2))bad.push(label(el)+' выходит за окно на '+Math.round(Math.max(r.right-W,-r.left))+' px');
    if(sheet&&!sheet.contains(el)&&lap(v,sheet.getBoundingClientRect()))continue;   // under an open side sheet on purpose
    if(frame){const o=lap(v,frame);if(o){const hit=document.elementFromPoint(Math.max(v.left,frame.left)+o[0]/2,Math.max(v.top,frame.top)+o[1]/2);if(hit&&(el.contains(hit)||hit.contains(el)))bad.push(label(el)+' под кнопками окна ('+o[0]+'×'+o[1]+' px)');}}
    const allPts=[['центр',(v.left+v.right)/2,(v.top+v.bottom)/2],['лев-верх',v.left+3,v.top+3],['прав-верх',v.right-3,v.top+3],['лев-низ',v.left+3,v.bottom-3],['прав-низ',v.right-3,v.bottom-3]];
    // 13.0: a button cut to a shape (the wedges of the «Зона» d-pad are triangles) is judged by its middle — the corners
    // of its box lie outside the shape and belong to its neighbours on purpose.
    const shape=getComputedStyle(el),round=/%/.test(shape.borderTopLeftRadius)?parseFloat(shape.borderTopLeftRadius)>=50:parseFloat(shape.borderTopLeftRadius)>=Math.min(v.right-v.left,v.bottom-v.top)/2-1;   // …and so is a round one
    const pts=shape.clipPath!=='none'||round?allPts.slice(0,1):allPts;
    for(const [where,x,y] of pts){const hit=document.elementFromPoint(x,y);if(!hit||el.contains(hit)||hit.contains(el))continue;
      if(hit.closest('label')&&hit.closest('label').contains(el))continue;                    // its own label / switch track
      let sticky=false;for(let e=hit;e&&e!==document.body;e=e.parentElement){const ps=getComputedStyle(e).position;if(ps==='sticky'){sticky=true;break;}}
      if(sticky||hit.closest('.voxora-toast,.toast-host,.screen-mini,[class*=screen-mini],.vx-case-hint'))continue;                                                                      // a sticky header over a scrolled list
      const hr=hit.getBoundingClientRect();if(hr.width<=r.width+2&&hr.height<=r.height+2&&el.parentElement&&el.parentElement.contains(hit))continue; // a badge on the control's corner
      bad.push(label(el)+' закрыта элементом '+name(hit)+' ('+where+')');break;}
    if(el.matches('button,[role=tab]')&&el.scrollWidth>el.clientWidth+2){const s=getComputedStyle(el);if(/hidden|clip/.test(s.overflowX)&&s.textOverflow!=='ellipsis'&&![...el.querySelectorAll('*')].some(c=>getComputedStyle(c).textOverflow==='ellipsis'))bad.push(label(el)+' — текст обрезан без многоточия');}
  }
  if(document.documentElement.scrollWidth>W+1||document.body.scrollWidth>W+1)bad.push('горизонтальная прокрутка страницы: '+Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)+' > '+W);
  return [...new Set(bad)];})()`;
const problems=[],skipped=new Set();let checks=0;
async function look(tag,screenName){
 if(ONLY&&!ONLY.includes(screenName))return;
 for(const size of SIZES){const [w,h]=size.split('x').map(Number);a.setContentSize(w,h);await wait(420);
  const got=await js(a,'[innerWidth,innerHeight]');if(Math.abs(got[0]-w)>4||Math.abs(got[1]-h)>4){skipped.add(`${size} (окно стало ${got[0]}x${got[1]})`);continue;}
  checks++;const list=await js(a,CHECK);
  for(const p of list)problems.push(`${tag} / ${size} / ${screenName}: ${p}`);
  if(list.length||process.env.VOXORA_NO_OVERLAP_SHOTS){   // VOXORA_NO_OVERLAP_SHOTS=1: a picture of every checked screen, not only of the bad ones
   a.webContents.invalidate();await wait(120);fs.writeFileSync(path.join(out,`NoOverlap-${tag}-${size}-${screenName}.png`),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}}
}
const closeAll=()=>js(a,'document.querySelectorAll(".modal-bg,.game-chooser,.pong,.mini-game").forEach(m=>m.remove());document.querySelector(".profile-studio [data-close],.profile-studio #closeAppearance")?.click();document.querySelector(".channel-sheet [data-close]")?.click();document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}));0');
async function join(w,name){await until(()=>js(w,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby '+name);
 await js(w,`document.querySelector('#lobbyJoinByAddress').click()`);await until(()=>js(w,'Boolean(document.querySelector("#room"))'),'Form '+name);
 await js(w,`for(const [id,v] of [['name',${JSON.stringify(name)}],['room','overlap']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js(w,'Boolean(document.querySelector("#leave"))'),'Room '+name);}
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 const area=screen.getPrimaryDisplay().workAreaSize;console.log('NOOVERLAP display',area.width+'x'+area.height,'themes',THEMES.length,'sizes',SIZES.length);
 a.setPosition(0,0);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 const origin=new URL(a.webContents.getURL()).origin;
 await until(()=>js(a,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
 await js(a,`for(const k of ['voxora-glass-intro','voxora-field-hint','voxora-first-run-v2','voxora-hint-wrist','voxora-hint-pda'])localStorage.setItem(k,'1');localStorage.setItem('voxora-seen-release','99.0');localStorage.setItem('voxora-room-view','field');0`);
 // Five more people stay in the room for the whole run.
 for(let i=1;i<NAMES.length;i++){const w=new BrowserWindow({show:false,width:900,height:700,webPreferences:{partition:'qa-overlap-'+i,backgroundThrottling:false}});w.setOpacity(0);w.setSkipTaskbar(true);w.showInactive();await w.loadURL(origin+'/');
  await js(w,`localStorage.setItem('voxora-field-hint','1');localStorage.setItem('voxora-first-run-v2','1')`);await join(w,NAMES[i]);await wait(600);}
 // A message with a reply in #общий, so that a thread exists.
 await js(a,'document.querySelector("[data-channel-open]").click()');await until(()=>js(a,'Boolean(document.querySelector(".channel-sheet textarea"))'),'Channel');
 const send=t=>js(a,`(()=>{const x=document.querySelector('.channel-sheet textarea');x.value=${JSON.stringify(t)};x.closest('form').requestSubmit();})()`);
 await send('Сообщение для проверки раскладки с https://example.com и довольно длинным текстом, чтобы строка переносилась');await until(()=>js(a,'Boolean(document.querySelector(".channel-sheet [data-act=reply]"))'),'Message');
 await js(a,'document.querySelector(".channel-sheet [data-act=reply]").click()');await send('Ответ в ветке');await soft(()=>js(a,'Boolean(document.querySelector(".channel-sheet .channel-thread-link"))'),'Thread link');
 await closeAll();
 ipcMain.removeHandler('voxora:screen-sources');ipcMain.handle('voxora:screen-sources',()=>[{id:'screen:qa',name:'Synthetic QA screen',thumbnail:''}]);
 ipcMain.removeHandler('voxora:select-screen-source');ipcMain.handle('voxora:select-screen-source',()=>true);
 for(const look_ of THEMES){const [theme,scheme]=look_.split('-'),tag=look_;const t0=Date.now(),before=problems.length;
  await js(a,`sessionStorage.setItem('voxora-termlink-boot','1');sessionStorage.setItem('voxora-pda-boot','1');sessionStorage.removeItem('voxora-session');localStorage.setItem('voxora-design-v1',${JSON.stringify(JSON.stringify({surface:theme,accent:'#ff8a5c',radius:14,mode:scheme}))});location.href=location.origin+'/'`);
  await until(()=>js(a,`document.documentElement.dataset.design===${JSON.stringify(theme)}&&Boolean(document.querySelector("#lobbyJoinByAddress"))`),'Theme '+tag);await wait(1900);
  await js(a,`navigator.mediaDevices.getDisplayMedia=async()=>{const c=document.createElement('canvas');c.width=1280;c.height=720;const x=c.getContext('2d');setInterval(()=>{x.fillStyle='#36516f';x.fillRect(0,0,1280,720);x.fillStyle='#fff';x.font='30px sans-serif';x.fillText('QA '+Date.now(),80,180);},100);return c.captureStream(20);};0`);
  // ---- lobby ----
  await look(tag,'lobby');
  await js(a,'document.querySelector("[data-channel-open]").click()');if(await soft(()=>js(a,'Boolean(document.querySelector(".channel-sheet"))'),'sheet')){await wait(400);await look(tag,'channel');
   await js(a,'document.querySelector(".channel-sheet .channel-thread-link")?.click()');await wait(400);await look(tag,'thread');}
  await closeAll();
  await js(a,'document.querySelector("#lobbySettings")?.click()');if(await soft(()=>js(a,'Boolean(document.querySelector(".settings-modal-v55"))'),'lobby settings')){
   for(const tab of await js(a,'[...document.querySelectorAll(".settings-modal-v55 [data-settings-tab]")].map(b=>b.dataset.settingsTab)')){await js(a,`document.querySelector('.settings-modal-v55 [data-settings-tab=${tab}]').click()`);await wait(300);await look(tag,'settings-'+tab);}}
  await closeAll();
  await js(a,`document.querySelector('#lobbyJoinByAddress').click()`);await until(()=>js(a,'Boolean(document.querySelector("#room"))'),'Form');await wait(300);await look(tag,'connect');
  // ---- room with six people ----
  await js(a,`for(const [id,v] of [['name',${JSON.stringify(NAMES[0])}],['room','overlap']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
  await until(()=>js(a,'Boolean(document.querySelector("#leave"))'),'Room');await soft(()=>js(a,`(document.querySelector('.r15-shell')?.shadowRoot.querySelectorAll('[data-r15-person]').length||0)>=${NAMES.length}`),'six people',120);await wait(1800);
  const setView=async v=>{await js(a,'document.querySelector("#roomViewQuick")?.click()');if(!await soft(()=>js(a,`Boolean(document.querySelector('[data-layout-pick=${v}]'))`),'view dialog'))return false;await js(a,`document.querySelector('[data-layout-pick=${v}]').click()`);await wait(250);await closeAll();await wait(700);return true;};
  await look(tag,'field');
  for(const v of ['grid','compact','stage'])if(await setView(v))await look(tag,v);
  await setView('field');
  await js(a,'if(!document.querySelector("#chatComposer")?.getClientRects().length)document.querySelector("#chatToggle")?.click()');await wait(600);await look(tag,'chat');
  await js(a,'document.querySelector("#closeChatPanel")?.click()');await wait(400);
  for(const [nm,open,sel] of [['room-settings','document.querySelector("#settings").click()','.settings-modal-v55'],['appearance','document.querySelector("#appearanceRail").click()','.modal-bg,.profile-studio'],['soundboard','document.querySelector("#soundboard").click()','.modal-bg'],['invite','document.querySelector("#copy").click()','.modal-bg'],['events','document.querySelector("#eventsRail").click()','.modal-bg'],['room-center','document.querySelector("#roomCenterHeader").click()','.modal-bg'],['watch','document.querySelector("#watchTogetherButton").click()','.modal-bg'],['view-dialog','document.querySelector("#roomViewQuick").click()','.modal-bg'],
    ['games','document.dispatchEvent(new KeyboardEvent("keydown",{key:"g",code:"KeyG",bubbles:true}))','.game-chooser']]){
   await closeAll();await wait(250);await js(a,open+';0').catch(()=>{});if(!await soft(()=>js(a,`Boolean(document.querySelector(${JSON.stringify(sel)}))`),nm,25))continue;await wait(450);await look(tag,nm);}
  await closeAll();await wait(300);
  for(const type of ['keyDown','char','keyUp'])a.webContents.sendInputEvent({type,keyCode:'?'});if(await soft(()=>js(a,'Boolean(document.querySelector(".modal-bg"))'),'shortcuts',15)){await wait(300);await look(tag,'shortcuts');}
  await closeAll();await wait(300);
  // ---- screen share: dialog, player, mini player ----
  await js(a,'document.querySelector("#shareScreen")?.click()');if(await soft(()=>js(a,'Boolean(document.querySelector(".screen-options-modal"))'),'share dialog',25)){await wait(300);await look(tag,'share-dialog');
   await js(a,'document.querySelector(".screen-options-modal [data-screen-start]").click()');if(await soft(()=>js(a,'Boolean(document.querySelector("[data-screen-source]"))'),'source',25)){await look(tag,'share-source');await js(a,'document.querySelector("[data-screen-source]").click()');
    if(await soft(()=>js(a,'Boolean(document.querySelector("[data-screen-audio-status]"))'),'player',60)){await wait(1200);await look(tag,'share-player');
     await js(a,'document.querySelector("[data-screen-mini]")?.click()');await wait(600);await look(tag,'share-mini');}}}
  await closeAll();
  await js(a,'document.querySelector("#leave").click()');await until(()=>js(a,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Back in the lobby');
  console.log('NOOVERLAP',tag.padEnd(16),`${problems.length-before} problems`,`${Math.round((Date.now()-t0)/1000)} s`);
  await wait(Math.max(0,3500-(Date.now()-t0)));   // 20 joins a minute per address
 }
 if(skipped.size)console.log('NOOVERLAP skipped sizes:',[...skipped].join('; '));
 const uniq=[...new Set(problems)];
 if(uniq.length){fs.writeFileSync(path.join(out,'NoOverlap-problems.txt'),uniq.join('\n'));console.log(`== ${uniq.length} problems (first 60; all in NoOverlap-problems.txt)`);uniq.slice(0,60).forEach(p=>console.log('  '+p));console.log('FAIL: '+uniq.length+' overlap problems');}
 else{console.log(`PASS: nothing overlaps — ${THEMES.length} looks × ${SIZES.length-skipped.size} sizes, ${checks} screen checks`);code=0;}
}catch(e){console.error(e);if(problems.length)[...new Set(problems)].slice(0,30).forEach(p=>console.log('  '+p));}finally{app.emit('before-quit');app.exit(code);}}
run();

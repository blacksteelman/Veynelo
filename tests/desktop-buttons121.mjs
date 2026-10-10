// 12.1 block 2: press every button. The test walks the screens and windows, finds every visible button and presses it
// with a REAL mouse click in its middle (so a transparent neighbour on top is felt, not bypassed). For each button:
//   • size of the press area (at least 32×32, or 24 high for text links inside a row);
//   • is its middle really its own (not covered by another element);
//   • does it have a name (text, aria-label or title);
//   • did anything happen after the press (page change, focus, request, sound, storage, file dialog, clipboard).
// Destructive buttons (leave, delete, reset, apply-with-reload, real file dialogs, real notifications) are not pressed.
// VOXORA_THEME / VOXORA_SCHEME pick the look. VOXORA_BUTTONS_LIST=1 prints every button, not only the problems.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-buttons-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
const THEME=process.env.VOXORA_THEME||'glass',SCHEME=process.env.VOXORA_SCHEME||'dark',LIST=process.env.VOXORA_BUTTONS_LIST==='1',ONLY=(process.env.VOXORA_BUTTONS_SCREENS||'').split(',').filter(Boolean);
let a,b,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=(s,w=a)=>w.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return true;await wait(100);}throw Error('Timeout: '+label);}
const suffix=Math.random().toString(16).slice(2,6),ROOM='buttons-'+suffix;
// Installed in the page after every load: counters of everything a press can cause, and stubs for things that must not really happen.
const HOOKS=`(()=>{if(window.__qa)return;const q=window.__qa={mut:0,calls:0,log:[]};const hit=n=>{q.calls++;if(q.log.length<6)q.log.push(n);};
 new MutationObserver(r=>{q.mut+=r.length;}).observe(document.documentElement,{subtree:true,childList:true,attributes:true,characterData:true});
 window.confirm=()=>{hit('confirm');return false;};window.alert=()=>hit('alert');window.prompt=()=>{hit('prompt');return null;};window.open=()=>{hit('open');return null;};
 const fc=HTMLInputElement.prototype.click;HTMLInputElement.prototype.click=function(){if(this.type==='file'){hit('file');return;}return fc.call(this);};
 if(HTMLInputElement.prototype.showPicker)HTMLInputElement.prototype.showPicker=function(){hit('picker');};
 const f=window.fetch;window.fetch=function(...x){hit('fetch');return f.apply(this,x);};
 const ls=Storage.prototype.setItem;Storage.prototype.setItem=function(...x){hit('storage');return ls.apply(this,x);};const lr=Storage.prototype.removeItem;Storage.prototype.removeItem=function(...x){hit('storage');return lr.apply(this,x);};
 for(const C of [window.OscillatorNode,window.AudioBufferSourceNode]){if(!C)continue;const s=C.prototype.start;C.prototype.start=function(...x){hit('sound');return s.apply(this,x);};}
 const pl=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(...x){hit('play');return pl.apply(this,x);};
 try{const w=navigator.clipboard.writeText.bind(navigator.clipboard);navigator.clipboard.writeText=t=>{hit('clipboard');return Promise.resolve();};void w;}catch{}
 document.addEventListener('focusin',()=>hit('focus'),true);
 const rf=Element.prototype.requestFullscreen;if(rf)Element.prototype.requestFullscreen=function(){hit('fullscreen');return Promise.resolve();};
 if(navigator.mediaDevices?.getDisplayMedia)navigator.mediaDevices.getDisplayMedia=()=>{hit('display');return Promise.reject(new DOMException('qa','NotAllowedError'));};
 location.reload=()=>hit('reload');
})()`;
// The list of buttons inside a root, with what can be seen without pressing.
const SCAN=root=>`(()=>{const r=document.querySelector(${JSON.stringify(root)});if(!r)return null;const seen=new Map(),out=[];
 const SKIP_LABEL=/Удалить|Выйти|Сбросить|Очистить|Покинуть|Заблокир|Перезапус|Обновить прилож|Установить|Экспорт|Импорт|Закрыть комнату|Убрать фото|Убрать облож|Выбрать источник/i;
 const SKIP_SEL='#leave,#settingsClaimOwner,#notifyTest,#resetSettingsSection,[data-audio-profile],[data-autojoin-now],[data-settings-tab],[data-studio-tab],[data-design-preset],[data-first-preset],[data-screen-source],[data-recent-room],.directory-card *,[data-server-connect],#desktopServerConnect,#desktopServerLocal,[data-account-logout],[data-look-scheme],[data-design-mode],a[href^="http"]';
 for(const el of r.querySelectorAll('button,[role=button],summary,a.primary,label.toggle-row,.toggle-row>input,.vx-pda-key,#vxWristKeys>*,.vx-pip-tabs>*,[role=tab]')){
  if(el.closest('[hidden],[aria-hidden=true]'))continue;const rect=el.getBoundingClientRect();if(rect.width<2||rect.height<2)continue;const cs=getComputedStyle(el);if(cs.visibility==='hidden'||cs.display==='none'||+cs.opacity<.05||cs.pointerEvents==='none')continue;
  if(el.matches('.toggle-row>input'))continue;
  const text=(el.getAttribute('aria-label')||el.textContent||el.getAttribute('title')||'').replace(/\\s+/g,' ').trim().slice(0,46);
  const id=el.id?'#'+el.id:(typeof el.className==='string'&&el.className.trim()?'.'+el.className.trim().split(/\\s+/)[0]:el.tagName.toLowerCase());
  const base=id+'|'+text,n=(seen.get(base)||0)+1;seen.set(base,n);const key=base+'|'+n;el.dataset.qaKey=key;
  out.push({key,label:text,id,w:Math.round(rect.width),h:Math.round(rect.height),named:Boolean(text),disabled:el.disabled||el.getAttribute('aria-disabled')==='true',
   skip:el.matches(SKIP_SEL)||SKIP_LABEL.test(text)||Boolean(el.closest('.screen-source-list,.desktop-source-list,.emoji-picker'))});}
 return out;})()`;
// Where to press and whether that point is the button's own.
const AIM=key=>`(()=>{const el=[...document.querySelectorAll('[data-qa-key]')].find(x=>x.dataset.qaKey===${JSON.stringify(key)});if(!el)return null;el.scrollIntoView({block:'center',inline:'center'});
 const r=el.getBoundingClientRect(),x=Math.round(r.left+r.width/2),y=Math.round(r.top+r.height/2);if(x<0||y<0||x>innerWidth||y>innerHeight)return {off:true};
 const top=document.elementFromPoint(x,y),own=top&&(el.contains(top)||top.contains(el)&&top.closest('label')===el.closest('label')&&Boolean(el.closest('label')));
 const name=e=>e?(e.id?'#'+e.id:(typeof e.className==='string'&&e.className.trim()?'.'+e.className.trim().split(/\\s+/)[0]:e.tagName.toLowerCase())):'?';
 window.__qa.mut=0;window.__qa.calls=0;window.__qa.log=[];window.__qaState=[el.getAttribute('aria-pressed'),el.getAttribute('aria-expanded'),el.className,el.querySelector?.('input')?.checked,document.activeElement===el];
 const region=e=>{for(;e;e=e.parentElement){const v=getComputedStyle(e).webkitAppRegion;if(v&&v!=='none')return v;}return 'none';};return {x,y,drag:region(top)==='drag',own:Boolean(own),cover:own?'':name(top)+' in '+name(top?.parentElement)+' in '+name(top?.parentElement?.parentElement)+' «'+(top?.textContent||'').trim().slice(0,30)+'»'};})()`;
const AFTER=key=>`(()=>{const q=window.__qa||{mut:0,calls:0,log:[]};const el=[...document.querySelectorAll('[data-qa-key]')].find(x=>x.dataset.qaKey===${JSON.stringify(key)});
 const now=el?[el.getAttribute('aria-pressed'),el.getAttribute('aria-expanded'),el.className,el.querySelector?.('input')?.checked,document.activeElement===el]:null;
 return {mut:q.mut,calls:q.calls,log:q.log,gone:!el,state:JSON.stringify(now)!==JSON.stringify(window.__qaState)};})()`;
const press=async(x,y)=>{a.webContents.sendInputEvent({type:'mouseMove',x,y});await wait(40);a.webContents.sendInputEvent({type:'mouseDown',x,y,button:'left',clickCount:1});await wait(30);a.webContents.sendInputEvent({type:'mouseUp',x,y,button:'left',clickCount:1});};
const tidy=keep=>js(`(()=>{const bgs=[...document.querySelectorAll('.modal-bg')];for(const m of bgs.slice(${keep}))m.remove();
 for(const s of ['.voxora-toast','.field-pop','.notify-center','.emoji-picker','.vx-autojoin','.game-chooser','.pong','.mini-game','.screen-more-menu','.channel-menu','.vx-case-hint'])document.querySelectorAll(s).forEach(x=>{if(s==='.field-pop'){x.hidden=true;}else x.remove();});
 ${keep===0?`document.querySelector('.channel-sheet [data-close]')?.click();`:''}document.activeElement?.blur?.();return document.querySelectorAll('.modal-bg').length;})()`);
const inRoom=()=>js('Boolean(document.querySelector("#leave"))');
async function boot(w){await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress")||document.querySelector("#leave"))',w),'App');await js(HOOKS,w);}
async function toLobby(){if(await inRoom()){await js('document.querySelector("#leave").click()');await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');await wait(600);}await tidy(0);}
async function toRoom(){if(!(await inRoom())){await tidy(0);await js(`document.querySelector('#lobbyJoinByAddress').click()`);await until(()=>js('Boolean(document.querySelector("#room"))'),'Form');
 await js(`for(const [id,v] of [['name','Пегма'],['room',${JSON.stringify(ROOM)}]]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(inRoom,'Room');await wait(900);}await tidy(0);}
const click=sel=>js(`document.querySelector(${JSON.stringify(sel)})?.click()`);
const settingsTab=tab=>async()=>{await click((await inRoom())?'#settings':'#lobbySettings');await until(()=>js('Boolean(document.querySelector(".settings-modal-v55 [data-settings-tab=about]"))'),'Settings');await click(`.settings-modal-v55 [data-settings-tab="${tab}"]`);await wait(150);};
const palette=text=>async()=>{await js(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'k',code:'KeyK',ctrlKey:true,bubbles:true}))`);await wait(300);await js(`[...document.querySelectorAll('.command-item')].find(b=>${text}.test(b.textContent))?.click()`);await wait(400);};
// name, where (lobby/room), how to open (null = the screen itself), root of the buttons, how many windows are part of the screen
const SCREENS=[
 ['lobby','lobby',null,'#app',0],
 ['settings: Звук','lobby',settingsTab('audio'),'.settings-modal-v55',1],['settings: Голос','lobby',settingsTab('voice'),'.settings-content',1],['settings: Видео','lobby',settingsTab('video'),'.settings-content',1],
 ['settings: Трансляция','lobby',settingsTab('share'),'.settings-content',1],['settings: Уведомления','lobby',settingsTab('interface'),'.settings-content',1],['settings: Клавиши','lobby',settingsTab('keys'),'.settings-content',1],
 ['settings: Вид','lobby',settingsTab('look'),'.settings-content',1],['settings: Приложение','lobby',settingsTab('app'),'.settings-content',1],['settings: Сеть','lobby',settingsTab('diagnostics'),'.settings-content',1],['settings: О приложении','lobby',settingsTab('about'),'.settings-content',1],
 ['server window','lobby',async()=>{await click('#lobbyServer');await wait(400);},'.desktop-server-modal',1],
 ['help','lobby',async()=>{await click('#lobbyHow');await wait(300);},'.andu-info-modal',1],
 ['appearance','lobby',palette('/Оформлени|Внешн/'),'.profile-studio',1],
 ['keys window','lobby',palette('/Назначить свои клавиши/'),'.keymap-dialog',1],
 ['events','lobby',async()=>{await click('[data-schedule-open]');await wait(300);},'.schedule-dialog',1],
 ['search','lobby',async()=>{await click('[data-global-search]');await wait(300);},'.conv-dialog',1],
 ['notification centre','lobby',async()=>{await click('[data-notify-center]');await wait(300);},'.notify-center',0],
 ['channel','lobby',async()=>{await click('.channel-link:not(.schedule-link)');await wait(500);},'.channel-sheet',0],
 ['room','room',null,'#app',0],
 ['room chat','room',async()=>{await js('if(!document.querySelector("#chatComposer")?.getClientRects().length)document.querySelector("#chatToggle")?.click()');await wait(500);},'#workspaceChat,.vox-chat-panel',0],
 // 15.0: the old field's person popover is gone; the person's card of the new room lives in a shadow root and is pressed by desktop-rooms12 / desktop-call-quality / desktop-voice12
 ['room settings','room',settingsTab('room'),'.settings-content',1],
 ['room centre','room',async()=>{await click('#roomCenterHeader');await wait(300);},'.room-center-modal',1],
 ['invite','room',async()=>{await click('#copy');await wait(300);},'.invite-modal',1],
 ['room view','room',async()=>{await click('#roomViewQuick');await wait(300);},'.room-view-dialog',1],
 ['soundboard','room',async()=>{await click('#soundboard');await wait(400);},'.soundboard-modal',1],
 ['share dialog','room',async()=>{await js(`[...document.querySelectorAll('.control-dock button')].find(b=>/Экран/.test(b.textContent))?.click()`);await wait(500);},'.screen-options-modal',1],
 ['device keys (Terminal)','room',null,'#vxWristKeys',0],['device knobs (Terminal)','room',null,'#vxWrist',0],['device keys (Zone)','room',null,'#vxPdaKeys',0],['device strip (Zone)','room',null,'#vxPdaStrip',0],['device tabs (Terminal)','room',null,'.vx-pipbar',0],
 ['shortcuts','room',async()=>{await click('#settings');await wait(400);await click('#openShortcuts');await wait(400);},'.shortcuts-modal',1],
];
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();a.webContents.setAudioMuted(true);
 const origin=new URL(a.webContents.getURL()).origin;
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
 await js(`for(const k of ['voxora-glass-intro','voxora-field-hint','voxora-first-run-v2','voxora-hint-wrist','voxora-hint-pda'])localStorage.setItem(k,'1');localStorage.setItem('voxora-name','Пегма');localStorage.setItem('voxora-hints','0');
  sessionStorage.setItem('voxora-termlink-boot','1');sessionStorage.setItem('voxora-pda-boot','1');localStorage.setItem('voxora-design-v1',${JSON.stringify(JSON.stringify({surface:THEME,accent:'#d9a441',radius:14,mode:SCHEME}))});location.reload()`);
 await until(()=>js(`document.documentElement.dataset.design===${JSON.stringify(THEME)}&&Boolean(document.querySelector("#lobbyJoinByAddress"))`),'Themed lobby');await wait(1500);await boot(a);await tidy(0);
 // a second person, so that the room has someone to press on
 b=new BrowserWindow({show:false,width:900,height:700,webPreferences:{partition:'qa-buttons-b',backgroundThrottling:false}});b.setOpacity(0);b.setSkipTaskbar(true);b.showInactive();b.webContents.setAudioMuted(true);await b.loadURL(origin+'/');
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))',b),'Lobby B');await js(`localStorage.setItem('voxora-first-run-v2','1');localStorage.setItem('voxora-field-hint','1');document.querySelectorAll('.modal-bg').forEach(m=>m.remove());document.querySelector('#lobbyJoinByAddress').click()`,b);
 await until(()=>js('Boolean(document.querySelector("#room"))',b),'Form B');await js(`for(const [id,v] of [['name','Андуча'],['room',${JSON.stringify(ROOM)}]]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`,b);
 await until(()=>js('Boolean(document.querySelector("#leave"))',b),'Room B');
 const rows=[],problems=[];let pressed=0,skipped=0,disabled=0;
 for(const [name,where,open,root,keep] of SCREENS){
  if(ONLY.length&&!ONLY.some(o=>name.includes(o)))continue;
  const ensure=async()=>{await js(HOOKS);if(where==='room')await toRoom();else await toLobby();await tidy(0);if(open){await open();await wait(150);}return js(`Boolean(document.querySelector(${JSON.stringify(root)}))`);};
  if(!(await ensure())){if(!name.startsWith('device '))problems.push(`${name}: did not open (${root})`);continue;}
  const done=new Set();let guard=0,shotTaken=false;
  for(;;){
   if(guard++>90)break;
   let list=await js(SCAN(root));
   if(!list||(await js('document.querySelectorAll(".modal-bg").length'))!==keep||Boolean(await inRoom())!==(where==='room')){if(!(await ensure())){problems.push(`${name}: could not come back to the screen`);break;}list=await js(SCAN(root));if(!list)break;}
   if(!shotTaken&&process.env.VOXORA_BUTTONS_SHOTS==='1'){shotTaken=true;a.webContents.invalidate();await wait(150);fs.writeFileSync(path.join(out,`Buttons-${THEME}-${name.replace(/[^a-zа-я0-9]+/gi,'-')}.png`),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
   const next=list.find(x=>!done.has(x.key));if(!next)break;done.add(next.key);
   const row={screen:name,id:next.id,label:next.label||next.id,size:`${next.w}×${next.h}`,note:[]};
   if(!next.named)row.note.push('NO NAME');
   if((next.w<32||next.h<32)&&!(next.h>=24&&next.w>=44))row.note.push('SMALL');
   if(next.disabled){disabled++;row.note.push('disabled');rows.push(row);continue;}
   if(next.skip){skipped++;row.note.push('not pressed (destructive or leaves the screen)');rows.push(row);continue;}
   await js('document.querySelectorAll(".voxora-toast").forEach(x=>x.remove())');let aim=await js(AIM(next.key));for(let i=0;i<6&&aim&&!aim.off;i++){await wait(130);const again=await js(AIM(next.key));if(!again||again.off||(again.x===aim.x&&again.y===aim.y)){aim=again;break;}aim=again;}if(!aim){row.note.push('vanished before the press');rows.push(row);continue;}
   if(aim.off){row.note.push('OFF SCREEN');rows.push(row);continue;}
   if(!aim.own)row.note.push('COVERED by '+aim.cover);if(aim.drag)row.note.push('IN THE WINDOW DRAG STRIP');
   await press(aim.x,aim.y);pressed++;await wait(380);
   const res=await js(AFTER(next.key));
   const reacted=res.gone||res.state||res.calls>0||res.mut>2;await js('document.querySelectorAll(".field-pop").forEach(x=>x.hidden=true);document.querySelectorAll(".voxora-toast,.emoji-picker,.screen-more-menu").forEach(x=>x.remove())');
   if(!reacted&&aim.own){
    const again=await js(AIM(next.key));
    if(again&&!again.off){await press(again.x,again.y);await wait(420);const r2=await js(AFTER(next.key));
     row.note.push(r2.gone||r2.state||r2.calls>0||r2.mut>2?'ONLY THE SECOND PRESS WORKED':'NOTHING HAPPENED');}
    else row.note.push('NOTHING HAPPENED');}
   row.effect=res.gone?'screen changed':res.state?'state':res.log.join(',')||(res.mut>2?'page':'');
   rows.push(row);
  }
 }
 const bad=rows.filter(r=>r.note.some(n=>/^[A-Z ]{4,}/.test(n)));
 if(LIST)for(const r of rows)console.log(`BTN ${r.screen.padEnd(24)} ${String(r.label).padEnd(46)} ${r.size.padEnd(9)} ${(r.effect||'').padEnd(16)} ${r.note.join('; ')}`);
 for(const r of bad)console.log(`BAD ${r.screen.padEnd(24)} ${String(r.label).padEnd(46)} ${r.id.padEnd(22)} ${r.size.padEnd(9)} ${r.note.filter(n=>/^[A-Z ]{4,}/.test(n)).join('; ')}`);
 for(const p of problems)console.log('BAD '+p);
 console.log('REDELIVERED after a redraw: '+await js('window.__voxoraClickGuard?.redelivered??-1'));console.log(`SUMMARY ${THEME}-${SCHEME}: ${rows.length} buttons on ${new Set(rows.map(r=>r.screen)).size} screens — pressed ${pressed}, not pressed ${skipped}, disabled ${disabled}; problems ${bad.length+problems.length}`);
 if(bad.length+problems.length===0){console.log(`PASS: every button (${THEME}-${SCHEME}) — ${pressed} pressed with a real click: each has a name, a press area of at least 32 px, is not covered, and reacts`);code=0;}
 else console.log('FAIL: '+(bad.length+problems.length)+' buttons with problems');
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

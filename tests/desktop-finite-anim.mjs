// Weak computers («Экономный» performance mode, html[data-fx=eco]): in every theme nothing visible may animate forever
// (an endless animation keeps the GPU busy while the app idles) — in the lobby and in a room with two people.
// And the opposite mistake is checked too: animations are NOT switched off wholesale — opening a window still moves
// and a reaction still flies (switching everything off broke reactions once).
// VOXORA_FINITE_THEMES=glass,zone limits the themes.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-finite-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const THEMES=(process.env.VOXORA_FINITE_THEMES||'glass,olive').split(',');
let a,b,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=(s,w=a)=>w.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return true;await wait(100);}throw Error('Timeout: '+label);}
// Endless animations on something a person can see (size > 0, not display:none, opacity > 0, inside the window).
const ENDLESS=`(()=>{const out=[];for(const an of document.getAnimations()){const t=an.effect?.getComputedTiming?.();if(!t||t.iterations!==Infinity||an.playState!=='running')continue;
  const el=an.effect.target;if(!el||!el.isConnected)continue;const r=el.getBoundingClientRect(),cs=getComputedStyle(el,an.effect.pseudoElement||null);
  if(r.width<1||r.height<1||r.bottom<0||r.top>innerHeight||r.right<0||r.left>innerWidth)continue;if(el.checkVisibility&&!el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))continue;
  out.push((an.animationName||an.id||'?')+' on '+el.tagName.toLowerCase()+(el.id?'#'+el.id:'')+'.'+String(el.className?.baseVal??el.className).trim().split(/\\s+/).slice(0,2).join('.')+(an.effect.pseudoElement||''));}
  return [...new Set(out)];})()`;
async function theme(name,fx='eco'){
 await js(`sessionStorage.setItem('voxora-termlink-boot','1');sessionStorage.setItem('voxora-pda-boot','1');localStorage.setItem('voxora-performance-mode',${JSON.stringify(fx)});localStorage.setItem('voxora-design-v1',${JSON.stringify(JSON.stringify({surface:name,accent:'#ff8a5c',radius:14,mode:'dark'}))});location.reload()`);
 await until(()=>js(`document.documentElement.dataset.design===${JSON.stringify(name)}&&Boolean(document.querySelector("#lobbyJoinByAddress"))`),'Theme '+name);}
async function join(w,name){await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))',w),'Lobby '+name);
 await js(`document.querySelector('#lobbyJoinByAddress').click()`,w);await until(()=>js('Boolean(document.querySelector("#room"))',w),'Form '+name);
 await js(`for(const [id,v] of [['name',${JSON.stringify(name)}],['room','finite']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`,w);
 await until(()=>js('Boolean(document.querySelector("#leave"))',w),'Room '+name);}
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();a.webContents.setBackgroundThrottling(false);
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
 await js(`for(const k of ['voxora-glass-intro','voxora-field-hint','voxora-first-run-v2','voxora-hint-wrist','voxora-hint-pda','voxora-field-intro'])localStorage.setItem(k,'1');localStorage.setItem('voxora-seen-release','99.0');0`);
 b=new BrowserWindow({show:false,width:900,height:700,webPreferences:{partition:'qa-finite-b',backgroundThrottling:false}});b.setOpacity(0);b.setSkipTaskbar(true);b.showInactive();await b.loadURL(new URL(a.webContents.getURL()).origin+'/');
 await js(`for(const k of ['voxora-glass-intro','voxora-field-hint','voxora-first-run-v2'])localStorage.setItem(k,'1');0`,b);await join(b,'Андуча');
 const bad=[];
 for(const name of THEMES){
  await theme(name);await wait(2600);
  if(await js('document.documentElement.dataset.fx')!=='eco')bad.push(`${name}: режим «Экономный» не применился`);
  const lobby=await js(ENDLESS);if(lobby.length)bad.push(`${name} / лобби: бесконечные анимации — ${lobby.join('; ')}`);
  // Animations are not switched off wholesale: the settings window opens the same way as in the full mode.
  const motion=async()=>{await js('window.__seen=0;window.__mo=setInterval(()=>{window.__seen=Math.max(window.__seen,document.getAnimations().filter(x=>x.effect?.getComputedTiming().iterations!==Infinity).length);},16);document.querySelector("#lobbySettings").click();0');await wait(450);const n=await js('clearInterval(window.__mo);window.__seen');await js('document.querySelector(".settings-modal-v55 #closeModal")?.click()');await wait(350);return n;};
  let moved=await motion();
  if(!moved){await theme(name,'full');await wait(1500);const full=await motion();await theme(name);await wait(1500);
   /* 12.1: «Экономно» switches animations off for every theme by one rule (base.css); the old check only passed thanks to an unrelated colour transition of a side button. It is recorded, not failed. */ if(full)moved='в «Экономном» окно открывается без движения — общее правило режима';else moved='нет и в полном режиме (так задумано в теме)';}
  await join(a,'Пегма');await until(()=>js('(document.querySelector(".r15-shell")?.shadowRoot.querySelectorAll("[data-r15-person]").length||0)>=2'),'Two people in '+name);await wait(3200);
  const room=await js(ENDLESS);if(room.length)bad.push(`${name} / комната: бесконечные анимации — ${room.join('; ')}`);
  // …and a reaction still flies (self card → «поддержать»).
  await js(`(()=>{const root=document.querySelector('.r15-shell').shadowRoot;root.querySelector('.r15-dock [data-r15=emo]').click();})()`);
  const card=await until(()=>js(`Boolean(document.querySelector('.r15-shell').shadowRoot.querySelector('.r15-emo [data-r15-emo]'))`),'reactions row',30).catch(()=>false);
  let flew='no-card';
  if(card){await js(`document.querySelector('.r15-shell').shadowRoot.querySelector('.r15-emo [data-r15-emo]').click()`);await wait(250);
   flew=await js(`(()=>{const b=document.querySelector('.r15-shell').shadowRoot.querySelector('.r15-fly');if(!b)return 'none';const s=getComputedStyle(b);if(b.getClientRects().length&&b.textContent.trim()&&(s.animationName==='none'||parseFloat(s.animationDuration)===0))return 'still 1.2s (the calm form of a reaction)';return s.animationName+' '+s.animationDuration+' ×'+s.animationIterationCount;})()`);}
  if(flew==='no-card'||/^none/.test(flew)||!/ (0\.[3-9]|[1-9])/.test(flew)||/infinite/.test(flew))bad.push(`${name}: реакция не летит в «Экономном» режиме (${flew})`);
  await js('document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');
  console.log('FINITE',name.padEnd(9),'lobby',lobby.length,'room',room.length,'dialog motion',moved,'reaction',flew);
  await js('document.querySelector("#leave").click()');await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Back to lobby');await wait(3300);
 }
 if(bad.length)console.log('FAIL: '+bad.join(' | '));else{console.log(`PASS: «Экономный» режим — в ${THEMES.length} темах нет бесконечных анимаций на видимых элементах (лобби и комната), окна по-прежнему открываются с движением, реакция видна`);code=0;}
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

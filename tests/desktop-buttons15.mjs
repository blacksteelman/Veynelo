// 15.0: every control of the new screens («Дом», the room, the chat beside it, a person's card) can be found by a person:
// it has a name (text, aria-label or title), it is big enough to press, and nothing lies over its middle.
// The new screens live in shadow roots, which the older audits (desktop-buttons121, desktop-no-overlap) cannot see into.
// Looks: the main theme (dark, light) and «Олива»; sizes: a desktop window and a phone.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-buttons15-')));
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const LOOKS=[['glass','dark'],['glass','light'],['olive','dark']],SIZES=[[1280,800],[390,844]];
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn().catch(()=>false))return;await wait(100);}throw Error('Timeout: '+label);}
// Runs in the page: looks at every control inside the shadow roots of the new screens.
const AUDIT=`(()=>{const W=innerWidth,H=innerHeight,bad=[];let seen=0;
 const up=n=>n.assignedSlot||n.parentElement||(n.getRootNode&&n.getRootNode().host)||null;
 const deep=(x,y)=>{let el=document.elementFromPoint(x,y);for(let i=0;i<8&&el&&el.shadowRoot;i++){const inner=el.shadowRoot.elementFromPoint(x,y);if(!inner||inner===el)break;el=inner;}return el;};
 const within=(el,box)=>{for(let n=el;n;n=up(n))if(n===box)return true;return false;};
 for(const shell of document.querySelectorAll('.h15-shell')){const root=shell.shadowRoot;if(!root||!shell.getClientRects().length)continue;
  for(const el of root.querySelectorAll('button,a[href],[role=button],input,select,textarea')){
   const cs=getComputedStyle(el),r=el.getBoundingClientRect();if(cs.visibility==='hidden'||cs.display==='none'||r.width<1||r.height<1||el.disabled||el.hidden||el.type==='file')continue;
   // the part that can really be seen: cut by scrolling ancestors (through slots and shadow hosts) and by the window
   let v={l:r.left,t:r.top,r:r.right,b:r.bottom},gone=false;
   for(let p=up(el);p&&p!==shell;p=up(p)){const s=getComputedStyle(p);if(s.display==='none'||s.visibility==='hidden'||Number(s.opacity)===0){gone=true;break;}if(/auto|scroll|hidden|clip/.test(s.overflowX+s.overflowY)){const q=p.getBoundingClientRect();v={l:Math.max(v.l,q.left),t:Math.max(v.t,q.top),r:Math.min(v.r,q.right),b:Math.min(v.b,q.bottom)};}}
   v={l:Math.max(v.l,0),t:Math.max(v.t,0),r:Math.min(v.r,W),b:Math.min(v.b,H)};if(gone||v.r-v.l<6||v.b-v.t<6)continue;   // scrolled away or in a closed drawer: not on screen now
   seen++;const name=(el.getAttribute('aria-label')||el.title||el.textContent||el.placeholder||'').replace(/\\s+/g,' ').trim(),what=el.tagName.toLowerCase()+(el.dataset.h15?'[h15='+el.dataset.h15+']':el.dataset.r15?'[r15='+el.dataset.r15+']':'.'+String(el.className).split(' ')[0])+' «'+name.slice(0,22)+'»';
   if(!name)bad.push(what+': no name');
   if(Math.min(r.width,r.height)<22&&!/^(input|select|textarea)$/.test(el.tagName.toLowerCase()))bad.push(what+': only '+Math.round(r.width)+'×'+Math.round(r.height)+' px');
   const hit=deep((v.l+v.r)/2,(v.t+v.b)/2);
   if(hit&&!within(hit,el)&&!within(el,hit)){
    const over=sel=>{for(let n=hit;n;n=up(n))if(n.matches&&n.matches(sel))return n;return null;};
    if(over('.r15-pop,.r15-emo'))continue;   // an open card lies over the stage on purpose
    const bar=over('.h15-tabs,.r15-dock');let free=false;
    if(bar){const need=bar.getBoundingClientRect().height;for(let p=up(el);p&&p!==shell;p=up(p)){const cs2=getComputedStyle(p);if(/auto|scroll/.test(cs2.overflowY)&&p.scrollHeight>p.clientHeight+4&&parseFloat(cs2.paddingBottom)>=need-2){free=true;break;}}}
    if(!free)bad.push(what+': covered by '+hit.tagName.toLowerCase()+'.'+String(hit.className).split(' ')[0]+(bar?' (a fixed bar, and the list under it cannot be scrolled clear)':''));}
  }}
 return {seen,bad};})()`;
(async()=>{const problems=[];let total=0;try{
 await import('../desktop/main.mjs');await until(async()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setMinimumSize(300,300);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Home');
 const look=async(tag,screen)=>{await wait(350);const r=await js(AUDIT);total+=r.seen;if(r.seen<3)problems.push(`${tag} / ${screen}: only ${r.seen} controls found — the screen did not open`);for(const b of r.bad)problems.push(`${tag} / ${screen}: ${b}`);console.log('BUTTONS15',tag.padEnd(22),screen.padEnd(12),'controls',String(r.seen).padStart(3),'problems',r.bad.length);};
 for(const [theme,scheme] of LOOKS)for(const [w,h] of SIZES){const tag=`${theme}-${scheme} ${w}x${h}`;
  a.setContentSize(w,h);
  await js(`for(const k of ['voxora-glass-intro','voxora-field-hint','voxora-first-run-v2'])localStorage.setItem(k,'1');localStorage.setItem('voxora-seen-release','99.0');localStorage.setItem('voxora-hints','0');localStorage.setItem('voxora-name','Пегма');localStorage.setItem('voxora-design-v1',JSON.stringify({mode:${JSON.stringify(scheme)},surface:${JSON.stringify(theme)},accent:'#ff8a5c',density:'balanced',textSize:14,radius:18}));location.reload();0`);
  await wait(700);await until(()=>js(`document.documentElement.dataset.design===${JSON.stringify(theme)}&&Boolean(document.querySelector('.h15-shell'))&&innerWidth===${w}`),'Look '+tag);await wait(1200);
  await js('document.querySelectorAll(".modal-bg").forEach(m=>m.remove());0');
  await look(tag,'home');
  // the room, with three other people
  await js('document.querySelector("#lobbyJoinByAddress").click();0');await until(()=>js('Boolean(document.querySelector("#room"))'),'Form '+tag);
  await js(`for(const [id,v] of [['name','Пегма'],['room','b15-${theme}-${scheme}-${w}']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();0`);
  await until(()=>js('Boolean(document.querySelector(".r15-shell"))'),'Room '+tag);
  await js(`(async()=>{for(const n of ['Андуча','Мира'])await fetch('/api/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({roomId:'b15-${theme}-${scheme}-${w}',roomTitle:'b15',name:n})});return 1;})()`);
  await until(()=>js('document.querySelector(".r15-shell").shadowRoot.querySelectorAll("[data-r15-person]").length>=3'),'Three people '+tag);await wait(700);
  await look(tag,'room');
  await js('document.querySelector(".r15-shell").shadowRoot.querySelector("[data-r15-person]:not(.is-self)").click();0');await until(()=>js('(()=>{const p=document.querySelector(".r15-shell").shadowRoot.querySelector(".r15-pop");return Boolean(p&&!p.hidden&&p.innerHTML.trim())})()'),'Card '+tag);
  await look(tag,'person card');
  await js('document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}));0');await wait(250);
  await js('document.querySelector(".r15-shell").shadowRoot.querySelector("[data-r15=chat]").click();0');await until(()=>js('document.querySelector(".r15-shell").shadowRoot.querySelector(".h15").classList.contains("has-chat")'),'Chat '+tag);
  await look(tag,'chat open');
  await js('document.querySelector("#leave").click();0');await until(()=>js('!document.querySelector(".r15-shell")&&Boolean(document.querySelector(".h15-shell"))'),'Back home '+tag);await wait(7000);   // the server allows 20 joins a minute from one address
 }
 const out=process.env.VOXORA_QA_OUT||os.tmpdir();try{fs.writeFileSync(path.join(out,'Buttons15.txt'),problems.join('\n'));}catch{}
 if(problems.length){for(const p of problems.slice(0,60))console.log('BAD '+p);console.log(`FAIL: ${problems.length} controls of the new screens have problems (${total} looked at)`);}
 else{console.log(`PASS: the new screens — ${total} controls on «Дом», in the room, in a person's card and beside the chat, in ${LOOKS.length} looks and ${SIZES.length} sizes: each has a name, is big enough and is not covered`);code=0;}
}catch(e){for(const p of problems.slice(0,60))console.log('BAD '+p);console.error('FAIL: '+(e?.stack||e));}finally{app.emit('before-quit');app.exit(code);}})();

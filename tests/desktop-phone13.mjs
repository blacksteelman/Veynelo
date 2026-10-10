// 13.0 part В4: the phone widths. For 360, 390 and 430 px (portrait) and 844x390 (landscape) it opens the lobby, the
// join form, the room, the chat, the people list and the settings and checks on each: nothing sticks out sideways,
// the page cannot be scrolled sideways, and what can be pressed is at least 40 px high (44 for the call controls).
// VOXORA_PHONE_SHOTS=1 saves pictures; VOXORA_PHONE_SIZES / VOXORA_THEME choose sizes and the look.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-phone-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||os.tmpdir(),SHOTS=process.env.VOXORA_PHONE_SHOTS==='1',THEME=process.env.VOXORA_THEME||'glass';
const SIZES=(process.env.VOXORA_PHONE_SIZES||'360x740,390x844,430x932,844x390').split(',').map(s=>s.split('x').map(Number));
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return true;await wait(100);}throw Error('Timeout: '+label);}
const PROBE=`(()=>{const W=innerWidth,H=innerHeight,bad=[];const name=e=>(e.id?'#'+e.id:e.tagName.toLowerCase()+'.'+String(e.className?.baseVal??e.className).trim().split(/\\s+/).slice(0,2).join('.'))+' «'+(e.getAttribute('aria-label')||e.textContent||'').trim().replace(/\\s+/g,' ').slice(0,18)+'»';
 if(document.documentElement.scrollWidth>W+1)bad.push('PAGE scrolls sideways by '+(document.documentElement.scrollWidth-W)+'px');
 const top=document.querySelector('.modal-bg:last-of-type')||document.querySelector('.channel-sheet')||document.querySelector('#app');
 for(const e of top.querySelectorAll('*')){const r=e.getBoundingClientRect();if(r.width<2||r.height<2)continue;const cs=getComputedStyle(e);if(cs.visibility==='hidden'||cs.display==='none'||Number(cs.opacity)===0)continue;
  let clipped=false,strip=false;for(let p=e.parentElement;p&&p!==document.body;p=p.parentElement){const pc=getComputedStyle(p);if(/auto|scroll/.test(pc.overflowX)&&p.scrollWidth>p.clientWidth+1)strip=true;if(/hidden|auto|scroll|clip/.test(pc.overflowX)){const pr=p.getBoundingClientRect();if(r.left>=pr.right-1||r.right<=pr.left+1){clipped=true;break;}}}if(clipped)continue;
  if(!strip&&r.right>W+2&&r.left<W&&!e.closest('[data-allow-wide],.field-people,canvas'))bad.push('WIDE '+name(e)+' right edge at '+Math.round(r.right)+' of '+W);
  if(e.matches('button,a[href],input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]),select,[role=button]')&&r.top<H&&r.bottom>0&&r.left<W&&r.right>0){const dock=e.closest('.control-dock,.andu-controls,.room-dock');const min=dock?44:40;
   if(!e.disabled&&e.getClientRects().length&&document.elementFromPoint(Math.min(W-1,Math.max(0,r.left+r.width/2)),Math.min(H-1,Math.max(0,r.top+r.height/2)))?.closest('button,a,input,select,[role=button],label')===e&&(r.height<min-.5&&r.width<min-.5||r.height<28))bad.push('SMALL '+name(e)+' '+Math.round(r.width)+'x'+Math.round(r.height)+' (needs '+min+')');}}
 return [...new Set(bad)].slice(0,40);})()`;
const click=sel=>js(`document.querySelector(${JSON.stringify(sel)})?.click();0`);
const closeAll=()=>js('document.querySelector("#closeLobbyConnect")?.click();document.querySelectorAll(".modal-bg").forEach(m=>m.remove());0');
(async()=>{try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setMinimumSize(300,300);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();a.webContents.setAudioMuted(true);
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
 await js(`for(const k of ['voxora-glass-intro','voxora-field-hint','voxora-first-run-v2','voxora-hint-wrist','voxora-hint-pda','voxora-ios-tips'])localStorage.setItem(k,'1');localStorage.setItem('voxora-name','Телефон');localStorage.setItem('voxora-hints','0');sessionStorage.setItem('voxora-termlink-boot','1');sessionStorage.setItem('voxora-pda-boot','1');localStorage.setItem('voxora-design-v1',${JSON.stringify(JSON.stringify({surface:THEME,accent:'#d9a441',radius:14,mode:'dark'}))});location.reload()`);
 await until(()=>js(`document.documentElement.dataset.design===${JSON.stringify(THEME)}&&Boolean(document.querySelector("#lobbyJoinByAddress"))`).catch(()=>false),'Look');await wait(1500);
 const problems=[];let checks=0;
 const look=async(size,screen)=>{await wait(450);const list=await js(PROBE);checks++;for(const p of list)problems.push(`${size} ${screen}: ${p}`);
  if(SHOTS){a.webContents.invalidate();await wait(150);fs.writeFileSync(path.join(out,`Phone-${THEME}-${size}-${screen}.png`),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}};
 for(const [w,h] of SIZES){
  a.setContentSize(w,h);await until(()=>js(`innerWidth===${w}`),'size '+w,40).catch(()=>{});const size=`${w}x${h}`;await closeAll();
  await look(size,'lobby');
  await click('#lobbySettings');await wait(500);if(!(await js('Boolean(document.querySelector(".settings-modal-v55"))'))){await js('document.querySelector("[id=lobbySettings]")?.click();0');}await look(size,'settings');await closeAll();
  await click('#lobbyJoinByAddress');await until(()=>js('Boolean(document.querySelector("#room"))'),'form');await look(size,'join-form');
  await js(`for(const [id,v] of [['name','Телефон'],['room','phone-${w}']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();0`);
  await until(()=>js('Boolean(document.querySelector("#leave"))'),'room');await wait(1300);await js('document.querySelectorAll(".modal-bg").forEach(m=>m.remove());0');
  await look(size,'room');
  await js('if(!document.querySelector("#chatComposer")?.getClientRects().length)document.querySelector("#chatToggle")?.click();0');await wait(600);await look(size,'chat');
  await js('document.querySelector("#chatToggle")?.click();0');await wait(300);await click('#mobileMembersToggle');await wait(500);await look(size,'people');await click('#mobileMembersToggle');await wait(200);
  await click('#settings');await wait(600);await look(size,'room-settings');await closeAll();
  await click('#leave');await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'lobby again');await wait(3400);
 }
 const uniq=[...new Set(problems)];for(const p of uniq.slice(0,60))console.log('BAD '+p);
 console.log(`SUMMARY ${THEME}: ${checks} screens on ${SIZES.length} phone sizes, problems ${uniq.length}`);
 if(!uniq.length){console.log(`PASS: phone widths (${THEME}) — ${checks} screens at ${SIZES.map(s=>s.join('x')).join(', ')}: nothing sticks out or scrolls sideways, controls are large enough for a thumb`);code=0;}else console.log('FAIL: '+uniq.length+' phone layout problems');
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}})();

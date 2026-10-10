// Own window frame: no Windows title strip, the window buttons float over the page in the theme's ink, the top strip
// drags the window. On every main screen and theme nothing pressable may lie under the window buttons
// (top-right 140 × 34 px) and pressable things are excluded from the drag strip.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-frame-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function shot(name){await wait(300);a.webContents.invalidate();await wait(150);fs.writeFileSync(path.join(out,name),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
// Pressable things whose visible box reaches into the window-button area.
const under=`(()=>{const W=innerWidth,area={l:W-140,t:0,r:W,b:34},bad=[];
  for(const el of document.querySelectorAll('button,a[href],input,select,textarea,[role=button],[role=tab],summary')){
    const r=el.getBoundingClientRect();if(r.width<4||r.height<4)continue;const s=getComputedStyle(el);if(s.visibility==='hidden'||s.display==='none'||+s.opacity===0||el.disabled)continue;
    const ix=Math.min(r.right,area.r)-Math.max(r.left,area.l),iy=Math.min(r.bottom,area.b)-Math.max(r.top,area.t);if(ix<=3||iy<=3)continue;
    const x=Math.max(r.left,area.l)+ix/2,y=Math.max(r.top,area.t)+iy/2,hit=document.elementFromPoint(x,y);if(!hit||!(el.contains(hit)||hit.contains(el)))continue;
    bad.push((el.id?'#'+el.id:(el.getAttribute('class')||el.tagName).split(' ')[0])+' «'+(el.getAttribute('aria-label')||el.textContent||'').trim().slice(0,24)+'» '+Math.round(ix)+'x'+Math.round(iy));}
  return [...new Set(bad)];})()`;
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
 // The shell: no title strip (the page is as tall as the window, give or take the resize border).
 const wb=a.getBounds(),cb=a.getContentBounds();
 assert.ok(wb.height-cb.height<=16,`no system title strip: window ${wb.height}, page ${cb.height}`);
 assert.equal(await js('document.documentElement.classList.contains("vx-own-frame")'),true,'the page knows it draws the frame');
 const strip=await js('(()=>{const el=document.getElementById("vxFrameDrag");if(!el)return null;const s=getComputedStyle(el),r=el.getBoundingClientRect();return {region:s.getPropertyValue("-webkit-app-region")||s.getPropertyValue("app-region"),h:r.height,w:r.width,pe:s.pointerEvents};})()');
 assert.ok(strip&&strip.region==='no-drag'&&strip.h===34&&strip.w>=1200&&strip.pe==='none','14.0.1: the strip itself does not drag: '+JSON.stringify(strip));
 await new Promise(r=>setTimeout(r,400));
 const pieces=await js('(()=>{const segs=[...document.querySelectorAll("#vxFrameDrag .vx-drag-seg")].map(s=>({l:s.getBoundingClientRect().left,r:s.getBoundingClientRect().right,region:getComputedStyle(s).getPropertyValue("-webkit-app-region")}));const over=[...document.querySelectorAll("button,a[href],input,select,[role=button]")].filter(b=>{const r=b.getBoundingClientRect();return r.width>2&&r.height>2&&r.top<34&&r.bottom>0&&getComputedStyle(b).visibility!=="hidden"&&segs.some(s=>!(s.r<=r.left||s.l>=r.right));}).map(b=>b.id||b.className);return {n:segs.length,drag:segs.every(s=>s.region==="drag"),width:segs.reduce((n,s)=>n+s.r-s.l,0),over};})()');
 assert.ok(pieces.n>=1&&pieces.drag&&pieces.width>=300,'14.0.1: the window can still be dragged by the empty part of the top: '+JSON.stringify(pieces));
 assert.deepEqual(pieces.over,[],'14.0.1: no drag piece lies over a button');
 const btn=await js('(()=>{const s=getComputedStyle(document.querySelector("#lobbyJoinByAddress"));return s.getPropertyValue("-webkit-app-region")||s.getPropertyValue("app-region");})()');
 assert.equal(btn,'no-drag','buttons are excluded from dragging');
 await js(`localStorage.setItem('voxora-glass-intro','1');localStorage.setItem('voxora-field-hint','1');localStorage.setItem('voxora-first-run-v2','1');localStorage.setItem('voxora-hint-wrist','1');localStorage.setItem('voxora-hint-pda','1')`);
 const bad=[];
 const check=async where=>{await wait(500);for(const p of await js(under))bad.push(`${where}: ${p}`);};
 for(const [theme,scheme] of [['glass','dark'],['glass','light'],['olive','dark']]){
  await js(`sessionStorage.setItem('voxora-termlink-boot','1');sessionStorage.setItem('voxora-pda-boot','1');sessionStorage.removeItem('voxora-session');localStorage.setItem('voxora-design-v1',${JSON.stringify(JSON.stringify({surface:theme,accent:'#ff8a5c',radius:14,mode:scheme}))});location.href=location.origin+'/'`);
  await until(()=>js(`document.documentElement.dataset.design===${JSON.stringify(theme)}&&Boolean(document.querySelector("#lobbyJoinByAddress"))`),'Theme '+theme);await wait(1600);
  const tag=`${theme}-${scheme}`;
  assert.ok(/^#[0-9a-f]{6}$/i.test(await js('(()=>{const v=getComputedStyle(document.documentElement).getPropertyValue("--frame-ink").trim();return v;})()')),tag+': the theme sets the ink of the window buttons');
  await check(tag+' lobby');await shot(`Frame-${tag}-lobby.png`);
  await js('document.querySelector("[data-channel-open]")?.click()');await until(()=>js('Boolean(document.querySelector(".channel-sheet"))'),'Channel sheet');
  await check(tag+' channel');await js('document.querySelector(".channel-sheet [data-close]").click()');
  await js(`document.querySelector('#lobbyJoinByAddress').click()`);await until(()=>js('Boolean(document.querySelector("#room"))'),'Form');await check(tag+' connect form');
  await js(`for(const [id,v] of [['name','Пегма'],['room','frame']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
  await until(()=>js('Boolean(document.querySelector("#leave"))'),'Room');await wait(1200);
  await check(tag+' room');await shot(`Frame-${tag}-room.png`);
  await js('if(!document.querySelector("#chatComposer")?.getClientRects().length)document.querySelector("#chatToggle")?.click()');await check(tag+' room with chat');
  await js('document.querySelector("#closeChatPanel")?.click()');await wait(300);
  await js('document.querySelector("#mobileMembersToggle,[data-members-toggle]")?.click()');await check(tag+' room, side panel toggled');
  await js('document.querySelector("#settings").click()');await until(()=>js('Boolean(document.querySelector(".settings-modal-v55"))'),'Settings');await check(tag+' settings');
  await js('document.querySelectorAll(".modal-bg").forEach(m=>m.remove())');
  await js('document.querySelector("#appearanceRail")?.click()');await wait(700);await check(tag+' appearance');
  await js('document.querySelectorAll(".modal-bg").forEach(m=>m.remove());document.querySelector(".profile-studio [data-close],.profile-studio #closeAppearance")?.click()');await wait(300);
  await js('document.querySelector("#leave").click()');await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Back in the lobby');await wait(3300);
 }
 const uniq=[...new Set(bad)];
 if(uniq.length){console.log('FAIL: under the window buttons — '+uniq.join(' | '));}
 else{console.log('PASS: own window frame — no system title strip, drag strip, buttons excluded, nothing pressable under the window buttons in 5 looks × 8 screens');code=0;}
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

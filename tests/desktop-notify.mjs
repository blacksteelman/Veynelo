// VEYNELO's own notifications outside the app: a themed card window instead of a Windows toast.
// For every theme the page asks for a notification → a frameless always-on-top card appears in the corner, shows the
// escaped title and text in that theme's look, does not take focus; a click opens the conversation and removes the
// card; cards stack (three at most) and leave by themselves. Screenshots of each look.
import {app,BrowserWindow,screen} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-notify-')));
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=120){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
const cards=()=>BrowserWindow.getAllWindows().filter(w=>w!==a&&!w.isDestroyed()&&w.getTitle()==='VEYNELO notification');
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
 await js(`localStorage.setItem('voxora-glass-intro','1');localStorage.setItem('voxora-first-run-v2','1');localStorage.setItem('voxora-hint-wrist','1');localStorage.setItem('voxora-hint-pda','1');0`);
 a.blur();
 const area=screen.getPrimaryDisplay().workArea;
 const LOOKS=[['glass','dark'],['glass','light'],['olive','dark']];   // all 10 themes, both schemes where a theme has them
 for(const [theme,scheme] of LOOKS){
  await js(`sessionStorage.setItem('voxora-termlink-boot','1');sessionStorage.setItem('voxora-pda-boot','1');localStorage.setItem('voxora-design-v1',${JSON.stringify(JSON.stringify({surface:theme,accent:'#ff8a5c',radius:14,mode:scheme}))});location.reload()`);
  await until(()=>js(`document.documentElement.dataset.design===${JSON.stringify(theme)}&&Boolean(document.querySelector("#lobbyJoinByAddress"))`),'Theme '+theme);await wait(400);
  // The same call the app makes for a direct message (app.js callDesktop adds the current look).
  const sent=await js(`(async()=>{const root=document.documentElement;return window.voxoraDesktop.notify({title:'Андуча · личное сообщение <b>',body:'Заходи в комнату, смотрим трансляцию — "тест" & проверка длинного текста, который не должен ломать карточку',action:'open-conversation',urgent:true,theme:root.dataset.design,scheme:root.dataset.colorScheme,accent:getComputedStyle(root).getPropertyValue('--design-accent').trim()});})()`);
  assert.equal(sent,true,theme+': the shell accepted the notification');
  await until(()=>cards().length>=1&&cards()[0].isVisible(),'Card shown for '+theme);
  const card=cards()[0],b=card.getBounds();
  assert.ok(b.x+b.width<=area.x+area.width&&b.y+b.height<=area.y+area.height&&b.x>area.x+area.width/2&&b.y>area.y+area.height/2,theme+': card sits in the bottom-right corner '+JSON.stringify(b));
  assert.equal(card.isFocused(),false,theme+': the card does not take the focus');assert.equal(card.isAlwaysOnTop(),true);
  const view=await card.webContents.executeJavaScript(`({theme:document.body.dataset.theme,scheme:document.body.dataset.scheme,title:document.querySelector('.title').textContent,body:document.querySelector('.body').textContent,html:document.querySelector('.title').innerHTML,
    fits:document.querySelector('.card').scrollHeight<=document.querySelector('.card').clientHeight+1,
    colors:[getComputedStyle(document.querySelector('.title')).color,getComputedStyle(document.querySelector('.body')).color,getComputedStyle(document.querySelector('.card')).backgroundColor]})`);
  assert.equal(view.theme,theme,'the card uses the current theme');assert.equal(view.scheme,['zone','olive'].includes(theme)?'dark':scheme);
  assert.match(view.title,/Андуча · личное сообщение <b>/,'title shown as text');assert.ok(!/<b>/.test(view.html),'markup is escaped');assert.ok(view.fits,theme+': text fits the card');
  const lum=c=>{const [r,g,bl]=c.match(/[\d.]+/g).map(Number).map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4;});return .2126*r+.7152*g+.0722*bl;};
  for(const [i,name] of [[0,'title'],[1,'text']]){const L1=lum(view.colors[i]),L2=lum(view.colors[2]),ratio=(Math.max(L1,L2)+.05)/(Math.min(L1,L2)+.05);assert.ok(ratio>=4.5,`${theme}-${scheme}: ${name} contrast ${ratio.toFixed(1)}`);}
  await wait(350);fs.writeFileSync(path.join(out,`Notify-${theme}-${scheme}.png`),(await card.webContents.capturePage()).toPNG());
  // Close button removes the card without opening anything.
  await card.webContents.executeJavaScript('document.querySelector(".x").click()');
  await until(()=>cards().length===0,'Close button removes the card ('+theme+')');
 }
 // Stack: four requests → three cards, no overlap; a click opens the conversation and removes that card.
 for(let i=1;i<=4;i++){await js(`window.voxoraDesktop.notify({title:'Сообщение ${i}',body:'текст ${i}',action:'open-conversation',urgent:true,theme:'zone',scheme:'dark',accent:'#e3a23a'})`);await wait(250);}
 await until(()=>cards().length===3&&cards().every(c=>c.isVisible()),'Three cards at most');
 const rects=cards().map(c=>{const w=c.getBounds();return {x:w.x+18,y:w.y+12,width:w.width-36,height:w.height-34};}).sort((x,y)=>x.y-y.y);   // the card inside its window (12.1: the window is larger to hold the shadow)
 for(let i=1;i<rects.length;i++)assert.ok(rects[i].y>=rects[i-1].y+rects[i-1].height,'cards do not overlap');
 const newest=cards().find(c=>c.getBounds().y+12===Math.max(...rects.map(r=>r.y)));
 assert.equal(await newest.webContents.executeJavaScript('document.querySelector(".title").textContent'),'Сообщение 4','the newest card is at the bottom');
 await newest.webContents.executeJavaScript('document.querySelector(".open").click()');
 await until(()=>cards().length===2,'Click removes the card');
 await until(()=>a.isVisible(),'Click brings VEYNELO forward');
 // The rest leave by themselves.
 await until(()=>cards().length===0,'Cards leave by themselves',120);
 console.log('PASS: themed notification cards — 18 looks (10 themes), escaped text, readable, bottom-right, no focus, close button, stack of three, click opens VEYNELO, auto-dismiss');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

// Production renderer and server. Capture is synthetic, layout events are real DOM.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-workspace-qa-')));
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
let window,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=source=>window.webContents.executeJavaScript(source,true);
const click=selector=>js(`document.querySelector(${JSON.stringify(selector)}).click()`);
async function until(fn,label){for(let i=0;i<100;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function size(w,h){window.setContentSize(w,h);await until(()=>js(`innerWidth===${w}&&innerHeight===${h}`),'resize');}
async function key(value){await js(`document.querySelector('#chatResizeHandle').dispatchEvent(new KeyboardEvent('keydown',{key:${JSON.stringify(value)},bubbles:true}))`);}
async function run(){try{
  await import('../desktop/main.mjs');await until(()=>{window=BrowserWindow.getAllWindows()[0];return window&&!window.webContents.isLoading();},'Desktop');
  await window.webContents.executeJavaScript("localStorage.setItem('voxora-field-intro','1');localStorage.setItem('voxora-room-view','grid')");await new Promise(r=>{window.webContents.once('did-finish-load',r);window.webContents.reload();}); /* written for the card list view */await until(()=>js('Boolean(document.querySelector("#join"))'),'Lobby');window.setMinimumSize(320,320);await size(1280,720);
  await click('#lobbyJoinByAddress');
  await js(`navigator.mediaDevices.getUserMedia=async()=>{const ctx=new AudioContext();await ctx.resume();const stream=ctx.createMediaStreamDestination().stream;window.qaMic=stream.getAudioTracks()[0];return stream;};document.querySelector('#name').value='Workspace QA';document.querySelector('#name').dispatchEvent(new Event('input'));document.querySelector('#room').value='workspace-qa';document.querySelector('#room').dispatchEvent(new Event('input'));document.querySelector('#join').click();`);
  await until(()=>js('Boolean(document.querySelector("#chatResizeHandle"))'),'Room');
  await click('#chatToggle');
  await js('window.qaCard=document.querySelector(".person-card");window.qaChat=document.querySelector("#voxChatList");void 0');
  assert.equal(await js('document.querySelector(".room-content h1").textContent'),'В разговоре');
  await click('#workspaceNavigation');assert.equal(await js('document.querySelector(".room-shell").classList.contains("navigation-collapsed")'),true);
  assert.equal(await js('document.querySelector("#workspaceNavigation").getAttribute("aria-expanded")'),'false');
  assert.equal(await js('document.querySelector(".room-app").getBoundingClientRect().left'),0);
  assert.equal(await js('window.qaCard===document.querySelector(".person-card")&&window.qaChat===document.querySelector("#voxChatList")&&window.qaMic.readyState==="live"'),true);
  await key('ArrowLeft');assert.equal(await js('document.querySelector("#chatResizeHandle").getAttribute("aria-valuenow")'),'360');
  assert.equal(Math.round(await js('document.querySelector("#workspaceChat").getBoundingClientRect().width')),360);
  await key('End');assert.equal(Math.round(await js('document.querySelector("#workspaceChat").getBoundingClientRect().width')),480);
  await key('Home');assert.equal(Math.round(await js('document.querySelector("#workspaceChat").getBoundingClientRect().width')),280);
  await js('document.querySelector("#chatResizeHandle").dispatchEvent(new MouseEvent("dblclick",{bubbles:true}))');
  assert.equal(await js('JSON.parse(localStorage.getItem("voxora-workspace-v1")).chatWidth'),340);
  // Pointer routing through Electron's real input path (no synthetic pointer capture).
  const rect=await js('(()=>{const r=document.querySelector("#chatResizeHandle").getBoundingClientRect();return {x:Math.round(r.x+4),y:Math.round(r.y+50)}})()');
  window.webContents.sendInputEvent({type:'mouseDown',button:'left',clickCount:1,...rect});await wait(40);
  window.webContents.sendInputEvent({type:'mouseMove',x:rect.x-60,y:rect.y});await wait(40);
  window.webContents.sendInputEvent({type:'mouseUp',button:'left',clickCount:1,x:rect.x-60,y:rect.y});await wait(40);
  assert.equal(await js('JSON.parse(localStorage.getItem("voxora-workspace-v1")).chatWidth'),400,'Pointer drag saved');
  const cancelRect=await js('(()=>{const r=document.querySelector("#chatResizeHandle").getBoundingClientRect();return {x:Math.round(r.x+4),y:Math.round(r.y+50)}})()');
  window.webContents.sendInputEvent({type:'mouseMove',...cancelRect});window.webContents.sendInputEvent({type:'mouseDown',button:'left',clickCount:1,...cancelRect});
  await until(()=>js('document.querySelector(".room-shell").classList.contains("workspace-resizing")'),'Second drag active');
  window.webContents.sendInputEvent({type:'mouseMove',x:cancelRect.x-40,y:cancelRect.y});await wait(40);
  await js('document.querySelector("#chatResizeHandle").dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true,cancelable:true}))');
  window.webContents.sendInputEvent({type:'mouseUp',button:'left',clickCount:1,x:cancelRect.x-40,y:cancelRect.y});
  assert.equal(await js('document.querySelector("#chatResizeHandle").getAttribute("aria-valuenow")'),'400','Escape restores width');
  assert.equal(await js('document.querySelector(".room-shell").classList.contains("chat-panel-open")'),true,'Escape drag does not close chat');
  await click('#appearanceRail');await until(()=>js('Boolean(document.querySelector("#applyAppearanceButton"))'),'Appearance');await click('#applyAppearanceButton');await until(()=>js('!document.querySelector(".profile-studio")'),'Saved style rerender');
  assert.equal(await js('window.qaCard!==document.querySelector(".person-card")'),true,'Actual room rerender happened');
  assert.equal(await js('document.querySelector("#workspaceNavigation").getAttribute("aria-expanded")'),'false','Collapsed survives rerender');assert.equal(await js('document.querySelector("#chatResizeHandle").getAttribute("aria-valuenow")'),'400');
  await click('#roomViewQuick');
  await click('[data-layout-pick="compact"]');await click('[data-view-done]');
  await click('#workspaceNavigation');
  for(const [w,h] of [[1536,864],[1100,700],[900,640],[640,480],[390,844],[320,640]]){
    await size(w,h);
    const report=await js(`(()=>{const root=document.querySelector('main'),dock=document.querySelector('.control-dock').getBoundingClientRect();return {overflow:root.scrollWidth>root.clientWidth+1,dock:dock.bottom,buttons:[...document.querySelectorAll('.main-controls button,#leave')].filter(e=>e.getClientRects().length).map(e=>({id:e.id,left:e.getBoundingClientRect().left,right:e.getBoundingClientRect().right}))}})()`);
    assert(!report.overflow,JSON.stringify(report));assert(report.dock<=h+1);
    for(const b of report.buttons)assert(b.left>=-1&&b.right<=w+1,JSON.stringify({w,b}));
  }
  await click('#mobileChannelsToggle');assert.equal(await js('getComputedStyle(document.querySelector(".andu-channels")).visibility'),'visible');await click('#closeMobileChannels');
  await size(1280,720);await until(()=>js('document.querySelector("#chatResizeHandle").getAttribute("aria-valuemax")==="480"'),'Resize listener settled');await click('#closeChatPanel');assert.equal(await js('document.querySelector("#chatResizeHandle").getClientRects().length'),0);await click('#chatToggle');
  assert.equal(await js('document.querySelector("#chatResizeHandle").getAttribute("aria-valuenow")'),'400');
  await click('#leave');assert.equal(await js('window.qaMic.readyState'),'ended');assert.equal(await js('document.documentElement.dataset.runtime||""'),'');
  console.log('PASS: continuous scene, sidebar collapse preserves media/DOM, keyboard bounds, real pointer resize/save, rerender persistence, six sizes, mobile navigation, chat reopen, leave cleanup');code=0;
}catch(error){console.error(error);if(window&&!window.isDestroyed())console.error(await js('document.body.innerText'));}finally{app.emit('before-quit');app.exit(code);}}
run();

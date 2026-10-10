// Production renderer and local API; fresh profile and synthetic media only.
import {app,BrowserWindow,ipcMain} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-switch-qa-')));
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
let window,code=1;const errors=[],wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=source=>window.webContents.executeJavaScript(source,true);
const click=selector=>js(`document.querySelector(${JSON.stringify(selector)}).click()`);
async function until(fn,label){for(let i=0;i<100;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function alive(){assert.equal(await js('qaMic.getAudioTracks()[0].readyState'),'live');assert.equal(await js('qaScreen.getVideoTracks()[0].readyState'),'live');assert.equal(await js('Boolean(document.querySelector("#leave"))'),true);}
async function select(){await click('.room-directory-modal [data-directory-room="switch-target"]');assert.equal(await js('document.querySelectorAll(".modal-bg").length'),1);assert.equal(await js('document.activeElement.hasAttribute("data-switch-cancel")'),true);}
async function run(){try{
  await import('../desktop/main.mjs');await until(()=>{window=BrowserWindow.getAllWindows()[0];return window&&!window.webContents.isLoading();},'Desktop');
  await window.webContents.executeJavaScript("localStorage.setItem('voxora-field-intro','1');localStorage.setItem('voxora-room-view','grid')");await new Promise(r=>{window.webContents.once('did-finish-load',r);window.webContents.reload();}); /* written for the card list view */
  window.webContents.on('console-message',(_event,details)=>{if(details.level==='error')errors.push(details.message);});
  window.webContents.setBackgroundThrottling(false);window.setMinimumSize(320,320);window.setContentSize(1280,800);
  await until(()=>js('Boolean(document.querySelector("#join"))'),'Lobby');
  assert(await js('document.body.innerText.trim().length>100'));
  await js(`(async()=>{window.qaFetch=window.fetch.bind(window);const r=await fetch('/api/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({roomId:'switch-target',roomTitle:'Комната друзей',name:'Seed',password:'secret'})});const p=await r.json();await fetch('/api/leave',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({peerId:p.peer.id,token:p.token})});})();`);
  await click('#lobbyJoinByAddress');
  await js(`navigator.mediaDevices.getUserMedia=async()=>{const ctx=new AudioContext();await ctx.resume();window.qaMic=ctx.createMediaStreamDestination().stream;return qaMic;};document.querySelector('#name').value='Switch QA';document.querySelector('#name').dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#room').value='switch-source';document.querySelector('#room').dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#join').click();`);
  await until(()=>js('Boolean(document.querySelector("#leave"))'),'Joined');
  ipcMain.removeHandler('voxora:screen-sources');ipcMain.handle('voxora:screen-sources',()=>[{id:'screen:qa',name:'Switch test canvas',thumbnail:''}]);
  ipcMain.removeHandler('voxora:select-screen-source');ipcMain.handle('voxora:select-screen-source',()=>true);
  await js(`navigator.mediaDevices.getDisplayMedia=async()=>{const c=document.createElement('canvas');c.width=640;c.height=480;setInterval(()=>{const x=c.getContext('2d');x.fillStyle='#345';x.fillRect(0,0,640,480);},100);window.qaScreen=c.captureStream(20);return qaScreen;};document.querySelector('#shareScreen').click();`);
  await until(()=>js('Boolean(document.querySelector("[data-screen-start]"))'),'Screen options');await click('[data-screen-start]');
  await until(()=>js('Boolean(document.querySelector("[data-screen-source]"))'),'Screen picker');await click('[data-screen-source]');
  await until(()=>js('document.querySelector("#screenStage video")?.readyState>=2'),'Sharing');
  await click('#roomDirectory');await until(()=>js('Boolean(document.querySelector("[data-directory-room=switch-target]"))'),'Target');
  await js(`document.querySelector('[data-directory-search]').value='друзей';document.querySelector('[data-directory-search]').dispatchEvent(new Event('input',{bubbles:true}));`);
  await select();await alive();assert.match(await js('document.querySelector(".room-switch-modal").textContent'),/Твоя трансляция остановится/);
  for(const [w,h] of [[1280,800],[800,600],[390,844],[640,360]]){
    window.setContentSize(w,h);await wait(100);
    const fit=await js(`(()=>{const m=document.querySelector('.room-switch-modal');const b=m.getBoundingClientRect();m.scrollTop=m.scrollHeight;const a=m.querySelector('[data-switch-cancel]').getBoundingClientRect();return{overflow:m.scrollWidth>m.clientWidth+1,fit:b.left>=0&&b.right<=innerWidth+1&&b.top>=0&&b.bottom<=innerHeight+1,action:a.bottom<=innerHeight};})()`);
    assert.deepEqual(fit,{overflow:false,fit:true,action:true},`${w}x${h}`);
  }
  window.setContentSize(1280,800);await js('document.querySelector(".room-switch-modal").scrollTop=0');
  if(process.env.VOXORA_SWITCH_QA_CAPTURE){window.webContents.invalidate();await js('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');await window.webContents.capturePage(undefined,{stayHidden:true});await wait(600);fs.writeFileSync(process.env.VOXORA_SWITCH_QA_CAPTURE,(await window.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
  await js('document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');
  await until(()=>js('Boolean(document.querySelector(".room-directory-modal"))'),'Cancel catalogue');await alive();
  assert.equal(await js('document.querySelector("[data-directory-search]").value'),'друзей');assert.equal(await js('document.activeElement.dataset.directoryRoom'),'switch-target');
  // Fresh validation catches stale cards without dropping the existing call.
  for(const result of ['closed','full','missing','offline']){
    await select();
    await js(`window.fetch=async(url,options)=>{if(String(url)!=='/api/rooms')return qaFetch(url,options);if('${result}'==='offline')throw Error('QA offline');const data=await(await qaFetch(url,options)).json();data.rooms=data.rooms.filter(r=>'${result}'!=='missing'||r.id!=='switch-target').map(r=>r.id!=='switch-target'?r:{...r,closed:'${result}'==='closed',participants:'${result}'==='full'?r.maxParticipants:r.participants});return new Response(JSON.stringify(data),{status:200});};void 0`);
    await click('[data-switch-confirm]');await until(()=>js('!document.querySelector("[data-switch-confirm]").disabled'),'Validation rejected');await alive();
    assert(await js('document.querySelector("[data-switch-status]").textContent.length>5'));
    await js('window.fetch=qaFetch;void 0');await click('[data-switch-cancel]');await until(()=>js('Boolean(document.querySelector(".room-directory-modal"))'),'Catalogue after rejection');
  }
  // A cancelled validation may still return (transport mock ignores abort).
  await select();
  await js(`window.qaChecks=0;window.fetch=(url,options)=>{if(String(url)!=='/api/rooms')return qaFetch(url,options);qaChecks++;return new Promise(resolve=>{window.qaLate=async()=>resolve(await qaFetch(url));});};void 0`);
  await click('[data-switch-confirm]');await click('[data-switch-confirm]');assert.equal(await js('qaChecks'),1);
  await js('window.fetch=qaFetch;void 0');await click('[data-switch-cancel]');await js('qaLate()');await wait(150);await alive();
  await until(()=>js('Boolean(document.querySelector(".room-directory-modal"))'),'Cancelled pending validation');
  await select();
  await js(`window.fetch=(url,options)=>String(url)!=='/api/rooms'?qaFetch(url,options):new Promise((resolve,reject)=>options.signal.addEventListener('abort',()=>reject(new DOMException('Timeout','AbortError')),{once:true}));void 0`);
  await click('[data-switch-confirm]');await until(()=>js('!document.querySelector("[data-switch-confirm]").disabled'),'Six-second timeout');await alive();
  assert.match(await js('document.querySelector("[data-switch-status]").textContent'),/не ответил вовремя/);
  await js('window.fetch=qaFetch;void 0');await click('[data-switch-cancel]');await until(()=>js('Boolean(document.querySelector(".room-directory-modal"))'),'Catalogue after timeout');
  // Confirm only opens entry form; it must not silently join with an absent password.
  await select();await click('[data-switch-confirm]');await until(()=>js('Boolean(document.querySelector("#password"))'),'Target form');
  assert.equal(await js('document.querySelector("#room").value'),'switch-target');assert.equal(await js('document.activeElement.id'),'password');
  assert.equal(await js('qaMic.getAudioTracks()[0].readyState'),'ended');assert.equal(await js('qaScreen.getVideoTracks()[0].readyState'),'ended');assert.equal(await js('document.querySelectorAll(".modal-bg").length'),0);
  const base=new URL(window.webContents.getURL()).origin;
  await until(async()=>{const data=await(await fetch(base+'/api/rooms')).json();return data.rooms.find(r=>r.id==='switch-source')?.participants===0;},'Old server peer released');
  // Room deletion during an in-flight check must close it, not reopen the catalogue.
  await js(`window.fetch=async(url,options)=>{const r=await qaFetch(url,options);if(String(url)==='/api/join')window.qaSelf=await r.clone().json();return r;};document.querySelector('#password').value='secret';document.querySelector('#password').dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#join').click();`);
  await until(()=>js('Boolean(document.querySelector("#leave"))'),'Target joined for cleanup');
  await click('#roomDirectory');await until(()=>js('Boolean(document.querySelector("[data-directory-room=switch-source]"))'),'Old room visible');
  await click('[data-directory-room=switch-source]');
  await js(`window.fetch=(url,options)=>String(url)!=='/api/rooms'?qaFetch(url,options):new Promise(resolve=>{window.qaDeletedLate=async()=>resolve(await qaFetch(url));});void 0`);
  await click('[data-switch-confirm]');
  await js(`(async()=>{const r=await qaFetch('/api/room/delete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({peerId:qaSelf.peer.id,token:qaSelf.token,confirmRoomId:'switch-target'})});if(!r.ok)throw Error('QA deletion failed');window.fetch=qaFetch;})()`);
  await until(()=>js('Boolean(document.querySelector("#join"))'),'Deletion handled');await js('qaDeletedLate()');await wait(100);
  assert.equal(await js('document.querySelectorAll(".modal-bg").length'),0);assert.match(await js('document.body.textContent'),/Комната удалена хозяином/);
  assert.deepEqual(errors,[]);
  console.log('PASS: room switch cancel/Escape/focus/filter retention, four sizes, live mic+screen preserved, stale closed/full/missing/offline rejection, duplicate and late-result guards, confirmed exit releases media/server peer and focuses password; no renderer errors');code=0;
}catch(error){console.error(error);}finally{app.emit('before-quit');app.exit(code);}}
run();

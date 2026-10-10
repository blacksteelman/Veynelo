// Owned Desktop regression: real UI/storage, disposable profile, synthetic mic.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-design-qa-')));
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
let window,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=source=>window.webContents.executeJavaScript(source,true);
async function until(test,label){for(let i=0;i<100;i++){if(await test())return;await wait(100);}throw Error('Timeout: '+label);}
const click=selector=>js(`document.querySelector(${JSON.stringify(selector)}).click()`);
async function nextLayout(){
  const current=await js('document.documentElement.dataset.roomView'),modes=['grid','stage','compact'],next=modes[(modes.indexOf(current)+1)%modes.length];
  await click('#roomViewQuick');await click(`[data-layout-pick="${next}"]`);await click('[data-view-done]');
}
async function capture(file){
  // Hidden test windows still need a fresh compositor frame after DOM changes.
  window.webContents.invalidate();
  await js('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
  await wait(300);
  fs.writeFileSync(path.resolve(file),(await window.webContents.capturePage()).toPNG());
}
async function openStyle(){await click('#appearanceRail');await until(()=>js('Boolean(document.querySelector("[data-design-preset]"))'),'Style editor');}
async function run(){try{
  await import('../desktop/main.mjs');
  await until(()=>{window=BrowserWindow.getAllWindows()[0];return window&&!window.webContents.isLoading();},'Desktop');
  await window.webContents.executeJavaScript("localStorage.setItem('voxora-field-intro','1');localStorage.setItem('voxora-room-view','grid')");await new Promise(r=>{window.webContents.once('did-finish-load',r);window.webContents.reload();}); /* written for the card list view */
  await until(()=>js('Boolean(document.querySelector("#join"))'),'Lobby');
  window.webContents.setBackgroundThrottling(false);
  window.setMinimumSize(320,320);
  assert.equal(await js('document.querySelectorAll("#serverRoomDirectory").length'),1);
  assert.equal(await js('getComputedStyle(document.querySelector("#lobbyConnectCard")).display'),'none','Catalogue is primary on fresh launch');
  await click('#lobbyJoinByAddress');
  assert.notEqual(await js('getComputedStyle(document.querySelector("#lobbyConnectCard")).display'),'none','Explicit address entry opens form');
  await js('document.querySelector("#name").value="Preserved draft";document.querySelector("#name").dispatchEvent(new Event("input"))');
  await click('#closeLobbyConnect');await click('#lobbyJoinByAddress');
  assert.equal(await js('document.querySelector("#name").value'),'Preserved draft','Closing form preserves profile draft');
  await click('#closeLobbyConnect');
  assert.equal(await js('document.querySelector("#serverRoomDirectory").closest(".lobby-discovery-panel")!==null'),true);
  await until(()=>js('Boolean(document.querySelector("[data-directory-create]"))'),'Empty directory action');
  const generatedBefore=await js('document.querySelector("#room").value');await click('[data-directory-create]');
  assert.notEqual(await js('document.querySelector("#room").value'),generatedBefore,'Empty directory create action generates a room');
  if(process.env.VOXORA_LOBBY_CAPTURE){await click('#closeLobbyConnect');window.setContentSize(1280,720);await until(()=>js('innerWidth===1280&&innerHeight===720'),'Lobby capture viewport');const image=await window.webContents.capturePage();fs.writeFileSync(path.resolve(process.env.VOXORA_LOBBY_CAPTURE),image.toPNG());}
  await js(`(async()=>{for(let i=0;i<8;i++){const response=await fetch('/api/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({roomId:'catalog-qa-'+i,name:'Catalog QA',roomTitle:'Тестовая комната '+i})});if(!response.ok)throw Error('Seed room failed');const joined=await response.json();await fetch('/api/leave',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({peerId:joined.peer.id,token:joined.token})});}})()`);
  window.webContents.reload();
  await until(()=>js('document.querySelectorAll("#serverRoomDirectory [data-directory-room]").length===8'),'All eight rooms visible');
  await js(`(()=>{const q=document.querySelector('[data-lobby-directory-search]');q.value='catalog-qa-7';q.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  assert.equal(await js('document.querySelectorAll("#serverRoomDirectory [data-directory-room]").length'),1,'Search includes rooms beyond old six-room limit');
  await js(`(()=>{const q=document.querySelector('[data-lobby-directory-search]');q.value='no-match-xyz';q.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  await click('#serverRoomDirectory [data-directory-reset]');
  assert.equal(await js('document.querySelectorAll("#serverRoomDirectory [data-directory-room]").length'),8,'Reset restores complete catalogue');
  for(const [width,height] of [[1280,720],[900,640],[640,480],[390,844],[320,640]]){
    window.setContentSize(width,height);await until(()=>js(`innerWidth===${width}&&innerHeight===${height}`),'Catalogue resize');
    for(const open of [false,true]){
      if(open)await click('#lobbyJoinByAddress');
      const layout=await js(`(()=>{const root=document.querySelector('main');return {root:root.clientWidth,scroll:root.scrollWidth,body:document.body.scrollWidth};})()`);
      assert(layout.scroll<=layout.root+1&&layout.body<=width+1,`Lobby ${width}, open=${open}: ${JSON.stringify(layout)}`);
      const catalogue=await js(`(()=>{const panel=document.querySelector('.lobby-discovery-panel'),list=document.querySelector('#serverRoomDirectory'),last=[...list.querySelectorAll('[data-directory-room]')].at(-1);return {panel:panel.getBoundingClientRect().toJSON(),last:last.getBoundingClientRect().toJSON(),children:[...panel.children].map(e=>({tag:e.className,rect:e.getBoundingClientRect().toJSON()})),height:getComputedStyle(panel).height,display:getComputedStyle(panel).display,rows:getComputedStyle(panel).gridTemplateRows,listHeight:getComputedStyle(list).height};})()`);
      assert(catalogue.panel.bottom>=catalogue.last.bottom-1,`Catalogue at ${width}, open=${open}: ${JSON.stringify(catalogue)}`);
      if(open)await click('#closeLobbyConnect');
    }
  }
  window.setContentSize(1280,720);await until(()=>js('innerWidth===1280'),'Catalogue capture size');
  if(process.env.VOXORA_LOBBY_CAPTURE){await capture(process.env.VOXORA_LOBBY_CAPTURE.replace('.png','-populated.png'));}
  await click('#lobbyJoinByAddress');
  await js(`navigator.mediaDevices.getUserMedia=async()=>{const context=new AudioContext();await context.resume();return context.createMediaStreamDestination().stream;};document.querySelector('#name').value='Design QA';document.querySelector('#name').dispatchEvent(new Event('input'));document.querySelector('#room').value='design-qa';document.querySelector('#room').dispatchEvent(new Event('input'));document.querySelector('#join').click();`);
  await until(()=>js('Boolean(document.querySelector(".person-card"))'),'Room');
  await openStyle();
  for(const [preset,surface] of [['studio','graphite'],['midnight','ink'],['moss','slate'],['ember','warm']]){
    await click(`[data-design-preset="${preset}"]`);
    assert.equal(await js('document.documentElement.dataset.design'),surface);
    assert.equal(await js(`document.querySelector('[data-design-preset="${preset}"]').getAttribute('aria-pressed')`),'true');
  }
  await click('#cancelAppearance');
  assert.equal(await js('document.documentElement.dataset.design'),'glass','Cancel restores previous palette (Стекло is the default)');
  await openStyle();
  await js(`for(const [key,value] of [['followRoom',false],['accent','#080e21'],['motion',false]]){const el=document.querySelector('[data-design="'+key+'"]');if(el.type==='checkbox')el.checked=value;else el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));}`);
  assert.equal(await js('getComputedStyle(document.querySelector("#applyAppearanceButton")).color'),'rgb(255, 255, 255)','Dark accent has readable text');
  assert.equal(await js('document.querySelectorAll("[data-design-preset][aria-pressed=true]").length'),0,'Custom style is not falsely labelled a preset');
  assert.equal(await js('document.documentElement.dataset.motion'),'off');
  assert.equal(await js('document.getAnimations().filter(a=>a.id==="voxora-entry"||a.animationName?.startsWith("voxora-")).length'),0,'Motion off cancels running entrances');
  await click('#applyAppearanceButton');await until(()=>js('!document.querySelector(".profile-studio")'),'Save');
  await js('window.qaTransitions=0;document.startViewTransition=change=>{window.qaTransitions++;change();};void 0');await nextLayout();
  assert.equal(await js('window.qaTransitions'),0,'View changes respect motion off');
  await openStyle();await click('[data-design-preset="studio"]');
  await js('const el=document.querySelector("[data-design=motion]");el.checked=true;el.dispatchEvent(new Event("input",{bubbles:true}))');
  await click('#applyAppearanceButton');await until(()=>js('!document.querySelector(".profile-studio")'),'Reset saved style');
  // Grid, compact and stage must all keep circular/square avatar bounds.
  for(const [width,height] of [[1440,900],[1280,720],[900,640],[640,480],[390,844],[320,640]]){
    window.setContentSize(width,height);
    await until(()=>js(`innerWidth===${width}&&innerHeight===${height}`),`Renderer resize ${width}x${height}`);
    for(let mode=0;mode<3;mode++){
      const geometry=await js(`(()=>{const root=document.querySelector('main'),avatar=document.querySelector('.person-card .avatar-stage').getBoundingClientRect(),dock=document.querySelector('.control-dock').getBoundingClientRect();return{width:innerWidth,scroll:root.scrollWidth,root:root.clientWidth,avatar:[avatar.width,avatar.height],dock:[dock.left,dock.right,dock.bottom],buttons:[...document.querySelectorAll('.main-controls button,#leave')].filter(e=>getComputedStyle(e).display!=='none').map(e=>({id:e.id,left:e.getBoundingClientRect().left,right:e.getBoundingClientRect().right}))};})()`);
      assert(geometry.scroll<=geometry.root+1,JSON.stringify(geometry));assert(Math.abs(geometry.avatar[0]-geometry.avatar[1])<1,'Avatar not stretched: '+JSON.stringify({mode,height,...geometry}));
      assert(geometry.dock[2]<=height+1,`Call footer ${width}x${height}: ${JSON.stringify(geometry)}; window ${window.getContentSize()}`);
      for(const button of geometry.buttons)assert(button.left>=-1&&button.right<=geometry.width+1,`${width}: ${JSON.stringify(button)}`);
      await nextLayout();await wait(30);
    }
  }
  window.setContentSize(1280,720);
  await until(()=>js('innerWidth===1280&&innerHeight===720'),'Screenshot viewport');
  // Appearance/layout checks above may leave stage mode selected.
  await click('#roomViewQuick');await click('[data-layout-pick="grid"]');await click('[data-view-done]');
  const polish=await js(`(()=>{const cardEl=document.querySelector('.people-grid[data-count="1"] .person-card'),card=cardEl.getBoundingClientRect(),navigation=document.querySelector('.andu-channel-scroll'),title=document.querySelector('.v6-stage-heading .section-title'),uptime=document.querySelector('#roomUptime');return{cardHeight:card.height,cardBorder:getComputedStyle(cardEl).borderTopWidth,cardBackground:getComputedStyle(cardEl).backgroundColor,navigation:[navigation.clientHeight,navigation.scrollHeight],overview:Boolean(document.querySelector('.room-overview-category')),stageTitle:title?.innerText||'',uptime:uptime?.innerText||''};})()`);
  assert(polish.cardHeight<=400,`Single participant card is oversized: ${JSON.stringify(polish)}`);
  assert.equal(polish.cardBorder,'0px',`Conversation rows must not retain the old card frames: ${JSON.stringify(polish)}`);
  assert(polish.stageTitle.includes('В разговоре')&&polish.uptime.includes('в комнате'),`Live call context is missing: ${JSON.stringify(polish)}`);
  assert(await js(`(()=>{const nav=document.querySelector('.andu-channel-scroll');nav.scrollTop=nav.scrollHeight;const accessible=nav.scrollHeight<=nav.clientHeight+nav.scrollTop+1;nav.scrollTop=0;return accessible;})()`),'Expanded room navigation remains scrollable to its last item');
  assert.equal(polish.overview,false,'Redundant room overview heading remains');
  if(process.env.VOXORA_DESIGN_CAPTURE){const image=await window.webContents.capturePage();fs.writeFileSync(path.resolve(process.env.VOXORA_DESIGN_CAPTURE),image.toPNG());}
  await js(`(async()=>{const r=await fetch('/api/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({roomId:'design-qa',name:'Второй участник'})});if(!r.ok)throw Error('Peer join failed');window.qaExtraPeer=await r.json();})()`);
  await until(()=>js('document.querySelectorAll(".people-grid .person-card").length===2'),'Second participant arrives');
  assert.equal(await js('getComputedStyle(document.querySelector(".stage-invite")).display'),'none','Invite placeholder disappears for group');
  await until(async()=>{window.webContents.invalidate();return js(`([...document.querySelectorAll('.people-grid .person-card')].every(el=>getComputedStyle(el).opacity==='1'))`);},'Participant entrance completes');
  const visiblePeers=await js(`([...document.querySelectorAll('.people-grid .person-card')].map(el=>({rect:el.getBoundingClientRect().toJSON(),opacity:getComputedStyle(el).opacity,visibility:getComputedStyle(el).visibility})))`);
  for(const peer of visiblePeers){assert.equal(peer.opacity,'1','Participant entrance completes');assert.equal(peer.visibility,'visible');assert(peer.rect.width>100&&peer.rect.right<=1280&&peer.rect.bottom<=640,'Participant fits voice stage');}
  if(process.env.VOXORA_DESIGN_CAPTURE){if(!await js('document.querySelector(".room-shell").classList.contains("chat-panel-open")'))await click('#chatToggle');await capture(process.env.VOXORA_DESIGN_CAPTURE.replace('.png','-group.png'));}
  await js(`fetch('/api/leave',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({peerId:window.qaExtraPeer.peer.id,token:window.qaExtraPeer.token})})`);
  await until(()=>js('document.querySelectorAll(".people-grid .person-card").length===1'),'Peer leaves');
  assert.notEqual(await js('getComputedStyle(document.querySelector(".stage-invite")).display'),'none','Invite returns without reconnect');
  // A tall group must start at the scroll origin, never above its reachable area.
  await js(`(async()=>{window.qaCrowd=[];for(let i=0;i<5;i++){const r=await fetch('/api/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({roomId:'design-qa',name:'Участник '+i})});if(!r.ok)throw Error('Crowd seed failed');window.qaCrowd.push(await r.json());}})()`);
  await until(()=>js('document.querySelectorAll(".people-grid .person-card").length===6'),'Full room');
  if(await js('document.querySelector(".room-shell").classList.contains("chat-panel-open")'))await click('#chatToggle');
  window.setContentSize(390,844);await until(()=>js('innerWidth===390'),'Narrow group');
  const scrollGeometry=await js(`(()=>{const area=document.querySelector('.room-content');area.scrollTop=0;const cards=[...area.querySelectorAll('.person-card')];const first=cards[0].getBoundingClientRect(),bounds=area.getBoundingClientRect();area.scrollTop=area.scrollHeight;return {top:first.top,viewportTop:bounds.top,lastBottom:cards.at(-1).getBoundingClientRect().bottom,viewportBottom:bounds.bottom,scroll:area.scrollTop};})()`);
  assert(scrollGeometry.top>=scrollGeometry.viewportTop-1,'First participant must remain reachable');
  assert(scrollGeometry.lastBottom<=scrollGeometry.viewportBottom+1,'Last participant must remain reachable');
  assert(scrollGeometry.scroll>0,'Group scrolls on narrow screens');
  assert(await js(`(()=>{const rects=[...document.querySelectorAll('.people-grid .person-card')].map(e=>e.getBoundingClientRect());return rects.every((a,i)=>rects.slice(i+1).every(b=>a.bottom<=b.top+1||b.bottom<=a.top+1||a.right<=b.left+1||b.right<=a.left+1));})()`),'Group cards never overlap when the stage scrolls');
  await js(`Promise.all(window.qaCrowd.map(peer=>fetch('/api/leave',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({peerId:peer.peer.id,token:peer.token})})))`);
  await until(()=>js('document.querySelectorAll(".people-grid .person-card").length===1'),'Crowd leaves');
  window.setContentSize(1280,720);await until(()=>js('innerWidth===1280'),'Restore desktop');
  await click('#settings');await until(()=>js('Boolean(document.querySelector("[data-settings-tab]"))'),'Settings');
  for(const tab of ['room','audio','interface','diagnostics']){await click(`[data-settings-tab="${tab}"]`);assert.equal(await js(`document.querySelector('[data-settings-tab="${tab}"]').getAttribute('aria-pressed')`),'true');}
  await click('#closeModal');
  await click('#leave');await until(()=>js('Boolean(document.querySelector("#join"))'),'Lobby after leaving');
  assert.equal(await js('document.documentElement.dataset.runtime||""'),'','No caught renderer runtime errors');
  console.log('PASS: live presets, cancel rollback, custom accent contrast, motion cancellation + view switch, settings states, 6 viewports × 3 layouts, compact single-user canvas, navigation fit, square avatars, reachable call controls');code=0;
}catch(error){console.error(error);}finally{app.emit('before-quit');app.exit(code);}}
run();

// Owned integration driver: production Desktop + server, disposable user profile.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-chat-qa-')));
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
let window,base,code=1;const controllers=[];const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=source=>window.webContents.executeJavaScript(source,true),click=selector=>js(`document.querySelector(${JSON.stringify(selector)}).click()`);
async function until(test,label){for(let i=0;i<100;i++){if(await test())return;await wait(100);}throw Error('Timeout: '+label);}
async function post(route,body,status=200){const response=await fetch(base+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await response.json();assert.equal(response.status,status,JSON.stringify(data));return data;}
const auth=peer=>({peerId:peer.peer.id,token:peer.token});
async function join(name,roomId='conversation-qa'){
  const peer=await post('/api/join',{roomId,name}),controller=new AbortController();controllers.push(controller);
  const response=await fetch(`${base}/api/events?peerId=${peer.peer.id}&eventToken=${peer.eventToken}`,{signal:controller.signal});
  (async()=>{try{for await(const chunk of response.body){/* consume synthetic peer events */}}catch{}})();return peer;
}
async function run(){try{
  await import('../desktop/main.mjs');
  await until(()=>{window=BrowserWindow.getAllWindows()[0];return window&&!window.webContents.isLoading();},'Desktop');
  await window.webContents.executeJavaScript("localStorage.setItem('voxora-field-intro','1');localStorage.setItem('voxora-room-view','grid')");await new Promise(r=>{window.webContents.once('did-finish-load',r);window.webContents.reload();}); /* written for the card list view */
  await until(()=>js('Boolean(document.querySelector("#join"))'),'Lobby');
  base=new URL(window.webContents.getURL()).origin;window.setMinimumSize(320,320);
  await js(`navigator.mediaDevices.getUserMedia=async()=>{const ctx=new AudioContext();await ctx.resume();return ctx.createMediaStreamDestination().stream;};document.querySelector('#name').value='Хозяин';document.querySelector('#name').dispatchEvent(new Event('input'));document.querySelector('#room').value='conversation-qa';document.querySelector('#room').dispatchEvent(new Event('input'));document.querySelector('#join').click();`);
  await until(()=>js('Boolean(document.querySelector(".person-card"))'),'Room');
  const peer=await join('Анна');
  await until(()=>js('Boolean(document.querySelector("[data-peer-inspect]"))'),'Peer card');
  await click('[data-peer-inspect]');
  assert.equal(await js('document.activeElement.className'),'inspector-close');
  assert.equal(await js('document.querySelector("[data-inspector-kick]").hidden'),false,'Owner action');
  await js('document.querySelector("#participantVolume").value="37";document.querySelector("#participantVolume").dispatchEvent(new Event("input"))');
  assert.equal(await js('document.querySelector("[data-volume]").value'),'37');
  await click('[data-inspector-mute]');assert.equal(await js('document.querySelector("[data-volume]").value'),'0');
  await click('[data-inspector-mute]');assert.equal(await js('document.querySelector("[data-volume]").value'),'37','Restore personal volume');
  await js('document.querySelector(".inspector-close").focus();document.activeElement.dispatchEvent(new KeyboardEvent("keydown",{key:"Tab",shiftKey:true,bubbles:true,cancelable:true}))');
  assert.equal(await js('document.activeElement.hasAttribute("data-inspector-kick")'),true,'Focus wraps');
  await click('[data-inspector-kick]');assert.equal(await js('document.activeElement.id'),'cancelKick');
  await js('document.activeElement.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true,cancelable:true}))');
  assert.equal(await js('Boolean(document.querySelector(".kick-modal"))'),false);
  assert.equal(await js('document.activeElement.hasAttribute("data-peer-inspect")'),true,'Return focus after cancel');
  if(!await js('document.querySelector("main").classList.contains("chat-panel-open")'))await click('#chatToggle');
  await wait(50);
  const sent=[];
  for(let i=0;i<12;i++)sent.push((await post('/api/chat/send',{...auth(peer),text:`Сообщение ${i}: встреча в 20:00.\nОбсуждаем планы на вечер.\nТест истории без потери позиции.`})).message);
  await until(()=>js('document.querySelectorAll("[data-chat-message]").length===12'),'SSE history');
  await js(`window.qaMessage=document.querySelector('[data-chat-message]');window.qaAction=window.qaMessage.querySelector('[data-chat-reply]');window.qaAction.focus();document.querySelector('#voxChatList').scrollTop=40;window.qaScroll=document.querySelector('#voxChatList').scrollTop;`);
  assert.equal(await js('document.activeElement===window.qaAction'),true,'Action is keyboard focusable');
  await post('/api/chat/send',{...auth(peer),text:'Новое сообщение внизу'});
  await until(()=>js('document.querySelectorAll("[data-chat-message]").length===13'),'Incoming message');
  assert.equal(await js('window.qaMessage===document.querySelector("[data-chat-message]")'),true,'Stable DOM node');
  assert.equal(await js('document.activeElement===window.qaAction'),true,'Incoming message preserves action focus');
  assert.equal(await js('Math.abs(document.querySelector("#voxChatList").scrollTop-window.qaScroll)<2'),true,'Reading position preserved');
  await click('#chatSearchToggle');
  await js('document.querySelector("#chatSearchInput").value="встреча";document.querySelector("#chatSearchInput").dispatchEvent(new Event("input"))');
  assert.equal(await js('document.querySelector("#chatSearchCount").textContent'),'12 / 12 сообщений');
  assert.equal(await js('document.querySelectorAll("#voxChatList mark").length'),12);
  for(const [w,h] of [[1280,720],[640,480],[390,844],[320,640]]){
    window.setContentSize(w,h);await until(()=>js(`innerWidth===${w}&&innerHeight===${h}`),'Search resize');
    const geometry=await js(`(()=>{const panel=document.querySelector('.vox-chat-panel'),input=document.querySelector('#chatSearchInput').getBoundingClientRect(),composer=document.querySelector('#chatComposer').getBoundingClientRect();return {overflow:panel.scrollWidth>panel.clientWidth+1,input:[input.left,input.right],composer:[composer.left,composer.right,composer.bottom]};})()`);
    assert(!geometry.overflow,`Search overflow ${w}x${h}`);assert(geometry.input[0]>=0&&geometry.input[1]<=w&&geometry.composer[0]>=0&&geometry.composer[1]<=w&&geometry.composer[2]<=h,JSON.stringify(geometry));
  }
  window.setContentSize(1280,720);await until(()=>js('innerWidth===1280&&innerHeight===720'),'Restore viewport');
  await click('#chatSearchPrevious');assert.equal(await js('document.querySelector("#chatSearchCount").textContent'),'11 / 12 сообщений');
  await post('/api/chat/edit',{...auth(peer),messageId:sent[10].id,text:'Изменённый текст'});
  await until(()=>js('document.querySelector("#chatSearchCount").textContent==="11 / 11 сообщений"'),'Edited search match updates');
  await js('document.querySelector("#chatSearchInput").value=".*";document.querySelector("#chatSearchInput").dispatchEvent(new Event("input"))');
  assert.equal(await js('document.querySelector("#chatSearchCount").textContent'),'Совпадений нет');
  assert.equal(await js('document.querySelector("#chatSearchNext").disabled'),true);
  await js('document.querySelector("#chatSearchInput").dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true,cancelable:true}))');
  assert.equal(await js('document.querySelector("#chatSearchBar").hidden'),true);
  assert.equal(await js('document.querySelector("main").classList.contains("chat-panel-open")'),true,'Escape search does not close chat');
  await js('document.dispatchEvent(new KeyboardEvent("keydown",{key:"f",code:"KeyF",ctrlKey:true,bubbles:true,cancelable:true}))');
  assert.equal(await js('document.querySelector("#chatSearchBar").hidden'),false,'Ctrl+F opens chat search');
  await click('#chatSearchClose');
  await click('[data-chat-reply]');await until(()=>js('!document.querySelector("#chatComposeContext").hidden'),'Reply context');
  await js('document.querySelector("#chatComposer").dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true,cancelable:true}))');
  assert.equal(await js('document.querySelector("#chatComposeContext").hidden'),true,'Escape cancels reply');
  assert.equal(await js('document.querySelector("main").classList.contains("chat-panel-open")'),true);
  await js('document.querySelector("#chatComposer").value="Моё сообщение";document.querySelector("#chatComposer").dispatchEvent(new Event("input"));document.querySelector("#chatForm").requestSubmit()');
  await until(()=>js('Boolean(document.querySelector("[data-chat-edit]"))'),'Own message delivered');
  await click('[data-chat-edit]');
  await js('document.querySelector("#chatComposer").value="Моё сообщение исправлено";document.querySelector("#chatComposer").dispatchEvent(new Event("input"));document.querySelector("#chatForm").requestSubmit()');
  await until(()=>js('document.querySelector(".vox-chat-message.own p")?.textContent==="Моё сообщение исправлено"'),'Own edit UI');
  assert((await post('/api/chat/history',auth(peer))).messages.some(m=>m.text==='Моё сообщение исправлено'),'Server stores UI edit');
  await post('/api/chat/delete',{...auth(peer),messageId:sent[0].id});
  await until(()=>js(`!document.querySelector('[data-chat-message="${sent[0].id}"]')`),'Delete event');
  await click('#closeChatPanel');await click('[data-peer-inspect]');
  for(const [w,h] of [[1280,720],[640,480],[390,844],[320,640]]){
    window.setContentSize(w,h);await until(()=>js(`innerWidth===${w}&&innerHeight===${h}`),'Resize');
    assert.equal(await js('(()=>{const r=document.querySelector(".participant-inspector").getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;})()'),true,`Inspector ${w}x${h}`);
  }
  await post('/api/leave',auth(peer));await until(()=>js('!document.querySelector(".participant-inspector")'),'Inspector closes when peer leaves');
  // A non-owner can adjust local audio, but never gets moderation controls.
  await click('#leave');await until(()=>js('Boolean(document.querySelector("#join"))'),'Leave');
  const host=await join('Другой хозяин','other-qa');
  await js('document.querySelector("#room").value="other-qa";document.querySelector("#room").dispatchEvent(new Event("input"));document.querySelector("#join").click()');
  await until(()=>js('Boolean(document.querySelector("[data-peer-inspect]"))'),'Join as guest');await click('[data-peer-inspect]');
  assert.equal(await js('document.querySelector("[data-inspector-kick]").hidden'),true,'Guest has no kick action');
  await click('.inspector-close');
  // Timer/DOM unit checks execute inside the owned renderer with deterministic timers.
  const toastChecks=await js(`(async()=>{
    const {createToastCenter}=await import('/conversation.js');const timers=new Map();let id=0;
    const center=createToastCenter({document,setTimer:(fn,ms)=>{timers.set(++id,{fn,ms});return id},clearTimer:id=>timers.delete(id)});
    center.show('one');center.show('two');center.show('three');center.show('four');const cap=timers.size===3;
    const item=center.show('<img src=x>','warn',{key:'same'});center.show('updated','good',{key:'same'});
    const dedupe=item.querySelector('span').textContent==='updated'&&!item.querySelector('img');
    item.dispatchEvent(new Event('mouseenter'));const paused=timers.size===2;
    item.dispatchEvent(new Event('mouseleave'));const duration=[...timers.values()].at(-1).ms===3200;
    item.querySelector('button').focus();item.dispatchEvent(new FocusEvent('focusin'));const focused=timers.size===2;
    // A dismissed toast is gone at once for logic (inert, leaving) and from the DOM after its exit animation.
    item.querySelector('button').click();const leaving=!item.isConnected||(item.inert&&item.classList.contains('is-leaving'));center.clear();
    await new Promise(r=>setTimeout(r,400));const dismissed=leaving&&!item.isConnected;
    return {cap,dedupe,paused,duration,focused,dismissed,clean:timers.size===0};
  })()`);
  console.log('Toast checks:',toastChecks);
  for(const [key,value] of Object.entries(toastChecks))assert.equal(value,true,key);
  await click('#leave');await until(()=>js('Boolean(document.querySelector("#join"))'),'Cleanup');
  assert.equal(await js('document.documentElement.dataset.runtime||""'),'','No caught renderer errors');
  console.log('PASS: live chat send/edit/delete, search + navigation + updates, stable nodes/focus/scroll, volume/mute restore, owner permissions, dialogs/focus, 4 inspector viewports, leave cleanup, bounded/pauseable/deduplicated toasts');code=0;
}catch(error){console.error(error);}finally{for(const controller of controllers)controller.abort();app.emit('before-quit');app.exit(code);}}
run();

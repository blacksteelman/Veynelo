// Dead-element audit with REAL input semantics. For every visible control in the
// lobby and in the room (field and list views) it reports:
//  - covered: the point a real mouse would click lands on another element;
//  - no-handler: no click/pointer listener on the element or any ancestor
//    (via DevTools DOMDebugger), and it is not a native control (input/select/
//    summary/label/link/submit);
// and it performs a real mouse click on the room-view button "Поле ⌄".
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-dead-audit-')));
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||os.tmpdir();
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const findings=[];
const js=s=>a.webContents.executeJavaScript(/\bawait\b/.test(s)?`(async()=>{${s}})()`:s,true);
async function until(fn,label){for(let i=0;i<150;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function audit(screen){
  const dbg=a.webContents.debugger;
  const {result}=await dbg.sendCommand('Runtime.evaluate',{expression:`[...document.querySelectorAll('button,[role=button],a[href],[tabindex="0"],summary,input,select')].filter(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>2&&r.height>2&&s.visibility!=='hidden'&&s.display!=='none'&&r.bottom>0&&r.right>0&&r.top<innerHeight&&r.left<innerWidth&&!e.closest('[hidden]')&&!e.parentElement?.closest('details:not([open])');})`});
  const {result:props}=await dbg.sendCommand('Runtime.getProperties',{objectId:result.objectId,ownProperties:true});
  for(const prop of props.filter(p=>/^\d+$/.test(p.name))){
    const objectId=prop.value.objectId;
    const info=(await dbg.sendCommand('Runtime.callFunctionOn',{objectId,returnByValue:true,functionDeclaration:`function(){const r=this.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,hit=document.elementFromPoint(x,y);
      const label=(this.getAttribute('aria-label')||this.title||this.textContent||this.placeholder||this.id||this.className).replace(/\\s+/g,' ').trim().slice(0,60);
      const native=this.matches('input,select,textarea,summary,label *,a[href],[type=submit]')||Boolean(this.closest('label,form')&&this.type==='submit');
      return {label,id:this.id,cls:String(this.className).slice(0,50),tag:this.tagName,covered:!(hit===this||this.contains(hit)||hit?.closest('label')?.contains(this)),hitBy:hit?(hit.id||String(hit.className).slice(0,40)||hit.tagName):'none',native,disabled:this.disabled===true};}`})).result.value;
    if(info.disabled)continue;
    // Listeners on the element and every ancestor (delegation counts).
    let handled=info.native,node=objectId;
    for(let depth=0;depth<14&&!handled&&node;depth++){
      const {listeners}=await dbg.sendCommand('DOMDebugger.getEventListeners',{objectId:node});
      if(listeners.some(l=>['click','pointerdown','pointerup','mousedown','mouseup','keydown'].includes(l.type)&&(depth===0||l.type==='click'||l.type==='pointerdown')))handled=true;
      const parent=(await dbg.sendCommand('Runtime.callFunctionOn',{objectId:node,functionDeclaration:'function(){return this.parentElement}'})).result;node=parent.objectId;
    }
    if(info.covered)findings.push({screen,problem:'перекрыт',...info});
    if(!handled)findings.push({screen,problem:'нет обработчика',...info});
  }
}
async function realClick(selector){const [x,y]=await js(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return [Math.round(r.left+r.width/2),Math.round(r.top+r.height/2)];})()`);
  a.webContents.sendInputEvent({type:'mouseDown',x,y,button:'left',clickCount:1});a.webContents.sendInputEvent({type:'mouseUp',x,y,button:'left',clickCount:1});await wait(400);}
async function run(){try{
  await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
  a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();a.webContents.debugger.attach('1.3');
  await until(()=>js('Boolean(document.querySelector("#lobbyEditProfile"))'),'Lobby');
  await js(`localStorage.setItem('voxora-field-hint','1');window.qaPost=async(r,d)=>(await fetch(r,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)})).json();await qaPost('/api/join',{roomId:'audit-live',name:'Марина',roomTitle:'Живая комната'});`);
  await a.webContents.reload();await until(()=>js('document.querySelectorAll("[data-directory-room]").length>0'),'Directory');await wait(500);
  await audit('лобби');
  await js(`document.querySelector('#lobbyJoinByAddress').click()`);await wait(300);await audit('лобби: форма входа');
  await js(`navigator.mediaDevices.getUserMedia=async()=>{const c=new AudioContext();await c.resume();return c.createMediaStreamDestination().stream;};for(const [id,v] of [['name','Пегма'],['room','audit-live']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
  await until(()=>js('Boolean(document.querySelector("#leave"))'),'Room');await wait(800);
  await audit('комната: Поле');
  // Real mouse on the view button.
  await realClick('#roomViewQuick');const opened=await js('Boolean(document.querySelector(".room-view-dialog"))');
  findings.push({screen:'комната: Поле',problem:opened?'реальный клик работает':'РЕАЛЬНЫЙ КЛИК НЕ ОТКРЫВАЕТ',label:'Поле ⌄ (#roomViewQuick)',hitBy:await js(`(()=>{const r=document.querySelector('#roomViewQuick').getBoundingClientRect();const h=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return h?(h.id||String(h.className).slice(0,60)||h.tagName):'none'})()`)});
  if(opened){await audit('диалог вида');await js(`document.querySelector('[data-layout-pick="grid"]').click();document.querySelector('[data-view-done]').click();`);await wait(400);await audit('комната: Разговор');}
  // Real mouse clicks on key controls: each must produce a visible effect.
  const checks=[
    ['#roomViewQuick','.room-view-dialog','[data-view-close]'],['#settings','.settings-modal-v55','#closeModal'],['#soundboard','.soundboard-modal-bg','.soundboard-modal-bg [aria-label*="Закрыть"],.soundboard-modal-bg .modal-close,#closeSoundboard'],
    ['#gameActivity','.game-activity-modal','[data-feature-close]'],['#chatToggle','.room-shell.chat-panel-open','#closeChatPanel'],['#roomCenterHeader','.room-center-modal','.room-center-modal [aria-label*="Закрыть"],#closeRoomCenter'],
    ['#sidebarProfile','.profile-studio','#cancelAppearance'],['#appearanceRail','.profile-studio','#cancelAppearance'],['#chatRail','.room-shell.chat-panel-open','#closeChatPanel'],['#workspaceNavigation','.room-shell.navigation-collapsed','#workspaceNavigation'],
    ['#mute','#mute.danger','#mute'],['#deafen','#deafen.danger','#deafen'],['.theme-switch','html[data-color-scheme=light]','.theme-switch'],['#copy','.invite-modal-bg','#closeInvite']];
  for(const [sel,effect,undo] of checks){
    const present=await js(`Boolean(document.querySelector(${JSON.stringify(sel)}))&&getComputedStyle(document.querySelector(${JSON.stringify(sel)})).display!=='none'`);
    if(!present){findings.push({screen:'комната: реальные клики',problem:'кнопки нет на экране',label:sel});continue;}
    await realClick(sel);await wait(300);
    const ok=await js(`Boolean(document.querySelector(${JSON.stringify(effect)}))`);
    findings.push({screen:'комната: реальные клики',problem:ok?'работает':'НЕТ ЭФФЕКТА',label:sel});
    if(ok&&effect.includes('modal')||ok&&effect.includes('studio')||ok&&effect.includes('dialog'))await audit('окно '+sel);
    if(undo){const u=await js(`(()=>{const e=document.querySelector(${JSON.stringify(undo)});if(e){e.click();return true}return false})()`);if(!u)await js("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))");await wait(300);}
  }
  // Settings: every tab.
  await js("document.querySelector('#settings').click()");await wait(400);
  for(const tab of await js('[...document.querySelectorAll("[data-settings-tab]")].map(b=>b.dataset.settingsTab)')){await js(`document.querySelector('[data-settings-tab="${tab}"]').click()`);await wait(250);await audit('настройки: '+tab);}
  await js("document.querySelector('#closeModal')?.click()");await wait(300);
  // Lobby info windows.
  await js("document.querySelector('#leave').click()");await until(()=>js('Boolean(document.querySelector("#lobbyEditProfile"))'),'Back to lobby');await wait(1200);
  for(const sel of ['#lobbyHow','#lobbySounds','#lobbyP2P','#lobbyServerRail']){await realClick(sel);await wait(300);const open=await js('Boolean(document.querySelector(".modal-bg"))');findings.push({screen:'лобби: реальные клики',problem:open?'работает':'НЕТ ЭФФЕКТА',label:sel});if(open){await audit('лобби: окно '+sel);await js("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));document.querySelector('.modal-bg [aria-label*=\"Закрыть\"],.modal-bg #closeInfo,.modal-bg [data-feature-close],.modal-bg .modal-close')?.click()");await wait(300);if(await js('Boolean(document.querySelector(".modal-bg"))'))findings.push({screen:'лобби',problem:'окно не закрывается Escape/крестиком',label:sel});await js("document.querySelectorAll('.modal-bg').forEach(m=>m.remove())");}}
  fs.writeFileSync(path.join(out,'dead-audit.json'),JSON.stringify(findings,null,1));
  console.log('AUDIT',findings.length);for(const f of findings)console.log(`${f.screen} | ${f.problem} | ${f.label} | ${f.id||f.cls} | hit=${f.hitBy}`);
  // Guard: base screens must have no covered controls, every probed control must react.
  const bad=findings.filter(f=>/НЕТ ЭФФЕКТА|НЕ ОТКРЫВАЕТ|не закрывается|нет обработчика/.test(f.problem)||(f.problem==='перекрыт'&&!/^(окно|настройки|лобби: окно|диалог)/.test(f.screen)));
  if(bad.length)throw Error('Dead or covered controls: '+bad.map(f=>f.screen+': '+f.label+' ('+f.problem+')').join('; '));
  console.log('PASS: no covered or dead controls on lobby/room; all probed controls react to real clicks');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

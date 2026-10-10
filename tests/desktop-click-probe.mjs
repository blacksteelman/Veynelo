// Focused real-mouse probes for controls the audit could not classify.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-click-probe-')));
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=s=>a.webContents.executeJavaScript(/\bawait\b/.test(s)?`(async()=>{${s}})()`:s,true);
async function until(fn){for(let i=0;i<150;i++){if(await fn())return;await wait(100);}throw Error('Timeout');}
async function realClick(sel){const [x,y]=await js(`(()=>{const r=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return [Math.round(r.left+r.width/2),Math.round(r.top+r.height/2)];})()`);
  const hit=await js(`(()=>{const h=document.elementFromPoint(${x},${y});return h?(h.id||String(h.className).slice(0,50)||h.tagName):'none'})()`);
  a.webContents.sendInputEvent({type:'mouseDown',x,y,button:'left',clickCount:1});a.webContents.sendInputEvent({type:'mouseUp',x,y,button:'left',clickCount:1});await wait(600);return hit;}
async function run(){try{
  await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();});
  a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
  await until(()=>js('Boolean(document.querySelector("#lobbyHow"))'));await wait(500);
  const hitHow=await realClick('#lobbyHow');console.log('lobbyHow hit=',hitHow,'modal=',await js('[...document.querySelectorAll(".modal-bg,.modal,[role=dialog]")].map(m=>m.className).join(" | ")'));
  await js("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))");await wait(300);await js("document.querySelectorAll('.modal-bg').forEach(m=>m.remove())");
  await js(`navigator.mediaDevices.getUserMedia=async()=>{const c=new AudioContext();await c.resume();return c.createMediaStreamDestination().stream;};document.querySelector('#lobbyJoinByAddress').click();`);await wait(200);
  await js(`for(const [id,v] of [['name','Пегма'],['room','probe']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
  await until(()=>js('Boolean(document.querySelector("#leave"))'));await wait(600);
  const before=await js('document.querySelector("#copy").textContent.trim()');const hitCopy=await realClick('#copy');
  console.log('copy hit=',hitCopy,'before=',before,'after=',await js('document.querySelector("#copy").textContent.trim()'),'toasts=',await js('[...document.querySelectorAll(".toast")].map(t=>t.textContent.trim()).join(" | ")'),'clipboard=',await js('navigator.clipboard.readText().catch(e=>"ERR "+e.name)'));
  console.log('invite window opened=',await js('Boolean(document.querySelector(".invite-modal-bg"))'));await js("document.querySelector('#closeInvite')?.click()");await wait(300);
  const hitView=await realClick('#roomViewQuick');console.log('roomViewQuick hit=',hitView,'dialog=',await js('Boolean(document.querySelector(".room-view-dialog"))'));
  if(await js('Boolean(document.querySelector(".room-view-dialog"))')){await js(`document.querySelector('[data-layout-pick="grid"]').click();document.querySelector('[data-view-done]').click();`);await wait(300);console.log('after pick view=',await js('document.documentElement.dataset.roomView'));}
  code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

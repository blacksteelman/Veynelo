// 15.0: a file sent to the room chat WITHOUT any text is shown — to the sender at once, and again after the room is
// entered anew (the history). Since 12.0 the page threw such a message away in three places while the server kept it.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-roomfile15-')));
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn().catch(()=>false))return;await wait(100);}throw Error('Timeout: '+label);}
const room='file15-'+Date.now().toString(36);
async function enter(){await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Home');
 await js(`for(const k of ['voxora-glass-intro','voxora-field-hint','voxora-first-run-v2'])localStorage.setItem(k,'1');localStorage.setItem('voxora-hints','0');document.querySelector('#lobbyJoinByAddress').click();0`);
 await until(()=>js('Boolean(document.querySelector("#room"))'),'Form');
 await js(`for(const [id,v] of [['name','Пегма'],['room',${JSON.stringify(room)}]]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();0`);
 await until(()=>js('Boolean(document.querySelector(".r15-shell"))'),'Room');await wait(800);
 await js('document.querySelector(".r15-shell").shadowRoot.querySelector("[data-r15=chat]").click();0');
 await until(()=>js('Boolean(document.querySelector("#chatComposer")?.getClientRects().length)'),'Chat open');}
const cards=()=>js(`[...document.querySelectorAll('#workspaceChat .vox-chat-message')].map(m=>({text:m.textContent.replace(/\\s+/g,' ').trim(),link:Boolean(m.querySelector('a[href*="/api/files/"]'))}))`);
(async()=>{try{
 await import('../desktop/main.mjs');await until(async()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 // somebody else keeps the room alive while the page leaves and comes back
 await enter();
 await js(`fetch('/api/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({roomId:${JSON.stringify(room)},roomTitle:${JSON.stringify(room)},name:'Андуча'})}).then(r=>r.json()).then(d=>{window.__keep=setInterval(()=>fetch('/api/state',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({peerId:d.peer.id,token:d.token,speaking:false,muted:true,voiceLevel:0})}),4000);return 1;})`);
 // a file dropped on the window goes into the tray of the room chat; it is sent with an empty text field
 await js(`(()=>{const dt=new DataTransfer();dt.items.add(new File([new Uint8Array(2500)],'план.txt',{type:'text/plain'}));window.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt}));})()`);
 await until(()=>js('Boolean(document.querySelector("#chatAttachments .attach-chip.is-ready"))'),'the file is uploaded into the tray',200);
 assert.equal(await js('document.querySelector("#chatComposer").value'),'','nothing is typed');
 await js('document.querySelector("#chatForm button[type=submit]").click();0');
 await until(async()=>(await cards()).some(c=>/план\.txt/.test(c.text)),'the file message appears for the sender',120);
 let list=await cards();assert.equal(list.filter(c=>/план\.txt/.test(c.text)).length,1,'once');assert.ok(list.find(c=>/план\.txt/.test(c.text)).link,'with a link to download it');
 assert.equal(await js('document.querySelectorAll("#chatAttachments .attach-chip").length'),0,'the tray is empty after sending');
 // leaving and entering again: the same message comes with the history of the room
 await js('document.querySelector("#leave").click();0');await until(()=>js('!document.querySelector(".r15-shell")&&Boolean(document.querySelector(".h15-shell"))'),'Left');await wait(1500);
 await enter();
 await until(async()=>(await cards()).some(c=>/план\.txt/.test(c.text)&&c.link),'the file message is there after entering again',120);
 console.log('PASS: a file without text in the room chat — shown to the sender at once with a download link, the tray empties, and it is there again after the room is entered anew');code=0;
}catch(e){console.error('FAIL: '+(e?.stack||e));}finally{app.emit('before-quit');app.exit(code);}})();

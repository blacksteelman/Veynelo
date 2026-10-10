import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-server-ui-')));
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
let win,code=1;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=s=>win.webContents.executeJavaScript(s,true);
async function run(){try {
  await import('../desktop/main.mjs');
  for(let i=0;i<150;i++){win=BrowserWindow.getAllWindows()[0];if(win&&!win.webContents.isLoading()&&await js('Boolean(document.querySelector("#lobbyServer"))'))break;await wait(100);}
  win.setMinimumSize(320,320);
  await js('document.querySelector("#lobbyServer").focus();document.querySelector("#lobbyServer").click()');
  for(let i=0;i<50&&!await js('Boolean(document.querySelector("#desktopServerUrl"))');i++)await wait(100);
  for(const [w,h] of [[1280,900],[900,600],[390,640]]){
    win.setContentSize(w,h);await wait(200);
    assert(await js(`(()=>{const m=document.querySelector('.desktop-server-modal'),r=m.getBoundingClientRect();return r.top>=-1&&r.bottom<=innerHeight+1&&m.scrollWidth<=m.clientWidth+1})()`),'Dialog fits viewport');
    assert(await js(`document.querySelector('#desktopServerForm').getBoundingClientRect().top<document.querySelector('.desktop-app-preferences').getBoundingClientRect().top`),'Connection precedes preferences');
    await js('document.querySelector("#desktopConnectRemote").click()');
    assert(await js('!document.querySelector("#desktopServerError").hidden'),'Empty address error');
  }
  win.setContentSize(1280,900);await wait(200);
  await js('document.querySelector(".desktop-server-modal").scrollTop=0');
  if(process.env.VOXORA_SERVER_UI_CAPTURE)fs.writeFileSync(process.env.VOXORA_SERVER_UI_CAPTURE,(await win.webContents.capturePage()).toPNG());
  win.webContents.sendInputEvent({type:'keyDown',keyCode:'Escape'});await wait(100);
  assert(await js('!document.querySelector(".desktop-server-modal")'),'Escape closes dialog');
  assert(await js('document.activeElement.id==="lobbyServer"'),'Focus restored');
  console.log('PASS: server dialog desktop/mobile bounds, content order, validation, Escape, focus return');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

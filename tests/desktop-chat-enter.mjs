import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'veynelo-chat-enter-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
let win,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=s=>win.webContents.executeJavaScript(s,true);
async function until(fn){for(let i=0;i<150;i++){if(await fn())return;await wait(100);}throw Error('Timeout '+String(fn));}
async function press(modifiers=[]){for(const type of ['keyDown','keyUp'])win.webContents.sendInputEvent({type,keyCode:'Enter',modifiers});await wait(400);}
(async()=>{try{
 await import('../desktop/main.mjs');await until(()=>{win=BrowserWindow.getAllWindows()[0];return win&&!win.webContents.isLoading();});
 win.setContentSize(1280,800);win.setOpacity(0);win.setSkipTaskbar(true);win.showInactive();win.focus();win.webContents.focus();
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'));
 await js(`document.querySelectorAll('.modal-bg').forEach(m=>m.remove());document.querySelector('#lobbyJoinByAddress').click();0`);
 await until(()=>js('Boolean(document.querySelector("#room"))'));
 await js(`window.__errors=[];window.addEventListener('error',e=>window.__errors.push(e.message));window.addEventListener('unhandledrejection',e=>window.__errors.push(String(e.reason?.stack||e.reason)));0`);
 await js(`for(const [id,v] of [['name','Проверка'],['room','enter-test']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();0`);
 await until(()=>js('Boolean(document.querySelector("#leave"))'));
 await js(`document.querySelector('.r15-shell').shadowRoot.querySelector('[data-r15="chat"]').click();0`);await wait(800);
 await js(`window.__sends=[];const old=window.fetch;window.fetch=(url,opts)=>{if(String(url).includes('/api/chat/send'))window.__sends.push(JSON.parse(opts.body).text);return old(url,opts)};localStorage.setItem('voxora-enter-send','enter');const i=document.querySelector('#chatComposer');i.value='Клавиатура Enter';i.dispatchEvent(new Event('input',{bubbles:true}));i.focus();0`);
 await js(`window.__keys=[];document.addEventListener('keydown',e=>window.__keys.push({key:e.key,target:e.target.id,prevented:e.defaultPrevented}));document.querySelector('#chatComposer').addEventListener('keydown',e=>window.__keys.push({local:true,prevented:e.defaultPrevented}));0`);
 await press();assert.deepEqual(await js('window.__sends'),['Клавиатура Enter'],'Enter submits once');
 await js(`{const field=document.querySelector('#chatComposer');field.value='Новая строка';field.focus();}0`);await press(['shift']);assert.equal(await js('window.__sends.length'),1,'Shift+Enter does not send');
 await js(`{localStorage.setItem('voxora-enter-send','ctrl');const field=document.querySelector('#chatComposer');field.value='Ctrl Enter';field.focus();}0`);await press(['control']);assert.equal(await js('window.__sends.length'),2,'Ctrl+Enter sends');
 assert.deepEqual(await js('window.__errors'),[],'keyboard handlers do not throw');
 const gif=await js(`(async()=>{const host=document.createElement('div'),shadow=host.attachShadow({mode:'open'});const {adoptV15}=await import('/owner15.js');adoptV15(shadow,host);shadow.innerHTML='<div class="h15"><span><img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"></span></div>';document.body.append(host);const prev=document.documentElement.dataset.fx;document.documentElement.dataset.fx='full';for(let i=0;i<50&&!shadow.querySelector('canvas');i++)await new Promise(r=>setTimeout(r,20));const image=shadow.querySelector('img'),canvas=shadow.querySelector('canvas');const moving=getComputedStyle(image).display!=='none'&&getComputedStyle(canvas).display==='none';document.documentElement.dataset.fx='eco';await new Promise(r=>setTimeout(r,100));const economical=getComputedStyle(image).display==='none'&&getComputedStyle(canvas).display!=='none';if(prev===undefined)delete document.documentElement.dataset.fx;else document.documentElement.dataset.fx=prev;host.remove();return {moving,economical};})()`);
 assert.ok(gif.moving,'GIF image is visible without hover in normal mode');assert.ok(gif.economical,'economy mode shows the still frame');
 console.log('PASS: real Enter/Shift+Enter/Ctrl+Enter, no runtime errors; GIF plays without hover and pauses in economy mode');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}})();

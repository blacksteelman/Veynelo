// 13.0 part В2: the obligatory update at start, end to end. A second VEYNELO server holds a fake 99.0.0 installer.
//  case «ok»  — the app does not open the lobby: it shows the update page, downloads, verifies and says it installs
//               (the installer itself is never run in tests), and remembers that it started an install;
//  case «bad» — the file on the server is damaged: three tries, then the reason is shown and the person is let in.
import {app,BrowserWindow} from 'electron';
import {spawn} from 'node:child_process';import crypto from 'node:crypto';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';import {fileURLToPath} from 'node:url';
const CASE=process.env.VOXORA_GATE_CASE||'ok';
const root=fileURLToPath(new URL('../',import.meta.url));
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'voxora-gate-'));app.setPath('userData',path.join(tmp,'user'));
const updates=path.join(tmp,'updates');fs.mkdirSync(updates);
const file='Voxora-Setup-99.0.0-x64.exe';const blob=crypto.randomBytes(6*1024*1024);fs.writeFileSync(path.join(updates,file),blob);
const sha=crypto.createHash('sha512').update(CASE==='bad'?'something else':blob).digest('base64');
fs.writeFileSync(path.join(updates,'latest.json'),JSON.stringify({version:'99.0.0',file,size:blob.length,sha512:sha,notes:'Тестовое обновление'}));
const port=18950+Math.floor(Math.random()*200),origin=`http://127.0.0.1:${port}`;
const srv=spawn(process.execPath.includes('electron')?'node':process.execPath,[path.join(root,'server.mjs')],{env:{...process.env,PORT:String(port),STUN_PORT:'3496',DATA_DIR:path.join(tmp,'data'),VOXORA_UPDATES_DIR:updates},stdio:'ignore'});
Object.assign(process.env,{VOXORA_DESKTOP_SMOKE:'1',VOXORA_DESKTOP_TEST_DRIVER:'1',VOXORA_UPDATE_GATE:'1',VOXORA_UPDATE_DRY:'1',VOXORA_UPDATE_ALLOW_HTTP:'1',VOXORA_UPDATE_PLATFORM:'win32',VOXORA_UPDATE_ORIGIN:origin,VOXORA_UPDATE_RETRY_MS:'400'});
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=300){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
(async()=>{try{
 await until(async()=>{try{return (await fetch(origin+'/api/ready')).ok;}catch{return false;}},'Update server');
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1100,720);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 assert.match(a.webContents.getURL(),/updating\.html\?.*version=99\.0\.0/,'the app opens the update page, not the lobby: '+a.webContents.getURL());
 assert.equal(await js('document.querySelectorAll("button,a,input").length'),0,'no «позже», no «пропустить» — nothing to press');
 assert.match(await js('document.querySelector("#title").textContent'),/99\.0\.0/);
 if(CASE==='ok'){
  await until(()=>js('/Устанавливаю/.test(document.querySelector("#title").textContent)'),'downloaded, verified, installing');
  assert.equal(await js('document.querySelector("#bar").getAttribute("aria-valuenow")'),'100');
  assert.match(await js('document.querySelector("#line").textContent'),/перезапустится/);
  const saved=path.join(tmp,'user','updates',file);assert.ok(fs.existsSync(saved),'installer saved');assert.equal(crypto.createHash('sha512').update(fs.readFileSync(saved)).digest('base64'),sha,'and it is the file the server described');
  const prefs=fs.readdirSync(path.join(tmp,'user')).filter(f=>/\.json$/.test(f)).map(f=>{try{return JSON.parse(fs.readFileSync(path.join(tmp,'user',f),'utf8'));}catch{return {};}}).find(p=>p.updateAttempt);
  assert.deepEqual([prefs?.updateAttempt?.version,prefs?.updateAttempt?.count],['99.0.0',1],'the started install is remembered (two failed ones open the door)');
  try{a.webContents.invalidate();await wait(250);fs.writeFileSync(path.join(process.env.VOXORA_QA_OUT||tmp,'Gate13-installing.png'),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}catch(e){console.log("(no picture of the installing page: "+(e&&e.message||e)+")");}
  console.log('PASS: obligatory update — the app opens the update page instead of the lobby, no way to skip, downloads and verifies 99.0.0, says it installs and restarts, remembers the attempt');
 }else{
  await until(()=>js('document.querySelector("#line").classList.contains("bad")'),'the failed try is explained');
  const line=await js('document.querySelector("#line").textContent');assert.match(line,/контрольная сумма|повреждено/);
  try{a.webContents.invalidate();await wait(150);fs.writeFileSync(path.join(process.env.VOXORA_QA_OUT||tmp,'Gate13-failed.png'),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}catch{}   // the picture is a by-product: the page is about to be replaced by the lobby
  await until(()=>/^http:\/\/127\.0\.0\.1:\d+\/\?desktop=1/.test(a.webContents.getURL())&&!a.webContents.isLoading(),'after three tries the person is let in',300);
  await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))').catch(()=>false),'lobby');
  assert.ok(!fs.existsSync(path.join(tmp,'user','updates',file)),'the damaged file is not kept, nothing is installed');
  await until(()=>js('[...document.querySelectorAll(".voxora-toast,.toast")].some(t=>/Обновление не установилось/.test(t.textContent))').catch(()=>false),'the person is told why the app opened without the update',80);
  console.log('PASS: obligatory update, damaged file — three tries with the reason on the page, nothing installed, then the lobby opens with a notice');
 }
 code=0;
}catch(e){console.error(e);}finally{srv.kill();app.emit('before-quit');app.exit(code);}})();

// Auto-update end to end: a second VEYNELO server publishes a fake 99.0.0 installer in /updates/.
// The desktop app finds it, downloads, verifies SHA-512 and shows the «готова» card; a tampered file is refused.
// The installer is never run. Server route: only latest.json / Voxora-Setup-*.exe, no path escape.
import {app,BrowserWindow} from 'electron';
import {spawn} from 'node:child_process';import crypto from 'node:crypto';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'voxora-upd-'));app.setPath('userData',path.join(tmp,'user'));
const updates=path.join(tmp,'updates');fs.mkdirSync(updates);
const file='Voxora-Setup-99.0.0-x64.exe';const blob=crypto.randomBytes(3*1024*1024);fs.writeFileSync(path.join(updates,file),blob);
const sha=crypto.createHash('sha512').update(blob).digest('base64');
const writeManifest=s=>fs.writeFileSync(path.join(updates,'latest.json'),JSON.stringify({version:'99.0.0',file,size:blob.length,sha512:s,notes:'Тестовое обновление'}));
writeManifest(sha);
const port=18700+Math.floor(Math.random()*200),origin=`http://127.0.0.1:${port}`;
const srv=spawn(process.execPath.includes('electron')?'node':process.execPath,[path.join(root,'server.mjs')],{env:{...process.env,PORT:String(port),STUN_PORT:'3497',DATA_DIR:path.join(tmp,'data'),VOXORA_UPDATES_DIR:updates},stdio:'ignore'});
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
process.env.VOXORA_UPDATE_TEST='1';process.env.VOXORA_UPDATE_ALLOW_HTTP='1';process.env.VOXORA_UPDATE_PLATFORM='win32';process.env.VOXORA_UPDATE_DELAY='800';process.env.VOXORA_UPDATE_ORIGIN=origin;
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=200){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function run(){try{
 await until(async()=>{try{return (await fetch(origin+'/api/ready')).ok;}catch{return false;}},'Update server');
 // Server route rules.
 assert.equal((await fetch(origin+'/updates/latest.json')).status,200);
 assert.equal((await fetch(origin+'/updates/'+file,{method:'HEAD'})).headers.get('content-length'),String(blob.length));
 for(const bad of ['/updates/../server.mjs','/updates/%2e%2e%2fserver.mjs','/updates/evil.exe','/updates/']) assert.equal((await fetch(origin+bad)).status,404,bad);
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
 await until(()=>js('document.querySelector(".app-update-card")?.dataset.state==="ready"'),'Update ready card',300);
 const card=await js('document.querySelector(".app-update-card").textContent');console.log('CARD',card.replace(/\s+/g,' ').slice(0,120));
 assert.match(card,/99\.0\.0 готова/);assert.match(card,/Тестовое обновление/);
 const saved=path.join(tmp,'user','updates',file);assert.ok(fs.existsSync(saved),'installer saved');
 assert.equal(crypto.createHash('sha512').update(fs.readFileSync(saved)).digest('base64'),sha);
 await wait(300);a.webContents.invalidate();fs.writeFileSync(path.join(process.env.VOXORA_QA_OUT||tmp,'Update-ready.png'),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());
 // Tampered: a fresh client (clean dir) must refuse a manifest whose hash does not match the file.
 fs.rmSync(path.join(tmp,'user','updates'),{recursive:true,force:true});
 writeManifest(crypto.createHash('sha512').update('other').digest('base64'));
 const {createUpdater}=await import('../desktop/updater.mjs');let last;
 const u=createUpdater({app,fetchImpl:fetch,getOrigin:()=>origin,isLocal:()=>false,currentVersion:'8.3.2',dir:path.join(tmp,'check2'),allowHttp:true,platform:'win32',onState:s=>{last=s;}});
 await u.check();console.log('TAMPER',last?.status,last?.error);
 assert.equal(last.status,'error');assert.ok(!u.ready());assert.ok(!fs.existsSync(path.join(tmp,'check2',file)),'bad file removed');
 // Same or older version: nothing happens.
 writeManifest(sha);const u2=createUpdater({app,fetchImpl:fetch,getOrigin:()=>origin,isLocal:()=>false,currentVersion:'99.0.0',dir:path.join(tmp,'check3'),allowHttp:true,platform:'win32'});
 assert.equal((await u2.check()).status,'idle');
 // https only without the test switch.
 const u3=createUpdater({app,fetchImpl:()=>{throw Error('must not fetch');},getOrigin:()=>origin,isLocal:()=>false,currentVersion:'1.0.0',dir:path.join(tmp,'check4'),platform:'win32'});
 assert.equal((await u3.check()).status,'idle');
 console.log('PASS: auto-update finds, downloads and verifies a new version; tampered file refused; route locked to update files');code=0;
}catch(e){console.error(e);}finally{srv.kill();app.emit('before-quit');app.exit(code);}}
run();

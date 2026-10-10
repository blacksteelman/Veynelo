// 13.0 part В1: the app finds its server by itself.
//  1) an app with a built-in address and nothing typed opens that server; the built-in server is NOT started;
//  2) the same app when that server is down shows «сервер недоступен» (no lobby of a local server), «Попробовать ещё раз»
//     says it still does not answer, and it opens the server by itself once it is back («работать без сервера» also works);
//  3) the address window keeps the manual field behind «Другой сервер…» and accepts an invitation with a room.
// The "server on the internet" here is a second copy of server.mjs on this machine (loopback http is allowed for it).
import {app,BrowserWindow} from 'electron';
import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import net from 'node:net';import {spawn} from 'node:child_process';import {fileURLToPath} from 'node:url';
const root=path.join(path.dirname(fileURLToPath(import.meta.url)),'..');
const freePort=()=>new Promise((res,rej)=>{const s=net.createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>res(p));});s.on('error',rej);});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,label,tries=200){for(let i=0;i<tries;i++){if(await fn())return true;await wait(150);}throw Error('Timeout: '+label);}
const port=await freePort(),remote='http://127.0.0.1:'+port;let server=null;
function startRemote(){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'voxora-remote-'));server=spawn(process.execPath,[path.join(root,'server.mjs')],{env:{...process.env,ELECTRON_RUN_AS_NODE:'1',HOST:'127.0.0.1',PORT:String(port),DATA_DIR:dir,BUILTIN_STUN:'0',STUN_PORT:'0'},stdio:'ignore',windowsHide:true});
 return until(async()=>{try{return (await (await fetch(remote+'/api/ready')).json()).ready;}catch{return false;}},'remote server up',100);}
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-own-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';process.env.VOXORA_DEFAULT_SERVER=remote;delete process.env.VOXORA_SERVER_URL;
let code=1,a;const js=s=>a.webContents.executeJavaScript(s,true);
(async()=>{try{
 // ---- 2 first: the server is down when the app starts ----
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'window');
 a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 assert.match(a.webContents.getURL(),/offline\.html\?/,'with its server down the app shows the «сервер недоступен» page: '+a.webContents.getURL());
 assert.match(await js('document.querySelector("h1").textContent'),/недоступен/);
 assert.ok((await js('document.querySelector("#address").textContent')).includes('127.0.0.1:'+port),'the page names the server');
 assert.equal(await js('Boolean(document.querySelector("details").open)'),false,'the manual address is behind «Другой сервер…»');
 await js('document.querySelector("#retry").click();0');await until(()=>js('document.querySelector("#state").classList.contains("bad")'),'retry says it still does not answer',120);
 // the server comes back: «Попробовать ещё раз» opens it
 await startRemote();
 await js('document.querySelector("#retry").click();0');
 await until(()=>a.webContents.getURL().startsWith(remote+'/')&&!a.webContents.isLoading(),'the app opens its server once it answers',120);
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))').catch(()=>false),'lobby of the own server');
 // ---- 1: the built-in server was never started ----
 const connection=await js('window.voxoraDesktop.getConnection()');
 assert.equal(connection.mode,'remote');assert.equal(connection.url,remote);assert.equal(connection.localUrl,'','the built-in server is not running beside a server on the internet');
 // ---- 3: the address window ----
 await js('for(const k of ["voxora-glass-intro","voxora-first-run-v2"])localStorage.setItem(k,"1");document.querySelectorAll(".modal-bg").forEach(m=>m.remove());document.querySelector("#lobbyServer").click();0');
 await until(()=>js('Boolean(document.querySelector(".desktop-server-other"))'),'server window');
 assert.equal(await js('document.querySelector(".desktop-server-other").open'),false,'the address field is folded away');
 assert.match(await js('document.querySelector(".desktop-server-other summary").textContent'),/Другой сервер/);
 assert.ok(await js('document.querySelector(".desktop-server-other").contains(document.querySelector("#desktopServerUrl"))'));
 // an invitation with a room, pasted where the address goes, opens that room's page on that server
 const invited=await js(`window.voxoraDesktop.connectToServer(${JSON.stringify(remote+'/room/games-13')})`);assert.equal(invited.ok,true,JSON.stringify(invited));
 await until(()=>/\/room\/games-13\?desktop=1$/.test(a.webContents.getURL()),'the invitation opens the room address: '+a.webContents.getURL(),80);
 // «работать без сервера» starts the built-in server on demand
 await until(()=>js('Boolean(window.voxoraDesktop?.useLocalServer)').catch(()=>false),'bridge');
 const local=await js('window.voxoraDesktop.useLocalServer()');assert.equal(local.ok,true,JSON.stringify(local));
 await until(()=>/^http:\/\/127\.0\.0\.1:\d+\/\?desktop=1/.test(a.webContents.getURL())&&!a.webContents.getURL().startsWith(remote),'the built-in server opens when asked for',120);
 console.log('PASS: own server — down: «сервер недоступен» page, retry, opens by itself when the server is back; up: opens the built-in address with no local server running; address field behind «Другой сервер…»; invitation with a room; «работать без сервера» starts the built-in server on demand');code=0;
}catch(e){console.error(e);}finally{try{server?.kill();}catch{}app.emit('before-quit');app.exit(code);}})();

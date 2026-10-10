// 12.0: the built-in TURN with a real browser stack. Two people in one room, both forced to use the relay only
// (?forceRelay=1): the call must connect through the server's own relay, the voice must really flow, and the
// person menu must say the route is the reserve one. Same machine: this proves the protocol, not a real strict network.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-turn12-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';process.env.TURN_ALLOW_PRIVATE='1';   // the local server may relay inside this machine in this test only
// Chrome does not gather through a server at 127.0.0.1, so the server is announced by this machine's network address.
const lan=Object.values(os.networkInterfaces()).flat().find(i=>i&&i.family==='IPv4'&&!i.internal)?.address;
if(!lan){console.log('PASS: skipped — this machine has no network address to announce the relay by');app.exit(0);}
process.env.STUN_PUBLIC_HOST=lan||'';
let a,b,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=(w,s)=>w.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=200){for(let i=0;i<tries;i++){if(await fn())return true;await wait(100);}throw Error('Timeout: '+label);}
const suffix=Math.random().toString(16).slice(2,6);
async function join(w,name){await js(w,`document.querySelector('#lobbyJoinByAddress').click()`);await until(()=>js(w,'Boolean(document.querySelector("#room"))'),'Form '+name);
 await js(w,`for(const [id,v] of [['name',${JSON.stringify(name)}],['room','turn-${suffix}']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js(w,'Boolean(document.querySelector("#leave"))'),'Room '+name);}
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 const origin=new URL(a.webContents.getURL()).origin;
 await a.loadURL(origin+'/?forceRelay=1');
 b=new BrowserWindow({show:false,width:1280,height:800,webPreferences:{partition:'qa-turn12-b',backgroundThrottling:false}});b.setOpacity(0);b.setSkipTaskbar(true);b.showInactive();await b.loadURL(origin+'/?forceRelay=1');
 for(const w of [a,b]){await until(()=>js(w,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
  await js(w,`for(const k of ['voxora-glass-intro','voxora-field-hint','voxora-first-run-v2'])localStorage.setItem(k,'1');0`);}
 await wait(1500);for(const w of [a,b])await js(w,'document.querySelectorAll(".modal-bg").forEach(m=>m.remove())');
 const health0=await (await fetch(origin+'/api/health')).json();
 assert.equal(health0.builtinTurn,true,'the server has its relay on');
 if(process.env.VOXORA_TURN_DIAG){console.log('DIAG gather',await js(a,`(async()=>{const r=await (await fetch('/api/ice',{method:'POST',headers:{'content-type':'application/json'},body:'{}'})).json();const pc=new RTCPeerConnection({iceServers:r.iceServers,iceTransportPolicy:'all'});pc.createDataChannel('x');const out=[];pc.onicecandidate=e=>{if(e.candidate)out.push(e.candidate.candidate.split(' ').slice(4,8).join(' '));};pc.onicecandidateerror=e=>out.push('ERR '+e.errorCode+' '+e.errorText+' '+e.url+' '+e.address);await pc.setLocalDescription(await pc.createOffer());await new Promise(r=>setTimeout(r,5000));pc.close();return JSON.stringify({urls:r.iceServers.map(x=>x.urls),out});})()`));}
 await join(a,'Пегма'+suffix);await join(b,'Андуча'+suffix);
 await until(async()=>{const s=await js(a,'window.__voxoraDebug.voiceStats()');return s.length===1&&s[0].received>100;},'Voice arrives through the relay',400);
 const before=(await js(a,'window.__voxoraDebug.voiceStats()'))[0].received;await wait(2000);const after=(await js(a,'window.__voxoraDebug.voiceStats()'))[0].received;
 assert.ok(after-before>50,`voice packets keep coming: +${after-before} in two seconds`);
 await until(async()=>/через резервный сервер/.test((await js(a,'window.__voxoraDebug.voice()')).links[0]?.[1]||''),'The route is reported as the reserve one',150);
 const line=(await js(a,'window.__voxoraDebug.voice()')).links[0][1];
 const health=await (await fetch(origin+'/api/health')).json();
 assert.ok(health.turnAllocations>=2,'both people hold a relay allocation: '+health.turnAllocations);
 // the network check sees the relay too
 await js(a,'document.querySelector("#roomCenterHeader").click()');await until(()=>js(a,'Boolean(document.querySelector("#centerNetworkTest"))'),'Room centre');
 await js(a,'document.querySelector("#centerNetworkTest").click()');
 await until(()=>js(a,'/good|warn|bad/.test(document.querySelector("#centerNetworkResult").className)&&!/running/.test(document.querySelector("#centerNetworkResult").className)'),'Network check finished',200);
 const net=await js(a,'[document.querySelector("#centerNetworkResult").className.replace("network-test-result ",""),document.querySelector("#centerNetworkResult").innerText.replace(/\\s+/g," ").trim()]');
 assert.equal(net[0],'good','the check is green: '+net[1]);assert.match(net[1],/Запасной путь готов/);assert.match(net[1],/сервер \d+ мс/i);
 await js(b,'document.querySelector("#leave").click()');await wait(1500);
 console.log(`PASS: call through the built-in TURN only — ${after-before} voice packets in 2 s, ${health.turnAllocations} allocations on the server, person menu «${line}», network check «${net[1]}»`);code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

// The connection to the server drops for a while during a call (5 s, 30 s; 120 s with VOXORA_DROP_LONG=1).
// The page is cut off from the server with network emulation (signalling stops; nothing is reloaded). When the network
// is back, without any action from the person: both people are in the room and see each other, the voice link is
// connected again, a chat message goes through, nobody is listed twice, and the page says what is going on meanwhile.
// Not covered here: loss of the media path itself (UDP) — WebRTC between two windows of one machine cannot be cut.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-drop-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const DROPS=process.env.VOXORA_DROP_LONG?[5,30,120]:[5,30];
let a,b,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=(w,s)=>w.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=200){for(let i=0;i<tries;i++){if(await fn())return true;await wait(100);}throw Error('Timeout: '+label);}
async function join(w,name){await until(()=>js(w,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby '+name);
 await js(w,`localStorage.setItem('voxora-field-hint','1');localStorage.setItem('voxora-first-run-v2','1');localStorage.setItem('voxora-glass-intro','1');document.querySelector('#lobbyJoinByAddress').click()`);await until(()=>js(w,'Boolean(document.querySelector("#room"))'),'Form '+name);
 await js(w,`for(const [id,v] of [['name',${JSON.stringify(name)}],['room','drop']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js(w,'Boolean(document.querySelector("#leave"))'),'Room '+name);}
const people=w=>js(w,'(document.querySelector(".r15-shell")?.shadowRoot.querySelectorAll("[data-r15-person]").length||0)');
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 const origin=new URL(a.webContents.getURL()).origin;
 b=new BrowserWindow({show:false,width:1000,height:700,webPreferences:{partition:'qa-drop-b',backgroundThrottling:false}});b.setOpacity(0);b.setSkipTaskbar(true);b.showInactive();await b.loadURL(origin+'/');
 await until(()=>js(a,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
 await js(a,`window.__pcs=[];const P=window.RTCPeerConnection;window.RTCPeerConnection=function(...x){const p=new P(...x);window.__pcs.push(p);return p;};window.RTCPeerConnection.prototype=P.prototype;Object.assign(window.RTCPeerConnection,{generateCertificate:P.generateCertificate});0`);
 await join(a,'Пегма');await join(b,'Андуча');
 await until(async()=>await people(a)===2&&await people(b)===2,'Two people on both sides');
 const bad=[];
 for(const seconds of DROPS){
  const t0=Date.now();
  a.webContents.session.enableNetworkEmulation({offline:true});
  await wait(Math.min(seconds*1000,6000));
  const during=await js(a,'({room:Boolean(document.querySelector("#leave")),toast:(document.querySelector(".toast-host")?.textContent||"")+" "+(document.querySelector("#roomConnectionCopy")?.textContent||"")})');
  if(!during.room)bad.push(`${seconds} s: the person was thrown out of the room while offline`);
  if(seconds>=30&&!/[Пп]ереподключ|нет связи|связь|сервер/i.test(during.toast))bad.push(`${seconds} s: nothing on screen says the connection is lost («${during.toast.trim().slice(0,60)}»)`);
  await wait(Math.max(0,seconds*1000-(Date.now()-t0)));
  a.webContents.session.disableNetworkEmulation();
  const back=Date.now();
  const ok=await until(async()=>await js(a,'Boolean(document.querySelector("#leave"))')&&await people(a)===2&&await people(b)===2,`after ${seconds} s offline both are in the room again`,450).catch(()=>false);
  const took=Math.round((Date.now()-back)/1000);
  if(!ok){bad.push(`${seconds} s: not back together after 45 s (A sees ${await people(a)}, B sees ${await people(b)}, in room: ${await js(a,'Boolean(document.querySelector("#leave"))')})`);continue;}
  // Voice link and chat really work again.
  const RX='(async()=>{let n=0;for(const p of window.__pcs){if(p.connectionState==="closed")continue;for(const r of (await p.getStats()).values())if(r.type==="inbound-rtp"&&r.kind==="audio")n+=r.packetsReceived||0;}return n;})()';
  const linkGood=w=>js(w,'[...document.querySelectorAll(".field-person:not(.is-self)")].every(e=>e.dataset.link==="good")');
  let voice=await until(async()=>await linkGood(a)&&await linkGood(b),'voice link',300).catch(()=>false);
  if(voice){const before=await js(a,RX);await wait(2000);const after=await js(a,RX);voice=after-before>20;if(!voice)bad.push(`${seconds} s: the link is shown as good but no audio packets arrive (${before} → ${after})`);}
  else bad.push(`${seconds} s: the voice link did not become good on both sides within 30 s`);
  const text='после обрыва '+seconds+' '+Math.random().toString(36).slice(2,7);
  await js(a,'if(!document.querySelector("#chatComposer")?.getClientRects().length)document.querySelector("#chatToggle")?.click()');await wait(400);
  await js(a,`(()=>{const c=document.querySelector('#chatComposer');c.value=${JSON.stringify(text)};c.closest('form').requestSubmit();})()`);
  await js(b,'if(!document.querySelector("#chatComposer")?.getClientRects().length)document.querySelector("#chatToggle")?.click()');
  const chat=await until(()=>js(b,`document.querySelector('#app').innerText.includes(${JSON.stringify(text)})`),'chat',100).catch(()=>false);
  if(!chat)bad.push(`${seconds} s: a chat message does not reach the other person after the reconnect`);
  const dup=await js(b,'(()=>{const n=[...document.querySelectorAll(".field-person .field-name,.person-card .person-name")].map(x=>x.textContent.trim());return n.length!==new Set(n).size?n.join(","):"";})()');
  if(dup)bad.push(`${seconds} s: someone is listed twice (${dup})`);
  console.log('DROP',`${seconds} s offline → together again in ${took} s`,voice?'voice ok':'NO VOICE',chat?'chat ok':'NO CHAT');
  await wait(3500);
 }
 if(bad.length)console.log('FAIL: '+bad.join(' | '));else{console.log(`PASS: server connection lost for ${DROPS.join(', ')} s — the call comes back by itself, voice and chat work, nobody is duplicated`);code=0;}
}catch(e){console.error(e);}finally{try{a?.webContents.session.disableNetworkEmulation();}catch{}app.emit('before-quit');app.exit(code);}}
run();

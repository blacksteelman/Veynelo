// Leak check without a half-hour run: join and leave a room 20 times (a second person stays inside, so every join
// builds a real peer connection). Afterwards the page must not hold more DOM nodes, peer connections, audio contexts
// or JS heap than after the first few rounds.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-joinleave-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('js-flags','--expose-gc');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const ROUNDS=Number(process.env.VOXORA_ROUNDS||20);
let a,b,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=(w,s)=>w.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=200){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function join(w,name){await until(()=>js(w,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby '+name);
 await js(w,`document.querySelector('#lobbyJoinByAddress').click()`);await until(()=>js(w,'Boolean(document.querySelector("#room"))'),'Form '+name);
 await js(w,`for(const [id,v] of [['name',${JSON.stringify(name)}],['room','joinleave']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js(w,'Boolean(document.querySelector("#leave"))'),'Room '+name);}
const sample=async()=>{await js(a,'window.gc?.()');await wait(300);await js(a,'window.gc?.()');return js(a,'({heap:Math.round(performance.memory.usedJSHeapSize/1048576*10)/10,nodes:document.getElementsByTagName("*").length,pcs:window.__pcs.filter(p=>p.connectionState!=="closed"&&p.signalingState!=="closed").length,ctx:window.__ctx.filter(c=>c.state!=="closed").length})');};
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 const origin=new URL(a.webContents.getURL()).origin;
 b=new BrowserWindow({show:false,width:900,height:700,webPreferences:{partition:'qa-joinleave-b',backgroundThrottling:false}});b.setOpacity(0);b.setSkipTaskbar(true);b.showInactive();await b.loadURL(origin+'/');
 await js(b,`localStorage.setItem('voxora-field-hint','1');localStorage.setItem('voxora-first-run-v2','1')`);await join(b,'Андуча');
 await until(()=>js(a,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
 // Count every peer connection and audio context the page creates.
 await js(a,`localStorage.setItem('voxora-glass-intro','1');localStorage.setItem('voxora-field-hint','1');localStorage.setItem('voxora-first-run-v2','1');
   window.__pcs=[];window.__ctx=[];const P=window.RTCPeerConnection;window.RTCPeerConnection=function(...x){const p=new P(...x);window.__pcs.push(p);return p;};window.RTCPeerConnection.prototype=P.prototype;Object.assign(window.RTCPeerConnection,{generateCertificate:P.generateCertificate});
   const C=window.AudioContext;window.AudioContext=function(...x){const c=new C(...x);window.__ctx.push(c);return c;};window.AudioContext.prototype=C.prototype;0`);
 const marks=[];
 for(let i=1;i<=ROUNDS;i++){
  await join(a,'Пегма');await until(()=>js(a,'(document.querySelector(".r15-shell")?.shadowRoot.querySelectorAll("[data-r15-person]").length||0)===2'),'Two on the field, round '+i);await wait(700);
  await js(a,'document.querySelector("#leave").click()');await until(()=>js(a,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby after round '+i);await wait(3200); // the server allows 20 joins a minute per address
  if(i===3||i===ROUNDS){marks.push(await sample());console.log('LEAK round',i,JSON.stringify(marks.at(-1)));}
 }
 const [first,last]=marks,bad=[];
 if(last.pcs>first.pcs)bad.push(`open peer connections grow ${first.pcs} → ${last.pcs}`);
 if(last.pcs>0)bad.push(`${last.pcs} peer connections still open in the lobby`);
 if(last.ctx>first.ctx+1)bad.push(`audio contexts grow ${first.ctx} → ${last.ctx}`);
 if(last.nodes>first.nodes+60)bad.push(`DOM grows ${first.nodes} → ${last.nodes}`);
 if(last.heap>first.heap+4)bad.push(`heap grows ${first.heap} → ${last.heap} MB`);
 if(bad.length)console.log('FAIL: '+bad.join(' | '));else{console.log(`PASS: ${ROUNDS} joins and leaves — peer connections closed, audio contexts ${last.ctx}, DOM ${first.nodes}→${last.nodes}, heap ${first.heap}→${last.heap} MB`);code=0;}
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

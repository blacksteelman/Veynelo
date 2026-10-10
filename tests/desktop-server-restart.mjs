// Reliability: two people are in a call on an external server; the server process is killed and started again.
// Both must come back to the same room by themselves, see each other and get a connected voice link — without
// pressing anything. Also checks that the room survives (saved to DATA_DIR) and chat keeps working.
import {app,BrowserWindow} from 'electron';
import {spawn} from 'node:child_process';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const data=fs.mkdtempSync(path.join(os.tmpdir(),'voxora-restart-'));
app.setPath('userData',path.join(data,'user'));
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
const port=19800+Math.floor(Math.random()*150),origin=`http://127.0.0.1:${port}`;
let srv,a,b,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=(w,s)=>w.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=300,step=100){for(let i=0;i<tries;i++){try{if(await fn())return;}catch{}await wait(step);}throw Error('Timeout: '+label);}
function start(){srv=spawn('node',[path.join(root,'server.mjs')],{env:{...process.env,PORT:String(port),STUN_PORT:'3493',DATA_DIR:data},stdio:'ignore'});}
async function join(w,name){await until(()=>js(w,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby '+name);
 await js(w,`localStorage.setItem('voxora-field-hint','1');localStorage.setItem('voxora-glass-intro','1');document.querySelector('#lobbyJoinByAddress').click();`);await until(()=>js(w,'Boolean(document.querySelector("#room"))'),'Form');
 await js(w,`for(const [id,v] of [['name',${JSON.stringify(name)}],['room','restart-qa']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js(w,'Boolean(document.querySelector("#leave"))'),'Room '+name);}
const linked=w=>js(w,'document.getElementById("roomConnectionCopy")?.dataset.link==="good"');
const roomHasTwo=async()=>{try{const d=await (await fetch(origin+'/api/rooms')).json();return (d.rooms||[]).some(r=>(r.people?.length||r.participants||0)>=2);}catch{return false;}};
const others=w=>js(w,'[...(document.querySelector(".r15-shell")?.shadowRoot.querySelectorAll("[data-r15-person]")||[])].filter(e=>!e.classList.contains("is-self")).map(e=>e.dataset.link||"?").join(",")');
async function run(){try{
 start();await until(async()=>(await fetch(origin+'/api/ready')).ok,'Server up');
 const mk=part=>{const w=new BrowserWindow({show:false,width:1100,height:760,webPreferences:{partition:part,backgroundThrottling:false}});w.setOpacity(0);w.setSkipTaskbar(true);w.showInactive();return w;};
 a=mk('qa-restart-a');b=mk('qa-restart-b');await a.loadURL(origin+'/');await b.loadURL(origin+'/');
 await join(a,'Пегма');await join(b,'Андуча');
 await until(async()=>(await others(a))==='good'&&(await others(b))==='good','Voice connected before restart',400);
 console.log('BEFORE',await others(a),await others(b));
 // Kill the server and bring it back on the same port after a few seconds.
 const t0=Date.now();srv.kill('SIGKILL');await wait(4000);start();
 await until(async()=>(await fetch(origin+'/api/ready')).ok,'Server back');
 await until(async()=>(await js(a,'Boolean(document.querySelector("#leave"))'))&&(await js(b,'Boolean(document.querySelector("#leave"))'))&&(await others(a))==='good'&&(await others(b))==='good'&&(await linked(a))&&(await linked(b))&&(await roomHasTwo()),'Both back in the room with voice',600);
 console.log('AFTER',await others(a),await others(b),'recovered in',Math.round((Date.now()-t0)/1000),'s');
 // Chat still works after the restart.
 await js(a,`(()=>{if(!document.querySelector('#chatComposer')?.getClientRects().length)document.querySelector('#chatToggle').click();})()`);await wait(400);
 await js(a,`(()=>{const i=document.querySelector('#chatComposer');i.value='после перезапуска';i.closest('form').requestSubmit();})()`);
 await js(b,`(()=>{if(!document.querySelector('#chatComposer')?.getClientRects().length)document.querySelector('#chatToggle').click();})()`);
 await until(()=>js(b,'[...document.querySelectorAll(".vox-chat-message")].some(m=>m.textContent.includes("после перезапуска"))'),'Chat after restart',200);
 console.log('PASS: server restart mid-call — both people rejoin the same room on their own, voice reconnects, chat works');code=0;
}catch(e){console.error(e);console.log('STATE A',await js(a,'document.body.innerText.slice(0,300)').catch(()=>''));}finally{srv?.kill();app.exit(code);}}
app.whenReady().then(run);

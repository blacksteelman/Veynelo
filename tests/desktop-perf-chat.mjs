// Cost of an active chat on the receiving side: B sends a message every 400 ms for 8 s while A keeps the
// chat open. Reports A's main-thread work and style/layout counts; also the cost of typing in the composer.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-perfchat-')));
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
let a,b,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=(w,s)=>w.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function join(w,name){await until(()=>js(w,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby '+name);
 await js(w,`localStorage.setItem('voxora-field-hint','1');document.querySelector('#lobbyJoinByAddress').click();`);await until(()=>js(w,'Boolean(document.querySelector("#room"))'),'Form');
 await js(w,`for(const [id,v] of [['name',${JSON.stringify(name)}],['room','perfchat-qa']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);await until(()=>js(w,'Boolean(document.querySelector("#leave"))'),'Room '+name);}
const cdp=(m,p)=>a.webContents.debugger.sendCommand(m,p);
const pick=m=>Object.fromEntries(m.metrics.filter(x=>['RecalcStyleCount','LayoutCount','TaskDuration','ScriptDuration','RecalcStyleDuration','LayoutDuration'].includes(x.name)).map(x=>[x.name,x.value]));
async function measure(label,work){const before=pick(await cdp('Performance.getMetrics'));await work();const after=pick(await cdp('Performance.getMetrics'));
 console.log('PERF',label,JSON.stringify(Object.fromEntries(Object.keys(after).map(k=>[k,Math.round((after[k]-before[k])*(k.endsWith('Duration')?1000:1))]))));}
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 const origin=new URL(a.webContents.getURL()).origin;
 b=new BrowserWindow({show:false,width:1000,height:700,webPreferences:{partition:'qa-perfchat-b',backgroundThrottling:false}});b.setOpacity(0);b.setSkipTaskbar(true);b.showInactive();await b.loadURL(origin+'/');
 await join(a,'Пегма');await join(b,'Андуча');
 a.webContents.debugger.attach('1.3');await cdp('Performance.enable');
 for(const fx of (process.env.VOXORA_FX||'full,balanced').split(',')){
  await js(a,`document.documentElement.dataset.fx=${JSON.stringify(fx)}`);
  await js(a,'document.querySelector(".andu-shell.chat-panel-open")||document.querySelector("#chatToggle")?.click()');await wait(800);
  // Fill history first so the list is long (like a real evening).
  for(let i=0;i<40;i++)await js(b,`fetch('/api/chat/send',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({peerId:window.__vx?.selfId,token:window.__vx?.token,text:'x'})}).catch(()=>{})`);
  await measure(`idle chat open ${fx} 5s`,()=>wait(5000));
  await measure(`receiving 20 msgs ${fx} 8s`,async()=>{for(let i=0;i<20;i++){await js(b,`(()=>{const i=document.querySelector('#chatComposer');if(!i){document.querySelector('#chatToggle')?.click();return;}i.value='Сообщение номер ${i} — проверяем нагрузку 🎮';i.closest('form').requestSubmit();})()`);await wait(400);}});
  await measure(`typing 40 chars ${fx}`,async()=>{await js(a,'document.querySelector("#chatComposer").focus()');for(let i=0;i<40;i++){a.webContents.sendInputEvent({type:'char',keyCode:'a'});await wait(50);}});
  await js(a,'document.querySelector("#chatComposer").value=""');
 }
 console.log('MSGS',await js(a,'document.querySelectorAll(".vox-chat-message").length'));
 console.log('PASS: chat load sampled');code=0;
}catch(e){console.error(e);}finally{try{a?.webContents.debugger.detach();}catch{}app.emit('before-quit');app.exit(code);}}
run();

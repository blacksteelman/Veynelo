// Speed and memory: app start → lobby, «Подключиться» → in the room, chat open, channel open, channel switch,
// then a 3-minute call between two clients sampling JS heap and DOM size (a steady rise = leak).
// Prints SPEED lines; with VOXORA_SPEED_LIMITS=1 fails when a step is slower than its budget.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
const T0=Date.now();
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-speed-')));
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('js-flags','--expose-gc');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
let a,b,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=(w,s)=>w.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=600,step=25){for(let i=0;i<tries;i++){if(await fn())return;await wait(step);}throw Error('Timeout: '+label);}
const result={};const mark=async(name,fn)=>{const t=Date.now();await fn();result[name]=Date.now()-t;console.log('SPEED',name.padEnd(16),result[name],'ms');};
const MINUTES=Number(process.env.VOXORA_SPEED_MINUTES||3);
async function run(){try{
 await import('../desktop/main.mjs');
 await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop',2000);
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 await until(()=>js(a,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
 result.start=Date.now()-T0;console.log('SPEED','start→lobby'.padEnd(16),result.start,'ms');
 await js(a,`localStorage.setItem('voxora-field-hint','1');localStorage.setItem('voxora-glass-intro','1')`);
 await js(a,`document.querySelector('#lobbyJoinByAddress').click()`);await until(()=>js(a,'Boolean(document.querySelector("#room"))'),'Form');
 await js(a,`for(const [id,v] of [['name','Пегма'],['room','speed']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}`);
 await mark('join',async()=>{await js(a,`document.querySelector('#join').click()`);await until(()=>js(a,'Boolean(document.querySelector("#leave"))'),'Room');});
 await mark('chat-open',async()=>{await js(a,'if(!document.querySelector("#chatComposer")?.getClientRects().length)document.querySelector("#chatToggle").click()');await until(()=>js(a,'Boolean(document.querySelector("#chatComposer")?.getClientRects().length)'),'Chat');});
 await until(()=>js(a,'Boolean(document.querySelector("[data-channel-open]"))'),'Channels list');
 await mark('channel-open',async()=>{await js(a,'document.querySelector("[data-channel-open]").click()');await until(()=>js(a,'Boolean(document.querySelector(".channel-sheet .channel-empty,.channel-sheet .channel-message"))'),'Channel sheet');});
 // Second channel, then switch back and forth.
 await js(a,'document.querySelector("[data-channels-nav] [data-channel-create]").click()');await until(()=>js(a,'Boolean(document.querySelector(".channel-new input"))'),'Create form');
 await js(a,`(()=>{const f=document.querySelector('.channel-new');f.querySelector('input').value='скорость-'+Date.now().toString(36);f.requestSubmit();})()`);
 await until(()=>js(a,'document.querySelectorAll("[data-channel-open]").length>=2'),'Two channels');
 await mark('channel-switch',async()=>{for(let i=0;i<4;i++){const idx=i%2;await js(a,`document.querySelectorAll("[data-channel-open]")[${idx}].click()`);await until(()=>js(a,`document.querySelector(".channel-sheet .channel-title b")?.textContent==="#"+document.querySelectorAll("[data-channel-open]")[${idx}].textContent.trim()`),'Switch');}});
 result['channel-switch']=Math.round(result['channel-switch']/4);
 await js(a,'document.querySelector(".channel-sheet [data-close]")?.click()');
 // Memory during a call with a second person talking (fake mic tone) and chat traffic.
 const origin=new URL(a.webContents.getURL()).origin;
 b=new BrowserWindow({show:false,width:1100,height:760,webPreferences:{partition:'qa-speed-b',backgroundThrottling:false}});b.setOpacity(0);b.setSkipTaskbar(true);b.showInactive();await b.loadURL(origin+'/room/speed');
 await until(()=>js(b,'Boolean(document.querySelector("#name"))||Boolean(document.querySelector("#lobbyJoinByAddress"))'),'B lobby');
 await js(b,`localStorage.setItem('voxora-field-hint','1');(document.querySelector('#lobbyJoinByAddress')?.click())`);await until(()=>js(b,'Boolean(document.querySelector("#room"))'),'B form');
 await js(b,`for(const [id,v] of [['name','Андуча'],['room','speed']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js(b,'Boolean(document.querySelector("#leave"))'),'B room');
 const sample=async()=>{await js(a,'window.gc?.()');return js(a,'({heap:Math.round(performance.memory.usedJSHeapSize/1048576*10)/10,nodes:document.getElementsByTagName("*").length})');};
 const samples=[];await wait(5000);samples.push(await sample());
 for(let m=0;m<MINUTES;m++){
   for(let k=0;k<6;k++){await js(b,`(()=>{const i=document.querySelector('#chatComposer');if(!i)return;i.value='нагрузка ${m}-${k} '+Math.random().toString(36).slice(2);i.closest('form').requestSubmit();})()`);await wait(10000);}
   samples.push(await sample());console.log('MEM',`min ${m+1}`,JSON.stringify(samples.at(-1)));
 }
 const first=samples[1]||samples[0],last=samples.at(-1);
 result.heapGrowthPerMin=+((last.heap-first.heap)/Math.max(1,samples.length-2)).toFixed(2);
 result.nodesGrowth=last.nodes-first.nodes;
 console.log('SPEED','heap/min'.padEnd(16),result.heapGrowthPerMin,'MB','nodes +'+result.nodesGrowth);
 const budgets={start:6000,join:2500,'chat-open':400,'channel-open':600,'channel-switch':400};
 const over=Object.entries(budgets).filter(([k,v])=>result[k]>v).map(([k,v])=>`${k} ${result[k]}>${v}`);
 if(result.heapGrowthPerMin>2)over.push(`heap grows ${result.heapGrowthPerMin} MB/min`);
 console.log('RESULT',JSON.stringify(result));
 if(process.env.VOXORA_SPEED_LIMITS&&over.length)console.log('FAIL: '+over.join('; '));else{console.log('PASS: speed measured'+(over.length?' (over budget: '+over.join('; ')+')':' — all within budget'));code=0;}
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

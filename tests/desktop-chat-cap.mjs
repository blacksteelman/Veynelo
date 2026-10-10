// Long-call memory in minutes instead of half an hour: 175 room-chat messages (server limit 18 per 10 s).
// The page keeps at most 150 messages, so DOM size and JS heap must stop growing once the history is full.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-cap-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('js-flags','--expose-gc');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
const sample=async()=>{await js('window.gc?.()');return js('({heap:Math.round(performance.memory.usedJSHeapSize/1048576*10)/10,nodes:document.getElementsByTagName("*").length,messages:document.querySelectorAll("[data-chat-message]").length})');};
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
 await js(`localStorage.setItem('voxora-field-hint','1');document.querySelector('#lobbyJoinByAddress').click()`);await until(()=>js('Boolean(document.querySelector("#room"))'),'Form');
 await js(`for(const [id,v] of [['name','Пегма'],['room','cap']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js('Boolean(document.querySelector("#leave"))'),'Room');
 await js('if(!document.querySelector("#chatComposer")?.getClientRects().length)document.querySelector("#chatToggle")?.click()');await wait(500);
 const marks={};
 for(let i=1;i<=175;i++){
  await js(`(()=>{const c=document.querySelector('#chatComposer');c.value='сообщение ${i} '+'текст '.repeat(${i%5});c.closest('form').requestSubmit();})()`);await wait(600);
  if(i===150||i===175){await wait(1500);marks[i]=await sample();console.log('CAP',i,JSON.stringify(marks[i]));}
 }
 const grow=marks[175].nodes-marks[150].nodes,heap=+(marks[175].heap-marks[150].heap).toFixed(1);
 const ok=marks[175].messages<=150&&marks[150].messages>=140&&Math.abs(grow)<=60&&heap<1;
 console.log(ok?`PASS: room chat keeps ${marks[175].messages} messages; after the limit nodes ${grow>=0?'+':''}${grow}, heap ${heap>=0?'+':''}${heap} MB`:`FAIL: ${JSON.stringify(marks)}`);code=ok?0:1;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

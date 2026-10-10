// Lobby dialogs behind the bottom links (Саундборд / Качество связи / Сервер) in dark and light.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-lobbydlg-')));
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=100){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function shot(name){await wait(500);a.webContents.invalidate();await wait(150);fs.writeFileSync(path.join(out,name),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
const close=async()=>{await js('document.querySelectorAll(".modal-bg").forEach(m=>m.remove())');await wait(200);};
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 await until(()=>js('Boolean(document.querySelector("#lobbyServerRail"))'),'Lobby');
 for(const scheme of ['dark','light']){
  if(scheme==='light'){await js('document.querySelector(".theme-switch")?.click()');await until(()=>js('document.documentElement.dataset.colorScheme==="light"'),'Light');}
  for(const [id,name] of [['#lobbyServerRail','server'],['#lobbySounds','sounds'],['#lobbyP2P','p2p'],['#lobbyHow','how']]){
   const ok=await js(`(()=>{const b=document.querySelector(${JSON.stringify(id)});b?.click();return Boolean(b)})()`);
   if(!ok){console.log('MISSING',id);continue;}
   await until(()=>js('Boolean(document.querySelector(".modal-bg"))'),'Dialog '+name);await shot(`Lobby-${name}-${scheme}.png`);await close();
  }
 }
 console.log('PASS: lobby dialog screenshots');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

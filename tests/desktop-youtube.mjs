// Real YouTube in «Смотреть вместе» (needs internet): the embed must play, not show error 153.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-yt-')));
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
const yt=[];
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 a.webContents.session.webRequest.onBeforeSendHeaders({urls:['*://*.youtube-nocookie.com/*','*://*.youtube.com/*']},(d,cb)=>{if(d.resourceType==='subFrame')yt.push(d.url.slice(0,80)+' | Referer='+(d.requestHeaders.Referer||'none'));cb({requestHeaders:d.requestHeaders});});
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
 await js(`localStorage.setItem('voxora-field-hint','1');document.querySelector('#lobbyJoinByAddress').click();`);
 await until(()=>js('Boolean(document.querySelector("#room"))'),'Form');
 await js(`for(const [id,v] of [['name','Пегма'],['room','yt-qa']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js('Boolean(document.querySelector("#leave"))'),'Room');
 await js('document.querySelector("#watchTogetherButton").click()');await until(()=>js('Boolean(document.querySelector(".watch-start"))'),'Form');
 await js(`(()=>{const f=document.querySelector('.watch-start');f.url.value=${JSON.stringify(process.env.VOXORA_YT||'https://www.youtube.com/watch?v=aqz-KE-bpKQ')};f.requestSubmit();})()`);
 await until(()=>js('Boolean(document.querySelector(".watch-together iframe"))'),'Embed');
 await wait(9000);
 fs.writeFileSync(path.join(out,'YT-embed.png'),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());
 console.log('FRAMES',yt.join(' || '));
 console.log('FALLBACK',await js('Boolean(document.querySelector(".watch-fallback"))'));
 console.log('PASS: youtube embed captured');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

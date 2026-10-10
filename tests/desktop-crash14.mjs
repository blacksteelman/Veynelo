// 14.0 Л5: the window crashes → the crash page (what happened, what is safe, a report to copy) → «Открыть снова» brings the lobby back.
import {app,BrowserWindow} from 'electron';
import assert from 'node:assert/strict';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-crash-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||os.tmpdir();
let a;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){try{if(await fn())return true;}catch{}await wait(100);}throw Error('Timeout: '+label);}
(async()=>{let failed=false;try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1100,720);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();a.webContents.setAudioMuted(true);
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
 a.webContents.forcefullyCrashRenderer();
 await until(()=>a.webContents.getURL().includes('crashed.html')&&!a.webContents.isLoading(),'the crash page');
 const page=await js('({h:document.querySelector("h1").textContent,report:document.querySelector("#report").textContent,bridge:typeof window.voxoraDesktop?.reopenAfterCrash,buttons:[...document.querySelectorAll("button")].map(b=>b.textContent)})');
 assert.match(page.h,/сбоя/);assert.match(page.report,/Версия: \d+\.\d+\.\d+/);assert.match(page.report,/Что случилось: .+\(/);assert.match(page.report,/вне комнаты/);
 assert.deepEqual(page.buttons,['Открыть снова','Скопировать отчёт']);assert.equal(page.bridge,'function','the page can ask to reopen');
 assert.ok(!/https?:\/\/(?!127\.0\.0\.1|localhost)/.test(page.report.replace(/Сервер: \S+/,'')),'the report holds nothing but local facts');
 a.webContents.invalidate();await wait(300);try{fs.writeFileSync(path.join(out,'Crash14.png'),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}catch{}
 await js('document.querySelector("#reopen").click()');
 await until(()=>!a.webContents.getURL().includes('crashed.html')&&js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'the lobby after «Открыть снова»',200);
 // a second crash is shown again (the first one is not remembered forever)
 a.webContents.forcefullyCrashRenderer();await until(()=>a.webContents.getURL().includes('crashed.html'),'the crash page again');
 console.log('PASS: crash page — shown after the window crashes, report with version and cause, «Открыть снова» returns the lobby, a second crash is shown too');
}catch(e){failed=true;console.error('FAIL: '+(e?.stack||e));}finally{app.emit('before-quit');app.exit(failed?1:0);}})();

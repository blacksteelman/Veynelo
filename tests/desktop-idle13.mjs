// 13.0 part Б: the app must not go back to being greedy. In every look: a lobby nobody touches for a quarter of a
// minute has no running endless animation and asks for no frames; the same when the window is minimised; the pace is
// 30 frames a second at most (the monitor of the machine may be 144–165 Hz).
import {app,BrowserWindow} from 'electron';
import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-idle-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const THEMES=(process.env.VOXORA_IDLE_THEMES||'glass,olive').split(',');
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return true;await wait(100);}throw Error('Timeout: '+label);}
const PROBE=`(async()=>{let raf=0;const orig=window.requestAnimationFrame;window.requestAnimationFrame=cb=>{raf++;return orig(cb);};await new Promise(r=>setTimeout(r,2000));window.requestAnimationFrame=orig;
 const run=document.getAnimations().filter(x=>x.playState==='running'&&x.effect?.getComputedTiming().iterations===Infinity).map(x=>x.animationName||'?');
 return {raf,run,resting:window.__voxoraPace?.resting(),fps:window.__voxoraPace?.fps(),activity:document.documentElement.dataset.activity};})()`;
(async()=>{try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();a.webContents.setAudioMuted(true);
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');const seen=[];
 for(const theme of THEMES){
  await js(`for(const k of ['voxora-glass-intro','voxora-field-hint','voxora-first-run-v2','voxora-hint-wrist','voxora-hint-pda'])localStorage.setItem(k,'1');localStorage.setItem('voxora-name','Покой');localStorage.setItem('voxora-hints','0');localStorage.setItem('voxora-performance-mode','full');sessionStorage.setItem('voxora-termlink-boot','1');sessionStorage.setItem('voxora-pda-boot','1');localStorage.setItem('voxora-design-v1',JSON.stringify({surface:${JSON.stringify(theme)},accent:'#d9a441',radius:14,mode:'dark'}));setTimeout(()=>location.reload(),50);0`);
  await wait(400);await until(()=>js(`document.documentElement.dataset.design===${JSON.stringify(theme)}&&Boolean(document.querySelector("#lobbyJoinByAddress"))`).catch(()=>false),'Look '+theme);
  await js('document.querySelectorAll(".modal-bg").forEach(m=>m.remove());0');
  // the test window is never in focus, so the app already treats it as "not looked at": everything endless rests
  await wait(6000);const r=await js(PROBE);seen.push(theme+': '+JSON.stringify(r));
  assert.equal(r.resting,true,theme+': a window that is not in focus rests');
  assert.deepEqual(r.run,[],theme+': no endless animation keeps running in a lobby nobody looks at');
  assert.ok(r.raf<=4,theme+': a resting lobby asks for no frames (asked '+r.raf+' in 2 s)');
  assert.ok(r.fps<=30,theme+': the pace is 30 frames a second at most, got '+r.fps);
  // a touch wakes the decorations only when the window is in focus; out of focus they keep resting
  await js('document.dispatchEvent(new PointerEvent("pointermove",{bubbles:true}));0');await wait(300);
  assert.equal((await js(PROBE)).resting,true,theme+': out of focus stays at rest even when the mouse passes over');
 }
 console.log('PASS: at rest the app draws nothing — '+THEMES.length+' looks: no endless animation and no frame requests in an unfocused lobby, pace at most 30 a second');code=0;
 if(process.env.VOXORA_IDLE_LIST==='1')seen.forEach(x=>console.log('IDLE '+x));
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}})();

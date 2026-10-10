// Application-owned Electron smoke test, isolated from the user's VEYNELO profile.
import {app,BrowserWindow,ipcMain} from 'electron';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {startProcessAudio,resolveWindowProcess} from '../desktop/process-audio.mjs';
import {detectedGame} from '../desktop/activity.mjs';
import assert from 'node:assert/strict';
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'voxora-native-qa-'));
app.setPath('userData',profile);app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
const children=[];let audio,window,server,exitCode=1;
function tone(hz){const child=spawn(path.resolve('tests/NativeTone.exe'),[String(hz)],{windowsHide:true,stdio:['pipe','pipe','pipe']});children.push(child);return child;}
async function run(){try {
  assert.equal(detectedGame('private-process|1\ncs2|0\nr5apex|1'),'Apex Legends');
  assert.equal(detectedGame('cs2|0\nr5apex|0','Apex Legends'),'Apex Legends');
  assert.equal(detectedGame('javaw|1\nprivate-process|0'),'');
  await app.whenReady();
  const target=tone(440),other=tone(880);
  const [targetBytes]=await Promise.all([once(target.stdout,'data'),once(other.stdout,'data')]);
  const hwnd=String(targetBytes[0]).trim(),helper=path.resolve('desktop/native/Voxora.ProcessAudio.exe');
  const selected=await resolveWindowProcess(helper,`window:${hwnd}:0`);assert.equal(selected.pid,target.pid);
  await assert.rejects(resolveWindowProcess(helper,'screen:0:0'));
  const files=new Map([['/process-audio.js','public/process-audio.js'],['/process-audio-worklet.js','public/process-audio-worklet.js'],['/desktop-audio-renderer.js','tests/desktop-audio-renderer.js']]);
  server=http.createServer((req,res)=>{
    if(req.url==='/'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>VEYNELO native QA</title><p>Native audio isolation test</p>');return;}
    const file=files.get(req.url);if(!file){res.writeHead(404);res.end();return;}res.writeHead(200,{'Content-Type':'text/javascript'});res.end(fs.readFileSync(file));
  }).listen(0,'127.0.0.1');await once(server,'listening');
  window=new BrowserWindow({show:false,webPreferences:{preload:path.resolve('desktop/preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false}});
  ipcMain.handle('voxora:start-application-audio',()=>{
    audio=startProcessAudio(helper,selected,{onData:(id,pcm)=>window.webContents.send('voxora:application-audio',{id,pcm}),onEnd:id=>window.webContents.send('voxora:application-audio',{id,ended:true})});return audio.ready;
  });
  ipcMain.on('voxora:ack-application-audio',(_event,id)=>{if(audio?.id===id)audio.ack();});
  ipcMain.handle('voxora:stop-application-audio',(_event,id)=>{if(audio?.id===id)audio.stop();});
  await window.loadURL(`http://127.0.0.1:${server.address().port}`);
  const result=await window.webContents.executeJavaScript("import('/desktop-audio-renderer.js').then(module=>module.run())");
  console.log('VOXORA_NATIVE_WEBRTC_QA='+JSON.stringify(result));exitCode=0;
}catch(error){console.error(error.stack||error);}finally{
  audio?.stop();for(const child of children){child.stdin.end('\n');setTimeout(()=>child.kill(),600).unref();}
  window?.destroy();server?.close();
  // Generated isolated profile is intentionally retained for diagnostics.
  app.exit(exitCode);
}}
run();

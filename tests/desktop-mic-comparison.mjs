import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'veynelo-mic-compare-')));
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
let win,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{try{
 await import('../desktop/main.mjs');
 for(let i=0;i<150;i++){win=BrowserWindow.getAllWindows()[0];if(win&&!win.webContents.isLoading())break;await wait(100);}
 win.setContentSize(1280,800);win.setOpacity(0);win.setSkipTaskbar(true);win.showInactive();
 const result=await win.webContents.executeJavaScript(`(async()=>{
  const {recordMicrophonePair,mountMicComparison}=await import('/mic-comparison.js');
  const ctx=new AudioContext();await ctx.resume();const osc=ctx.createOscillator(),raw=ctx.createMediaStreamDestination(),processed=ctx.createMediaStreamDestination(),gain=ctx.createGain();gain.gain.value=.2;osc.connect(raw);osc.connect(gain).connect(processed);osc.start();
  processed.stream.voxoraProcessing={raw:raw.stream};
  const blobs=await recordMicrophonePair(processed.stream,{duration:250});
  const {processMicrophone}=await import('/noise-processing.js');
  const actual=await processMicrophone(raw.stream.clone(),{enabled:true});
  const rnnoise=actual.voxoraProcessing.engine==='RNNoise';
  const actualBlobs=await recordMicrophonePair(actual,{duration:300});
  const meterHost=document.createElement('div');document.body.append(meterHost);const disposeMeter=mountMicComparison(meterHost,{openMicrophone:async()=>actual});
  await meterHost.querySelector('[data-record]').onclick();const overload=meterHost.querySelector('[data-mic-peak]').textContent.includes('перегруз');disposeMeter();meterHost.remove();
  const controller=new AbortController();const pending=recordMicrophonePair(processed.stream,{duration:10000,signal:controller.signal});controller.abort();let aborted=false;try{await pending;}catch(e){aborted=e.name==='AbortError';}
  const host=document.createElement('div');document.body.append(host);let resolve,unregistered=false;
  const acquired=processed.stream.clone();acquired.voxoraProcessing={raw:raw.stream};
  const close=mountMicComparison(host,{openMicrophone:()=>new Promise(r=>resolve=r),registerOutput:()=>()=>unregistered=true});
  host.querySelector('[data-record]').click();close();resolve(acquired);await new Promise(r=>setTimeout(r,50));
  const stopped=acquired.getTracks().every(t=>t.readyState==='ended'),unchanged=raw.stream.getTracks().every(t=>t.readyState==='live');
  host.remove();osc.stop();raw.stream.getTracks().forEach(t=>t.stop());processed.stream.getTracks().forEach(t=>t.stop());await ctx.close();return {sizes:blobs.map(b=>b.size),actualSizes:actualBlobs.map(b=>b.size),rnnoise,aborted,stopped,unchanged,unregistered,overload};
 })()`,true);
 assert.ok(result.sizes.every(n=>n>0),'both simultaneous recordings contain audio');assert.ok(result.aborted,'cancel rejects');assert.ok(result.stopped,'close during acquisition releases late stream');assert.ok(result.unchanged,'test does not stop unrelated tracks');assert.ok(result.unregistered,'output unregistered on close');
 assert.ok(result.rnnoise&&result.actualSizes.every(n=>n>0),'paired recording works through actual RNNoise worklet');
 assert.ok(result.overload,'full-scale input warns about overload');
 await win.webContents.executeJavaScript(`document.querySelectorAll('.modal-bg').forEach(m=>m.remove());document.querySelector('.h15-shell').shadowRoot.querySelector('[data-h15=settings]').click();0`);
 await wait(500);
 await win.webContents.executeJavaScript(`document.querySelector('[data-mic-listen]').click();0`);await wait(500);
 fs.writeFileSync(path.join(process.env.VOXORA_QA_OUT||os.tmpdir(),'mic-comparison-current.png'),(await win.webContents.capturePage()).toPNG());
 console.log('PASS: paired MediaRecorder audio, cancellation, late microphone cleanup and isolated output lifecycle');code=0;
}catch(e){console.error('FAIL',e);}finally{app.emit('before-quit');app.exit(code);}})();

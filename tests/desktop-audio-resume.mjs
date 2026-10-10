// A suspended audio context must not silently mute a call: the microphone chain (RNNoise) resumes by itself.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-resume-')));
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1100,760);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
 // Record every AudioContext the page creates; the mic gets a real oscillator stream.
 await js(`window.__contexts=[];const Native=window.AudioContext;window.AudioContext=class extends Native{constructor(...args){super(...args);window.__contexts.push(this);const add=this.audioWorklet.addModule.bind(this.audioWorklet);this.audioWorklet.addModule=(...m)=>{this.__worklet=true;return add(...m);};}};
  localStorage.setItem('voxora-field-hint','1');
  navigator.mediaDevices.getUserMedia=async()=>{const c=new Native();await c.resume();const o=c.createOscillator(),d=c.createMediaStreamDestination();o.connect(d);o.start();return d.stream;};
  document.querySelector('#lobbyJoinByAddress').click();`);
 await until(()=>js('Boolean(document.querySelector("#room"))'),'Form');
 await js(`for(const [id,v] of [['name','Пегма'],['room','resume-qa']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js('Boolean(document.querySelector("#leave"))'),'Room');
 await until(()=>js('window.__contexts.some(c=>c.sampleRate===48000&&c.state==="running")'),'Processing context running',100);
 const before=await js('window.__contexts.map(c=>c.sampleRate+":"+c.state).join(",")');console.log('CONTEXTS',before);
 await js('Promise.all(window.__contexts.filter(c=>c.state==="running").map(c=>c.suspend())).then(()=>1)');
 await wait(1500);console.log('STATES',await js('window.__contexts.map((c,i)=>i+":"+c.state+":"+(c.__worklet?"worklet":"")).join(",")'));
 await until(()=>js('window.__contexts.filter(c=>c.__worklet).length>0&&window.__contexts.filter(c=>c.__worklet&&c.state!=="closed").every(c=>c.state==="running")'),'Processing context resumed by itself',40);
 // Speaking detection (VAD) resumes too; the UI-sound context wakes on its next cue (M twice).
 await js('document.activeElement?.blur()');for(let i=0;i<2;i++){for(const type of ['keyDown','keyUp'])a.webContents.sendInputEvent({type,keyCode:'M'});await wait(400);}
 await wait(500);
 assert.equal(await js('window.__contexts.filter(c=>c.state==="suspended").length'),0,'No context left suspended');
 console.log('AFTER',await js('window.__contexts.map(c=>c.sampleRate+":"+c.state).join(",")'));
 console.log('PASS: suspended microphone context resumes on its own');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

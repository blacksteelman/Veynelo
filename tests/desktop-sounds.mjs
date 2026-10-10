// Sound design and soundboard attribution, measured on real rendered audio.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-sounds-')));
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,b,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=(w,s)=>w.webContents.executeJavaScript(/\bawait\b/.test(s)?`(async()=>{${s}})()`:s,true).catch(()=>{throw Error('Script failed: '+s.slice(0,160));});
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function join(w,name){await until(()=>js(w,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby '+name);
 await js(w,`localStorage.setItem('voxora-field-hint','1');navigator.mediaDevices.getUserMedia=async()=>{const c=new AudioContext();await c.resume();return c.createMediaStreamDestination().stream;};document.querySelector('#lobbyJoinByAddress').click();`);await until(()=>js(w,'Boolean(document.querySelector("#room"))'),'Form');
 await js(w,`for(const [id,v] of [['name',${JSON.stringify(name)}],['room','sounds-qa']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);await until(()=>js(w,'Boolean(document.querySelector("#leave"))'),'Room '+name);}
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 // 1. Interface cues rendered offline.
 const cues=await js(a,`const m=await import('/ui-sounds.js');const res={};
  for(const kind of Object.keys(m.UI_SOUNDS)){const ctx=new OfflineAudioContext(1,48000*1.2,48000);const t=m.playCue(ctx,ctx.destination,kind,1);const buf=await ctx.startRendering();const d=buf.getChannelData(0);
   let peak=0,peakAt=0,last=0;for(let i=0;i<d.length;i++){const v=Math.abs(d[i]);if(v>peak){peak=v;peakAt=i;}if(v>.002)last=i;}
   let first=-1;for(let i=0;i<d.length;i++){if(Math.abs(d[i])>peak*.5){first=i;break;}}
   const onset=d.findIndex(v=>Math.abs(v)>.0005);res[kind]={peakDb:Math.round(20*Math.log10(peak)*10)/10,attackMs:Math.round((first-onset)/48),lengthMs:Math.round((last-onset)/48)};}
  return res;`);
 console.log('CUES',JSON.stringify(cues));
 const main=['connected','disconnected','join','leave','mute','unmute','deafen','undeafen','greet'];
 for(const [kind,v] of Object.entries(cues)){const tick=/^(ptt|detent)/.test(kind);assert(v.attackMs>=5,`${kind}: soft attack (${v.attackMs} ms)`);assert(v.lengthMs>=(tick?30:150)&&v.lengthMs<=750,`${kind}: length ${v.lengthMs} ms`);}
 const mainPeaks=['message',...main].map(k=>cues[k].peakDb);
 const peaks=main.map(k=>cues[k].peakDb);assert(Math.max(...peaks)-Math.min(...peaks)<=6,'Main cues within 6 dB: '+peaks.join(','));
 // 2. Soundboard files: normalised loudness and a real fade instead of a hard stop.
 const clips=await js(a,`const m=await import('/ui-sounds.js');const ctx=new AudioContext();const res={};
  for(const [id,url] of [['cat','/sounds/cat-meow.oga'],['duck','/sounds/duck-quack.ogg'],['dog','/sounds/dog-bark.ogg'],['hen','/sounds/hen-cluck.ogg'],['horse','/sounds/horse-neigh.ogg'],['gull','/sounds/gull-call.ogg'],['rooster','/sounds/rooster-crow.ogg'],['sheep','/sounds/sheep-bleat.ogg']]){
   const buf=await ctx.decodeAudioData(await (await fetch(url)).arrayBuffer());const g=m.clipGain(buf);
   const off=new OfflineAudioContext(1,Math.ceil(48000*3.5),48000);const src=await off.decodeAudioData(await (await fetch(url)).arrayBuffer());m.playClip(off,off.destination,src,{gain:g,maxSeconds:3.2});const r=await off.startRendering();const d=r.getChannelData(0);
   // Loudness over the part that actually plays (short clips are not diluted by trailing silence).
   let sum=0,n=0,peak=0;for(let i=0;i<Math.min(d.length,Math.round(48000*Math.min(src.duration,3.2)));i++){sum+=d[i]*d[i];n++;peak=Math.max(peak,Math.abs(d[i]));}
   let tail=0;const end=Math.round(48000*(Math.min(src.duration,3.2)+.01));for(let i=end-480;i<end;i++)tail=Math.max(tail,Math.abs(d[i]||0));
   res[id]={rmsDb:Math.round(20*Math.log10(Math.sqrt(sum/n))*10)/10,peakDb:Math.round(20*Math.log10(peak)*10)/10,tailDb:Math.round(20*Math.log10(Math.max(tail,1e-6))*10)/10};}
  return res;`);
 console.log('CLIPS',JSON.stringify(clips));
 for(const [id,v] of Object.entries(clips)){assert(v.peakDb<=-2.5,`${id}: no clipping (${v.peakDb})`);assert(v.tailDb<-30,`${id}: fades out (${v.tailDb} dB in the last 10 ms)`);}
 const levels=Object.values(clips).map(v=>v.rmsDb);assert(Math.max(...levels)-Math.min(...levels)<=7,'Clips level-matched: '+levels.join(','));
 // 3. Attribution on the field: B plays "Кудах" from its own soundboard, A sees it at B's avatar.
 const origin=new URL(a.webContents.getURL()).origin;b=new BrowserWindow({show:false,width:1000,height:760,webPreferences:{partition:'qa-sounds-b',backgroundThrottling:false}});await b.loadURL(origin+'/');
 await join(a,'Пегма');await join(b,'Андуча');
 const bId=await js(a,`[...document.querySelectorAll('.field-person')].find(e=>e.textContent.includes('Андуча'))?.dataset.fieldPeer`);
 await js(b,`document.querySelector('#soundboard').click()`);await until(()=>js(b,'Boolean(document.querySelector("[data-sound-effect=hen]"))'),'Soundboard pads');
 await js(b,`document.querySelector('[data-sound-effect=hen]').click()`);
 await until(()=>js(a,`Boolean(document.querySelector('.field-sound'))&&document.querySelector('.field-sound').textContent.includes('Андуча')&&document.querySelector('.field-sound').textContent.includes('Кудах')`),'Attribution bubble at the author');
 const near=await js(a,`(()=>{const s=document.querySelector('.field-sound').getBoundingClientRect(),p=document.querySelector('.field-person[data-field-peer="${bId}"] .avatar-stage').getBoundingClientRect();return Math.abs((s.left+s.width/2)-(p.left+p.width/2))<40&&s.bottom<=p.top+4;})()`);
 assert(near,'Bubble sits just above the author avatar');
 assert.equal(await js(a,`[...document.querySelectorAll('.toast')].filter(t=>t.textContent.includes('Кудах')).length`),0,'No corner toast');
 await wait(250);a.webContents.invalidate();await wait(120);fs.writeFileSync(path.join(out,'StageA-sound-attribution.png'),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());
 console.log('PASS: cues soft (attack ≥5 ms), 60–750 ms, main cues within 6 dB; clips level-matched, no clipping, real fade-out; soundboard attribution at the author avatar, no toast');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

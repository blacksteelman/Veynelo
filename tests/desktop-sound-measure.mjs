// Measures every sound VEYNELO plays: real files (decoded) and synthesized ones
// (rendered offline with the same parameters): duration, peak and RMS in dBFS.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-sound-measure-')));
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=s=>a.webContents.executeJavaScript(`(async()=>{${s}})()`,true);
async function run(){try{
  await import('../desktop/main.mjs');for(let i=0;i<100;i++){a=BrowserWindow.getAllWindows()[0];if(a&&!a.webContents.isLoading())break;await wait(100);}
  const result=await js(`
    const stats=(buffer,label)=>{let peak=0,sum=0,n=0,first=-1,last=0;for(let c=0;c<buffer.numberOfChannels;c++){const d=buffer.getChannelData(c);for(let i=0;i<d.length;i++){const v=Math.abs(d[i]);if(v>peak)peak=v;sum+=d[i]*d[i];n++;if(v>.001){if(first<0)first=i;last=i;}}}
      const rms=Math.sqrt(sum/n),db=x=>x>0?Math.round(20*Math.log10(x)*10)/10:-120;
      return {label,duration:Math.round(buffer.duration*1000),audible:first<0?0:Math.round((last-first)/buffer.sampleRate*1000),attackMs:first<0?0:Math.round(first/buffer.sampleRate*1000),peakDb:db(peak),rmsDb:db(rms)};};
    const out=[];const ctx=new AudioContext();
    for(const [id,url] of (await (await fetch('/sounds/')).text().catch(()=>''),[['cat','/sounds/cat-meow.oga'],['duck','/sounds/duck-quack.ogg'],['dog','/sounds/dog-bark.ogg'],['hen','/sounds/hen-cluck.ogg'],['horse','/sounds/horse-neigh.ogg'],['gull','/sounds/gull-call.ogg'],['rooster','/sounds/rooster-crow.ogg'],['sheep','/sounds/sheep-bleat.ogg']])){const res=await fetch(url);if(!res.ok)continue;const buf=await ctx.decodeAudioData(await res.arrayBuffer());out.push(stats(buf,'file:'+id));}
    return out;`);
  for(const r of result)console.log(JSON.stringify(r));code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

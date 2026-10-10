// Every themed cue («Терминал», «Зона») renders to audible, non-clipping sound (OfflineAudioContext).
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-tsound-')));
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 const res=await a.webContents.executeJavaScript(`(async()=>{const m=await import('/theme-sounds.js');const out={};
   const kinds=['message','mention','join','leave','mute','unmute','deafen','undeafen','ptt-on','ptt-off','greet','disconnected','reaction','status','hand','game-win','connected','theme-tab','theme-boot','theme-door','theme-level','theme-geiger','theme-hover','theme-select','theme-menu-up','theme-menu-down'];
   for(const theme of ['terminal','zone','olive'])for(const kind of kinds){if(!m.hasThemeCue(kind,theme))continue;
     const ctx=new OfflineAudioContext(1,48000*2,48000);const g=ctx.createGain();g.connect(ctx.destination);const dur=m.playThemeCue(ctx,g,kind,theme);
     const buf=await ctx.startRendering();const d=buf.getChannelData(0);let s=0,peak=0;for(const x of d){s+=x*x;peak=Math.max(peak,Math.abs(x));}
     out[theme+':'+kind]=[+Math.sqrt(s/d.length).toFixed(4),+peak.toFixed(3),+dur.toFixed(2)];}
   const ui=await import('/ui-sounds.js');
   for(const kind of Object.keys(ui.UI_SOUNDS)){const ctx=new OfflineAudioContext(2,48000*2,48000);const g=ctx.createGain();g.connect(ctx.destination);const dur=ui.playCue(ctx,g,kind,1);
     const buf=await ctx.startRendering();const d=buf.getChannelData(0);let s=0,peak=0;for(const x of d){s+=x*x;peak=Math.max(peak,Math.abs(x));}
     out['ui:'+kind]=[+Math.sqrt(s/d.length).toFixed(4),+peak.toFixed(3),+dur.toFixed(2)];}
   return out;})()`,true);
 for(const [k,[rms,peak,dur]] of Object.entries(res)){console.log('CUE',k,rms,peak,dur);assert.ok(rms>0.0005,k+' is silent');assert.ok(peak<=1,k+' clips');}
 console.log(`PASS: ${Object.keys(res).length} themed cues audible, none clipping`);code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

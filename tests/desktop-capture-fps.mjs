// Real capture, not a canvas: the system window capturer (desktopCapturer → getDisplayMedia) records this app's own
// window while it animates, with the exact constraints the screen dialog uses. Prints the frame rate the SOURCE
// really delivers for 30 / 60 / 120 and the captured size. VOXORA_CAPTURE_LIMITS=1 fails below 80 % of 30 and 60.
import {app,BrowserWindow,desktopCapturer} from 'electron';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-capture-')));
app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';let code=1;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function run(){try{
 await import('../desktop/main.mjs');let w;for(let i=0;i<150;i++){w=BrowserWindow.getAllWindows()[0];if(w&&!w.webContents.isLoading())break;await wait(100);}
 // The window has to be really on screen to be captured; it is small, in a corner, never focused.
 w.setContentSize(960,540);w.setPosition(0,0);w.setSkipTaskbar(true);w.showInactive();w.webContents.setBackgroundThrottling(false);
 const title='VEYNELO capture QA '+Date.now();w.setTitle(title);
 w.webContents.session.setDisplayMediaRequestHandler(async(_request,callback)=>{
  const sources=await desktopCapturer.getSources({types:['window','screen'],thumbnailSize:{width:0,height:0}});
  const own=sources.find(s=>s.name===title)||sources.find(s=>s.id.startsWith('window:')&&/VEYNELO/i.test(s.name));
  callback(own?{video:own}:{});});
 await w.webContents.executeJavaScript(`(()=>{document.title=${JSON.stringify(title)};const c=document.createElement('canvas');c.width=960;c.height=540;c.style.cssText='position:fixed;inset:0;z-index:2147483647;width:100vw;height:100vh';document.body.append(c);const x=c.getContext('2d');let n=0;
   const f=()=>{n++;x.fillStyle='#16202c';x.fillRect(0,0,960,540);for(let i=0;i<14;i++){x.fillStyle='hsl('+((i*25+n*4)%360)+' 70% 55%)';x.fillRect((i*71+n*9)%960,(i*37+n*5)%540,120,70);}x.fillStyle='#fff';x.font='22px monospace';x.fillText('capture frame '+n,30,40);requestAnimationFrame(f);};f();})()`);
 await wait(800);w.setTitle(title);
 const bad=[];
 for(const fps of [30,60,120]){
  const r=await w.webContents.executeJavaScript(`(async()=>{
   const {screenCaptureOptions}=await import('/collaboration.js');
   const stream=await navigator.mediaDevices.getDisplayMedia(screenCaptureOptions({quality:1080,fps:${fps},audio:false}));
   const track=stream.getVideoTracks()[0],v=document.createElement('video');v.muted=true;v.srcObject=stream;await v.play();
   let frames=0,stop=false;const tick=()=>{frames++;if(!stop)v.requestVideoFrameCallback(tick);};v.requestVideoFrameCallback(tick);
   await new Promise(r=>setTimeout(r,1000));const from=frames,t0=performance.now();await new Promise(r=>setTimeout(r,4000));
   const got=(frames-from)/((performance.now()-t0)/1000);stop=true;const s=track.getSettings();track.stop();
   return {fps:+got.toFixed(1),setting:Math.round(s.frameRate||0),w:v.videoWidth,h:v.videoHeight,cursor:s.cursor||'',surface:s.displaySurface||'',label:track.label};
  })()`,true);
  console.log('CAPTURE',`asked ${fps}`,`→ source ${r.fps} fps`,`(track says ${r.setting})`,`${r.w}x${r.h}`,r.surface,r.cursor?'cursor='+r.cursor:'');
  if(fps<=60&&r.fps<fps*.8)bad.push(`asked ${fps}, the source gives ${r.fps} fps`);
 }
 if(bad.length&&process.env.VOXORA_CAPTURE_LIMITS)console.log('FAIL: '+bad.join(' | '));else{console.log('PASS: real window capture measured'+(bad.length?' (below target: '+bad.join(' | ')+')':' — the source delivers the chosen 30 and 60 fps'));code=0;}
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

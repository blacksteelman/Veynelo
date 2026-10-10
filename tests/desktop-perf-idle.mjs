// Idle cost of a quiet room with the chat open (what an integrated GPU pays while nothing happens).
// Reports running infinite animations, blurred layers and 5-second deltas of style/layout/script work.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-perf-')));
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
const cdp=(m,p)=>a.webContents.debugger.sendCommand(m,p);
async function sample(label){
  const pick=m=>Object.fromEntries(m.metrics.filter(x=>['RecalcStyleCount','LayoutCount','TaskDuration','ScriptDuration','RecalcStyleDuration','LayoutDuration'].includes(x.name)).map(x=>[x.name,x.value]));
  const before=pick(await cdp('Performance.getMetrics'));
  const frames=await js(`new Promise(r=>{let n=0;const t0=performance.now();const f=()=>{n++;if(performance.now()-t0<5000)requestAnimationFrame(f);else r(n)};requestAnimationFrame(f)})`);
  const after=pick(await cdp('Performance.getMetrics'));
  const d=Object.fromEntries(Object.keys(after).map(k=>[k,Math.round((after[k]-before[k])*(k.endsWith('Duration')?1000:1))]));
  const anim=await js(`(()=>{const list=document.getAnimations().filter(x=>x.effect?.getComputedTiming().iterations===Infinity&&x.playState==='running');
    const names={};for(const x of list){const el=x.effect.target;const k=(x.animationName||'?')+' @ '+(el?.id?'#'+el.id:'')+(el?.className?.baseVal??el?.className??'').toString().split(' ')[0]+(x.effect.pseudoElement||'');names[k]=(names[k]||0)+1;}
    const blurred=[...document.querySelectorAll('*')].filter(e=>{const s=getComputedStyle(e);return s.backdropFilter&&s.backdropFilter!=='none'&&e.getClientRects().length}).length;
    return {infinite:list.length,names,blurred};})()`);
  console.log('PERF',label,JSON.stringify({rafFramesIn5s:frames,...d,...anim}));
}
async function run(){try{
  await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
  a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
  a.webContents.debugger.attach('1.3');await cdp('Performance.enable');
  await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
  await wait(1500);await sample('lobby');
  await js(`localStorage.setItem('voxora-field-hint','1');document.querySelector('#lobbyJoinByAddress').click();`);
  await until(()=>js('Boolean(document.querySelector("#room"))'),'Form');
  await js(`for(const [id,v] of [['name','Пегма'],['room','perf-qa']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
  await until(()=>js('Boolean(document.querySelector("#leave"))'),'Room');await wait(2500);
  await sample('room');
  await js('document.querySelector("#chatToggle")?.click()');await wait(1500);
  for(const fx of ['full','balanced','eco']){await js(`document.documentElement.dataset.fx=${JSON.stringify(fx)}`);await wait(600);await sample('room+chat '+fx);}
  const bal=await js(`(()=>{document.documentElement.dataset.fx='balanced';return document.getAnimations().filter(x=>x.effect?.getComputedTiming().iterations===Infinity&&x.playState==='running').length})()`);
  if(bal>0)throw Error('Endless animations still running in balanced: '+bal);
  console.log('PASS: idle performance sampled');code=0;
}catch(e){console.error(e);}finally{try{a?.webContents.debugger.detach();}catch{}app.emit('before-quit');app.exit(code);}}
run();

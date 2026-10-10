// Own window frame: the window buttons (minimise / maximise / close) are drawn by Windows in the theme's ink colour
// over the page. In every look, in the lobby and in a room, at a normal and at a large window size, the ink must
// stand out against what is really painted under each button: contrast at least 3:1 against the median colour of the
// 18×18 px spot where the glyph sits. Reads real pixels of the page (capturePage); the glyphs themselves are drawn by
// the system and are not in this picture — their look is checked by eye (tests/desktop-frame-shot.mjs).
// VOXORA_CONTRAST_THEMES=glass-dark,zone-dark limits the looks.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-frame-contrast-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('force-device-scale-factor','1');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const ALL=['glass-dark','glass-light','olive-dark'];
const LOOKS=(process.env.VOXORA_CONTRAST_THEMES||ALL.join(',')).split(',');
const SIZES=[[1280,800],[1784,1080]];
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return true;await wait(100);}throw Error('Timeout: '+label);}
const lum=([r,g,b])=>{const f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4;};return .2126*f(r)+.7152*f(g)+.0722*f(b);};
const ratio=(x,y)=>{const A=lum(x),B=lum(y);return (Math.max(A,B)+.05)/(Math.min(A,B)+.05);};
const parse=c=>{const s=String(c).trim();if(s.startsWith('#')){const h=s.length===4?s.slice(1).replace(/./g,x=>x+x):s.slice(1,7);return [0,2,4].map(i=>parseInt(h.slice(i,i+2),16));}return (s.match(/[\d.]+/g)||[0,0,0]).slice(0,3).map(Number);};
async function spots(){
 const [w]=a.getContentSize();a.webContents.invalidate();await wait(160);
 const img=await a.webContents.capturePage({x:w-140,y:0,width:140,height:34},{stayHidden:true});const size=img.getSize(),bmp=img.toBitmap(),k=size.width/140;
 // Three buttons of about 46 px; the glyph is in the middle of each.
 return [0,1,2].map(i=>{const cx=Math.round((i*46.7+23)*k),cy=Math.round(17*k),half=Math.round(9*k),px=[];
  for(let y=cy-half;y<cy+half;y++)for(let x=cx-half;x<cx+half;x++){const o=(y*size.width+x)*4;px.push([bmp[o+2],bmp[o+1],bmp[o]]);}
  px.sort((p,q)=>lum(p)-lum(q));return px[px.length>>1];});
}
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();a.webContents.setBackgroundThrottling(false);
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
 await js(`for(const k of ['voxora-glass-intro','voxora-field-hint','voxora-first-run-v2','voxora-hint-wrist','voxora-hint-pda','voxora-field-intro'])localStorage.setItem(k,'1');localStorage.setItem('voxora-seen-release','99.0');0`);
 if(!await js('document.documentElement.classList.contains("vx-own-frame")')){console.log('PASS: skipped — the own window frame is not used on this system');code=0;return;}
 const bad=[],rows=[];
 for(const look of LOOKS){const [theme,scheme]=look.split('-');
  await js(`sessionStorage.setItem('voxora-termlink-boot','1');sessionStorage.setItem('voxora-pda-boot','1');localStorage.setItem('voxora-design-v1',${JSON.stringify(JSON.stringify({surface:theme,accent:'#ff8a5c',radius:14,mode:scheme}))});location.reload()`);
  await until(()=>js(`document.documentElement.dataset.design===${JSON.stringify(theme)}&&Boolean(document.querySelector("#lobbyJoinByAddress"))`),'Look '+look);
  for(const screen of ['lobby','room']){
   if(screen==='room'){await js(`document.querySelector('#lobbyJoinByAddress').click()`);await until(()=>js('Boolean(document.querySelector("#room"))'),'Form');
    await js(`for(const [id,v] of [['name','Пегма'],['room','contrast']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);await until(()=>js('Boolean(document.querySelector("#leave"))'),'Room');}
   for(const [w,h] of SIZES){a.setContentSize(w,h);await wait(screen==='room'?1500:900);
    // No decoration of a device case (screw, lamp, key) may sit under the window buttons.
    const under=await js(`[...document.querySelectorAll('.vx-screw,#vxWrist *,#vxWristKeys *,[class*="vx-pda"]')].filter(e=>{const r=e.getBoundingClientRect();return r.width>3&&r.height>3&&r.width<80&&r.right>innerWidth-140&&r.top<34&&getComputedStyle(e).display!=='none'&&getComputedStyle(e).visibility!=='hidden';}).map(e=>String(e.className).slice(0,30))`);
    if(under.length)bad.push(`${look} / ${screen} / ${w}x${h}: под кнопками окна деталь корпуса: ${under.join(', ')}`);
    const ink=parse(await js('getComputedStyle(document.documentElement).getPropertyValue("--frame-ink")'));
    const got=await spots();const ratios=got.map(p=>ratio(ink,p));const worst=Math.min(...ratios);
    rows.push(`${look.padEnd(15)} ${screen.padEnd(5)} ${w}x${h}  ${ratios.map(r=>r.toFixed(1)).join(' / ')}`);
    if(worst<3){bad.push(`${look} / ${screen} / ${w}x${h}: кнопки окна ${ratios.map(r=>r.toFixed(1)).join(' / ')} (свернуть / развернуть / закрыть), чернила rgb(${ink}) на фоне rgb(${got[ratios.indexOf(worst)]})`);
     const out=process.env.VOXORA_QA_OUT;if(out)fs.writeFileSync(path.join(out,`FrameContrast-${look}-${screen}-${w}.png`),(await a.webContents.capturePage({x:w-300,y:0,width:300,height:80},{stayHidden:true})).toPNG());}}
   if(screen==='room'){await js('document.querySelector("#leave").click()');await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Back');await wait(3100);}
  }
 }
 for(const r of rows)console.log('CONTRAST',r);
 if(bad.length)console.log('FAIL: '+bad.join(' | '));else{console.log(`PASS: window buttons stand out (≥3:1) in ${LOOKS.length} looks, lobby and room, at ${SIZES.map(s=>s.join('×')).join(' and ')}`);code=0;}
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

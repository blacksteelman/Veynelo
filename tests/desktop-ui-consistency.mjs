// Design-system audit: opens every main dialog and reports its radius, padding, title size, close button and
// primary/secondary buttons. With VOXORA_UI_STRICT=1 it fails when dialogs disagree (one system, one look).
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-ui-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
const measure=`(()=>{const bg=[...document.querySelectorAll('.modal-bg')].pop();const m=bg?.querySelector('.modal')||bg;if(!m)return null;
  const cs=getComputedStyle(m),h=m.querySelector('h3,h2'),x=m.querySelector('#closeModal,#closeInvite,#closeAnduInfo,[data-close],header button[aria-label="Закрыть"]');
  const btn=b=>b?{h:Math.round(b.getBoundingClientRect().height),r:getComputedStyle(b).borderRadius,fs:getComputedStyle(b).fontSize,fw:getComputedStyle(b).fontWeight}:null;
  return {radius:cs.borderRadius,pad:cs.paddingLeft,title:h?getComputedStyle(h).fontSize+'/'+getComputedStyle(h).fontWeight:'-',close:x?Math.round(x.getBoundingClientRect().width)+'px r'+getComputedStyle(x).borderRadius:'-',
    primary:btn(m.querySelector('.primary,button[type=submit].primary')),secondary:btn(m.querySelector('.secondary-button'))};})()`;
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
 await js(`localStorage.setItem('voxora-glass-intro','1');localStorage.setItem('voxora-field-hint','1')`);
 const report={};const close=async()=>{await js('document.querySelectorAll(".modal-bg").forEach(m=>m.remove())');await wait(150);};
 for(const [name,open] of [['server','#lobbyServerRail'],['how','#lobbyHow,[data-lobby-info=how]'],['account','[data-account-open]']]){await close();await js(`document.querySelector(${JSON.stringify(open)})?.click()`);await wait(700);report[name]=await js(measure);}
 await close();await js(`document.querySelector('#lobbyJoinByAddress').click()`);await until(()=>js('Boolean(document.querySelector("#room"))'),'Form');
 await js(`for(const [id,v] of [['name','Пегма'],['room','ui-audit']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js('Boolean(document.querySelector("#leave"))'),'Room');await wait(600);
 for(const [name,open] of [['settings','#settings'],['soundboard','#soundboard'],['center','#roomCenterHeader'],['invite','#copy'],['studio','#appearanceRail'],['events','#eventsRail']]){await close();await js(`document.querySelector(${JSON.stringify(open)})?.click()`);await wait(800);report[name]=await js(measure);}
 await close();for(const type of ['keyDown','char','keyUp'])a.webContents.sendInputEvent({type,keyCode:'?'});await wait(600);report.shortcuts=await js(measure);
 for(const [k,v] of Object.entries(report))console.log('UI',k.padEnd(11),JSON.stringify(v));
 // «Оформление» is a side panel with its own shape; inner padding is layout, not look.
 const dialogs=Object.entries(report).filter(([k,v])=>v&&k!=='studio').map(([,v])=>v);
 const vals=f=>new Set(dialogs.map(f).filter(x=>x!=='-'&&x!==0));
 const spread={radius:vals(v=>v.radius),title:vals(v=>v.title),close:vals(v=>v.close),primaryH:vals(v=>v.primary?.h??'-'),secondaryH:vals(v=>v.secondary?.h??'-')};
 for(const [k,s] of Object.entries(spread))console.log('SPREAD',k,[...s].join(' | '));
 const bad=Object.entries(spread).filter(([k,s])=>[...s].filter(x=>x!=='-').length>1).map(([k])=>k);
 if(process.env.VOXORA_UI_STRICT&&bad.length){console.log('FAIL: dialogs differ in '+bad.join(', '));}else{console.log('PASS: dialog audit'+(bad.length?' (differences: '+bad.join(', ')+')':' — all consistent'));code=0;}
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

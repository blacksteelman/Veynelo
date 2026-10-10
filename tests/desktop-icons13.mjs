// 13.0 part Г2: every button that shows only an icon has the icon in the middle of its press area (the bell and the
// light-scheme switch were 3–6 px off before 12.1). Checked in each look on the lobby, the room, the chat, the
// settings and the appearance window. VOXORA_ICONS_THEMES chooses the looks, VOXORA_ICONS_LIST=1 prints every button.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-icons-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const THEMES=(process.env.VOXORA_ICONS_THEMES||'glass,olive').split(','),SCHEMES=(process.env.VOXORA_ICONS_SCHEMES||'dark,light').split(','),LIST=process.env.VOXORA_ICONS_LIST==='1';
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return true;await wait(100);}throw Error('Timeout: '+label);}
const PROBE=`(()=>{const out=[];for(const b of document.querySelectorAll('button,[role=button],a.icon-button')){const r=b.getBoundingClientRect();if(r.width<16||r.height<16||!b.getClientRects().length)continue;const cs=getComputedStyle(b);if(cs.visibility==='hidden'||Number(cs.opacity)===0)continue;
  const text=[...b.childNodes].filter(n=>n.nodeType===3).map(n=>n.nodeValue).join('').trim()+[...b.children].filter(c=>!c.matches('svg,i,.vx-g,.sr-only,[hidden]')&&c.getClientRects().length&&getComputedStyle(c).display!=='none'&&!c.querySelector('svg')).map(c=>c.textContent).join('').trim();if(text)continue;
  const icons=[...b.querySelectorAll('svg')].filter(g=>g.getClientRects().length&&getComputedStyle(g).display!=='none');if(icons.length!==1)continue;const g=icons[0].getBoundingClientRect();if(g.width<6)continue;
  if([...b.querySelectorAll('*')].some(c=>!c.contains(icons[0])&&c!==icons[0]&&!icons[0].contains(c)&&c.getClientRects().length&&c.textContent.trim()&&getComputedStyle(c).position!=='absolute'))continue;
  const dx=g.left+g.width/2-r.left-r.width/2,dy=g.top+g.height/2-r.top-r.height/2;
  out.push({name:(b.id?'#'+b.id:'.'+String(b.className).trim().split(/\\s+/).slice(0,2).join('.'))+' «'+(b.getAttribute('aria-label')||b.title||'').slice(0,22)+'»',dx:Math.round(dx*10)/10,dy:Math.round(dy*10)/10,size:Math.round(r.width)+'x'+Math.round(r.height)});}return out;})()`;
const click=sel=>js(`document.querySelector(${JSON.stringify(sel)})?.click();0`);
const closeAll=()=>js('document.querySelector("#closeLobbyConnect")?.click();document.querySelectorAll(".modal-bg").forEach(m=>m.remove());0');
(async()=>{try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();a.webContents.setAudioMuted(true);
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
 const bad=[];let seen=0;const suffix=Math.random().toString(16).slice(2,6);
 const look=async(tag,screen)=>{await wait(400);for(const b of await js(PROBE)){seen++;if(LIST)console.log(`ICON ${tag} ${screen}: ${b.name} ${b.size} off ${b.dx},${b.dy}`);if(Math.abs(b.dx)>1.5||Math.abs(b.dy)>1.5)bad.push(`${tag} / ${screen}: ${b.name} ${b.size} — icon is ${b.dx} px right, ${b.dy} px down of the middle`);}};
 for(const theme of THEMES)for(const scheme of SCHEMES){const tag=theme+'-'+scheme;
  await js(`for(const k of ['voxora-glass-intro','voxora-field-hint','voxora-first-run-v2','voxora-hint-wrist','voxora-hint-pda'])localStorage.setItem(k,'1');localStorage.setItem('voxora-name','Значок');localStorage.setItem('voxora-hints','0');sessionStorage.setItem('voxora-termlink-boot','1');sessionStorage.setItem('voxora-pda-boot','1');localStorage.setItem('voxora-design-v1',JSON.stringify({surface:${JSON.stringify(theme)},accent:'#d9a441',radius:14,mode:${JSON.stringify(scheme)}}));setTimeout(()=>location.reload(),50);0`);
  await wait(400);await until(()=>js(`document.documentElement.dataset.design===${JSON.stringify(theme)}&&Boolean(document.querySelector("#lobbyJoinByAddress"))`).catch(()=>false),'Look '+tag);await wait(1500);await closeAll();
  await look(tag,'lobby');
  await click('#lobbySettings');await wait(600);await look(tag,'settings');await closeAll();
  await click('#lobbyJoinByAddress');await until(()=>js('Boolean(document.querySelector("#room"))'),'form');await look(tag,'join form');
  await js(`for(const [id,v] of [['name','Значок'],['room','icons-${suffix}']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();0`);
  await until(()=>js('Boolean(document.querySelector("#leave"))'),'room');await wait(1300);await js('document.querySelectorAll(".modal-bg").forEach(m=>m.remove());0');
  await look(tag,'room');
  await js('if(!document.querySelector("#chatComposer")?.getClientRects().length)document.querySelector("#chatToggle")?.click();0');await wait(600);await look(tag,'chat');
  await click('#soundboard');await wait(600);await look(tag,'soundboard');await closeAll();
  await click('#leave');await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'lobby again');await wait(3400);}
 const uniq=[...new Set(bad)];for(const b of uniq.slice(0,80))console.log('BAD '+b);
 console.log(`SUMMARY ${seen} icon buttons looked at in ${THEMES.length*SCHEMES.length} looks, off-centre ${uniq.length}`);
 if(!uniq.length){console.log(`PASS: icon buttons — ${seen} looked at in ${THEMES.length} themes × ${SCHEMES.length} schemes (lobby, settings, join form, room, chat, soundboard): every icon within 1.5 px of the middle`);code=0;}else console.log('FAIL: '+uniq.length+' icons off-centre');
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}})();

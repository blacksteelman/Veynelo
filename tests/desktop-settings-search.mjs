// Search in the settings: 30 words a person would type. Each must lead somewhere — a visible section with a matching
// row, or a button that opens the place where the setting lives (appearance, games). A nonsense word shows the hint.
// Clearing the field or pressing a tab brings the normal view back. Checked in the lobby and inside a room.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-settings-search-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
const QUERIES=['микрофон','наушники','динамики','эхо','шум','шумоподавление','громкость','чувствительность','рация','клавиша','уведомления','упоминания','звуки','сигналы','оверлей','автозапуск','трей',
 'обновление','версия','диагностика','сеть','сервер','тема','оформление','цвет','игры','перенос','сброс','качество','устройство'];
let w,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=s=>w.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=120){for(let i=0;i<tries;i++){if(await fn())return true;await wait(100);}throw Error('Timeout: '+label);}
const type=v=>js(`(()=>{const el=document.querySelector('.settings-modal-v55 .settings-search');el.value=${JSON.stringify(v)};el.dispatchEvent(new Event('input',{bubbles:true}));})()`);
const VIEW=`(()=>{const m=document.querySelector('.settings-modal-v55');const vis=e=>e.getClientRects().length>0;
  const sections=[...m.querySelectorAll('.settings-section')].filter(s=>!s.hidden&&vis(s));
  return {sections:sections.length,titles:sections.map(s=>s.querySelector('.setting-heading b')?.textContent.trim()||'?'),rows:sections.reduce((n,s)=>n+[...s.querySelectorAll('.toggle-row,.noise-level,.check-all,.settings-transfer,.device-actions,.noise-fine')].filter(r=>vis(r)).length,0),
    jumps:[...m.querySelectorAll('.settings-search-jump button')].filter(vis).map(b=>b.textContent.trim()),empty:Boolean(m.querySelector('.settings-search-empty')&&vis(m.querySelector('.settings-search-empty'))),
    overflow:m.scrollWidth>m.clientWidth+1};})()`;
async function pass(where){
 const bad=[],lines=[];
 for(const q of QUERIES){await type(q);await wait(60);const v=await js(VIEW);
  lines.push(`${q}: ${v.sections?v.titles.join(' | '):''}${v.jumps.length?' → '+v.jumps.join(', '):''}${!v.sections&&!v.jumps.length?'НИЧЕГО':''}`);
  if(!v.sections&&!v.jumps.length)bad.push(`${where}: «${q}» ничего не находит`);
  if(v.empty&&(v.sections||v.jumps.length))bad.push(`${where}: «${q}» — и результаты, и «ничего не нашлось»`);
  if(v.overflow)bad.push(`${where}: «${q}» — горизонтальная прокрутка окна настроек`);}
 await type('ъъъжжж');await wait(60);const none=await js(VIEW);if(none.sections||!none.empty)bad.push(`${where}: бессмысленный запрос должен показать подсказку (${JSON.stringify(none)})`);
 // One letter is not a query; clearing restores the tab.
 await type('');await wait(60);const back=await js(VIEW);if(back.sections<1||back.empty||back.jumps.length)bad.push(`${where}: после очистки поля обычный вид не вернулся (${JSON.stringify(back)})`);
 await type('эхо');await wait(60);await js('document.querySelector(".settings-modal-v55 [data-settings-tab=diagnostics]").click()');await wait(80);
 const tab=await js(`(()=>{const m=document.querySelector('.settings-modal-v55');return {value:m.querySelector('.settings-search').value,miss:m.querySelectorAll('.search-miss').length,active:m.querySelector('[data-settings-tab].active').dataset.settingsTab};})()`);
 if(tab.value!==''||tab.miss||tab.active!=='diagnostics')bad.push(`${where}: нажатие вкладки не сбросило поиск (${JSON.stringify(tab)})`);
 return {bad,lines};}
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{w=BrowserWindow.getAllWindows()[0];return w&&!w.webContents.isLoading();},'Desktop');
 w.setContentSize(1280,800);w.setOpacity(0);w.setSkipTaskbar(true);w.showInactive();
 await until(()=>js('Boolean(document.querySelector("#lobbySettings"))'),'Lobby');
 await js(`for(const k of ['voxora-glass-intro','voxora-field-hint','voxora-first-run-v2'])localStorage.setItem(k,'1');localStorage.setItem('voxora-seen-release','99.0');0`);
 await js('document.querySelector("#lobbySettings").click()');await until(()=>js('Boolean(document.querySelector(".settings-modal-v55 .settings-search"))'),'Settings in the lobby');
 const lobby=await pass('лобби');
 // «Сбросить раздел»: offered on the tabs that have something to reset, hidden while searching; resets only its own keys.
 const resetSeen={};for(const tab of ['audio','voice','interface','diagnostics','about']){await js(`document.querySelector('.settings-modal-v55 [data-settings-tab=${tab}]').click()`);await wait(80);
  resetSeen[tab]=await js('(()=>{const r=document.querySelector(".settings-modal-v55 .settings-reset");if(!r||r.hidden||!r.getClientRects().length)return false;const b=r.querySelector("button").getBoundingClientRect(),m=document.querySelector(".settings-modal-v55 .modal,.settings-modal-v55").getBoundingClientRect();return b.width>60&&b.left>=m.left&&b.right<=m.right;})()');}
 if(JSON.stringify(resetSeen)!==JSON.stringify({audio:true,voice:true,interface:true,diagnostics:false,about:false}))lobby.bad.push('«Сбросить раздел» показан не там: '+JSON.stringify(resetSeen));
 await js('document.querySelector(".settings-modal-v55 [data-settings-tab=interface]").click()');await wait(80);
 w.webContents.invalidate();await wait(200);await js('document.querySelector(".settings-modal-v55 .settings-reset").scrollIntoView({block:"end"})');await wait(200);fs.writeFileSync(path.join(out,'Settings-reset-section.png'),(await w.webContents.capturePage(undefined,{stayHidden:true})).toPNG());
 await type('микрофон');await wait(60);if(await js('!document.querySelector(".settings-modal-v55 .settings-reset").hidden'))lobby.bad.push('«Сбросить раздел» виден во время поиска');await type('');
 const reset=await js(`(()=>{localStorage.setItem('voxora-notify-prefs','{"corner":"top-left"}');localStorage.setItem('voxora-ui-sound-volume','0.2');localStorage.setItem('voxora-noise','off');localStorage.setItem('voxora-fav-rooms','["a"]');
   const n=window.__voxoraSettingsTransfer.resetSettingsSection('interface',{ask:false});
   const r={n,prefs:localStorage.getItem('voxora-notify-prefs'),vol:localStorage.getItem('voxora-ui-sound-volume'),noise:localStorage.getItem('voxora-noise'),fav:localStorage.getItem('voxora-fav-rooms'),design:localStorage.getItem('voxora-design-v1')!==null||true,unknown:window.__voxoraSettingsTransfer.resetSettingsSection('nope',{ask:false})};
   localStorage.removeItem('voxora-noise');localStorage.removeItem('voxora-fav-rooms');return r;})()`);
 if(reset.n<2||reset.prefs!==null||reset.vol!==null||reset.noise!=='off'||reset.fav!=='["a"]'||reset.unknown!==-1)lobby.bad.push('сброс раздела «Сигналы» затронул не только свои настройки: '+JSON.stringify(reset));
 await type('уведомления');await wait(150);w.webContents.invalidate();await wait(200);fs.writeFileSync(path.join(out,'Settings-search-notify.png'),(await w.webContents.capturePage(undefined,{stayHidden:true})).toPNG());
 await type('тема');await wait(150);w.webContents.invalidate();await wait(200);fs.writeFileSync(path.join(out,'Settings-search-theme.png'),(await w.webContents.capturePage(undefined,{stayHidden:true})).toPNG());
 // A jump button really opens its place.
 const jump=await js('(()=>{const b=document.querySelector(".settings-modal-v55 .settings-search-jump button");if(!b)return "";const t=b.textContent.trim();b.click();return t;})()');
 if(jump){const opened=await until(()=>js('Boolean(document.querySelector(".profile-studio,.appearance-studio,[data-studio]"))&&!document.querySelector(".settings-modal-v55")'),'appearance opens from the search',40).catch(()=>false);if(!opened)lobby.bad.push('кнопка «'+jump+'» из поиска не открыла оформление');
  await js('document.querySelector(".studio-close,[data-studio-close]")?.click()');await wait(400);await js('document.querySelectorAll(".modal-bg").forEach(m=>m.remove())');}
 else lobby.bad.push('по запросу «тема» нет кнопки перехода к оформлению');
 // Inside a room.
 await js('document.querySelector("#lobbyJoinByAddress").click()');await until(()=>js('Boolean(document.querySelector("#room"))'),'Form');
 await js(`for(const [id,v] of [['name','Пегма'],['room','settings-search']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js('Boolean(document.querySelector("#leave"))'),'Room');await wait(600);
 await js('document.querySelector("#settings").click()');await until(()=>js('Boolean(document.querySelector(".settings-modal-v55 .settings-search"))'),'Settings in the room');
 const room=await pass('комната');
 for(const line of lobby.lines)console.log('SEARCH',line);
 const bad=[...lobby.bad,...room.bad];
 if(bad.length)console.log('FAIL: '+bad.join(' | '));else{console.log(`PASS: settings search — ${QUERIES.length} queries lead somewhere in the lobby and in a room, nonsense shows the hint, clearing and tabs restore the view, jump button opens the appearance window`);code=0;}
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

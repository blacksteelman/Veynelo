// Calls block: per-person connection bars on the field, per-person volume remembered in another room
// (by the device id, not the room), the noise level switch, and a system resume that keeps the call.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-quality-')));
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,b,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=(w,s)=>w.webContents.executeJavaScript(s,true).catch(e=>{console.log("SCRIPT THREW: "+String(s).slice(0,260));throw e;});
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function join(w,name,room){
 if(await js(w,'Boolean(document.querySelector("#leave"))')){await js(w,'document.querySelector("#leave").click()');await wait(400);await js(w,'document.querySelector("[data-confirm-leave],.leave-confirm .primary")?.click()');}
 await until(()=>js(w,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby '+name);
 await js(w,`localStorage.setItem('voxora-field-hint','1');localStorage.setItem('voxora-glass-intro','1');document.querySelector('#lobbyJoinByAddress').click();`);await until(()=>js(w,'Boolean(document.querySelector("#room"))'),'Form');
 await js(w,`for(const [id,v] of [['name',${JSON.stringify(name)}],['room',${JSON.stringify(room)}]]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js(w,'Boolean(document.querySelector("#leave"))'),'Room '+name);}
const other=`document.querySelector('.r15-shell')?.shadowRoot?.querySelector('[data-r15-person]:not(.is-self)')`;
const slider=`document.querySelector('.r15-shell')?.shadowRoot?.querySelector('.r15-pop-vol input')`;
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 const origin=new URL(a.webContents.getURL()).origin;
 b=new BrowserWindow({show:false,width:1100,height:760,webPreferences:{partition:'qa-quality-b',backgroundThrottling:false}});b.setOpacity(0);b.setSkipTaskbar(true);b.showInactive();await b.loadURL(origin+'/');
 await join(a,'Пегма','quality-one');await join(b,'Андуча','quality-one');
 // 1. Connection bars: the other person gets data-link once stats arrive.
 await until(()=>js(a,`Boolean(${other}?.dataset.link)`),'Link state on the portrait',300);
 const link=await js(a,`${other}.dataset.link`);console.log('LINK',link);assert.ok(['good','fair','poor','reconnecting'].includes(link));
 assert.ok(await js(a,`['good','fair','poor','reconnecting'].includes(${other}.dataset.link)`),'the portrait carries the link state');
 // 2. Volume: set 60% for Андуча via the person popover; it is saved under her device id.
 await js(a,`${other}.click()`);
 await until(()=>js(a,`Boolean(${slider})`),'Person card');
 await js(a,`(()=>{const r=${slider};r.value='60';r.dispatchEvent(new Event('input',{bubbles:true}));r.dispatchEvent(new Event('change',{bubbles:true}));})()`);await wait(300);
 const keys=await js(a,`Object.keys(localStorage).filter(k=>k.startsWith('voxora-volume:m:'))`);assert.equal(keys.length,1,'saved by device id');
 // Both move to another room: the volume follows the person.
 await join(a,'Пегма','quality-two');await join(b,'Андуча','quality-two');
 await until(()=>js(a,`Boolean(${other})`),'Other in room two',200);
 await js(a,`${other}.click()`);
 await until(()=>js(a,`Boolean(${slider})`),'Card again');
 assert.equal(await js(a,`${slider}.value`),'60','volume remembered in another room');
 await js(a,'document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');
 // 3. Noise level switch drives the stored settings.
 await js(a,'document.querySelector("#settings").click()');await until(()=>js(a,'Boolean(document.querySelector("[data-noise-level=strong]"))'),'Noise switch');
 await js(a,'document.querySelector("[data-noise-level=strong]").click()');await wait(1500);
 assert.equal(await js(a,'localStorage.getItem("voxora-noise-gate")'),'strong');assert.notEqual(await js(a,'localStorage.getItem("voxora-noise")'),'0');
 await js(a,'document.querySelector("[data-noise-level=off]").click()');await until(()=>js(a,'localStorage.getItem("voxora-noise")==="0"'),'Noise off saved',80);
 await js(a,'document.querySelector("[data-noise-level=balanced]").click()');await until(()=>js(a,'localStorage.getItem("voxora-noise")==="1"&&localStorage.getItem("voxora-noise-gate")==="balanced"'),'Balanced saved',80);
 await js(a,'document.querySelector("[data-settings-tab=voice]")?.click();document.querySelector(".noise-level")?.scrollIntoView({block:"center"})');await wait(500);a.webContents.invalidate();await wait(150);fs.writeFileSync(path.join(out,'Quality-noise.png'),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());
 // 3b. Settings search finds «эхо» in the voice tab; nonsense shows the empty hint.
 await js(a,`(()=>{const q=document.querySelector('.settings-search');q.value='эхо';q.dispatchEvent(new Event('input'));})()`);await wait(200);
 assert.ok(await js(a,`(()=>{const t=document.querySelector('#echoToggle');return Boolean(t&&t.closest('.settings-section')&&!t.closest('.settings-section').hidden&&t.getClientRects().length)})()`),'search shows the echo toggle');
 await js(a,`(()=>{const q=document.querySelector('.settings-search');q.value='абракадабра';q.dispatchEvent(new Event('input'));})()`);await wait(150);
 assert.ok(await js(a,'Boolean(document.querySelector(".settings-search-empty"))'),'empty search hint');
 await js(a,`(()=>{const q=document.querySelector('.settings-search');q.value='';q.dispatchEvent(new Event('input'));document.querySelector('[data-settings-tab=audio]').click();})()`);
 // 3c. «Проверить всё» fills the checklist with a verdict per line.
 await js(a,'document.querySelector("#checkAll").click()');
 await until(()=>js(a,'document.querySelectorAll("#checkAllResult li").length>=4&&!document.querySelector("#checkAllResult li[data-state=busy]")&&!document.querySelector("#checkAll").disabled'),'Check-all finished',200);
 const checks=await js(a,'[...document.querySelectorAll("#checkAllResult li:not(.check-all-copy)")].map(li=>li.dataset.state+":"+li.querySelector("b").textContent)');console.log('CHECKS',checks.join(' | '));
 assert.ok(checks.some(c=>c.endsWith('Связь с сервером')&&c.startsWith('good')),'server check good');
 await wait(300);a.webContents.invalidate();await wait(150);fs.writeFileSync(path.join(out,'Quality-check-all.png'),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());
 // 3d. Settings file: export skips the device key; import applies a value.
 const exported=await js(a,`(()=>{const d={};const orig=URL.createObjectURL;URL.createObjectURL=()=> 'blob:x';const r=window.__voxoraSettingsTransfer.exportSettings();URL.createObjectURL=orig;return Object.keys(r);})()`);
 assert.ok(exported.length>3&&!exported.includes('voxora-member-key'),'export has settings but no device key');
 const imported=await js(a,`window.__voxoraSettingsTransfer.importSettings(new File([JSON.stringify({voxoraSettings:1,data:{'voxora-test-import':'42','voxora-member-key':'ff'}})],'s.json'),{ask:false})`);
 assert.equal(imported,1,'only allowed keys imported');assert.equal(await js(a,'localStorage.getItem("voxora-test-import")'),'42');
 await js(a,'document.querySelector(".modal-bg #closeModal,.modal-bg [aria-label=Закрыть]")?.click()');
 // 4. System resume (sleep): still in the room, still connected.
 a.webContents.send('voxora:tray-action','system-resume');await wait(3000);
 assert.ok(await js(a,'Boolean(document.querySelector("#leave"))'),'still in the room after resume');
 await until(()=>js(a,`Boolean(${other}&&${other}.dataset.link!=='reconnecting')`),'Link back after resume',300);
 await wait(400);a.webContents.invalidate();await wait(150);fs.writeFileSync(path.join(out,'Quality-field.png'),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());
 console.log('PASS: connection bars per person, volume follows the person to another room, noise level switch, resume keeps the call');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

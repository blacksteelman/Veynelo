// Lobby catalogue: search (room title, person in a room, any letter case), the result line, an empty result with
// «Сбросить фильтры», favourite rooms (a star on the card: does not open the room, puts the room first, survives a
// restart, works from the keyboard) and the order of rooms (as on the server / by title / by people; remembered).
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-lobby-search-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let w,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=s=>w.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=120){for(let i=0;i<tries;i++){if(await fn())return true;await wait(100);}throw Error('Timeout: '+label);}
const fill=v=>js(`(()=>{const el=document.querySelector('[data-lobby-directory-search]');el.value=${JSON.stringify(v)};el.dispatchEvent(new Event('input',{bubbles:true}));})()`);
const titles=()=>js('[...document.querySelectorAll("[data-directory-room] .directory-room-info b")].map(b=>b.textContent.trim())');
const result=()=>js('document.querySelector("[data-lobby-directory-result]").textContent.trim()');
async function reload(){await new Promise(r=>{w.webContents.once('did-finish-load',r);w.webContents.reload();});await until(()=>js('Boolean(document.querySelector("[data-lobby-directory-refresh]"))'),'Catalogue');await until(()=>js('document.querySelectorAll("[data-directory-room]").length>=5'),'Rooms after reload');}
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{w=BrowserWindow.getAllWindows()[0];return w&&!w.webContents.isLoading();},'Desktop');
 w.setContentSize(1280,800);w.setOpacity(0);w.setSkipTaskbar(true);w.showInactive();w.webContents.setBackgroundThrottling(false);
 await until(()=>js('Boolean(document.querySelector("[data-lobby-directory-refresh]"))'),'Catalogue');
 await js(`for(const k of ['voxora-glass-intro','voxora-field-hint','voxora-first-run-v2'])localStorage.setItem(k,'1');localStorage.setItem('voxora-seen-release','99.0');0`);
 // Five rooms; one keeps a person inside.
 await js(`(async()=>{const post=(p,b)=>fetch(p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}).then(r=>r.json());
   for(const [id,title,stay] of [['ls-vecher','Вечер кино',false],['ls-alfa','Альфа',false],['ls-gamma','Гамма',true],['ls-beta','Бета',false],['ls-igry','Игры по средам',false]]){
     const r=await post('/api/join',{roomId:id,roomTitle:title,name:stay?'Сталкер':'Сеятель'});if(!r.peer)throw Error('seed '+id+': '+JSON.stringify(r));if(!stay)await post('/api/leave',{peerId:r.peer.id,token:r.token});}
   return 1;})()`);
 // 15.0: the page «Все комнаты» — the way a person opens it
 await js('document.activeElement?.blur?.();document.dispatchEvent(new KeyboardEvent("keydown",{key:"/",bubbles:true,cancelable:true}));0');
 await until(()=>js('(()=>{const p=document.querySelector(".vx15-rooms-page");return Boolean(p&&p.getBoundingClientRect().width>300)})()'),'The page «Все комнаты» is open');
 await js('document.querySelector("[data-lobby-directory-refresh]").click()');await until(()=>js('document.querySelectorAll("[data-directory-room]").length===5'),'Five rooms');
 const bad=[];
 // ---- search ----
 await fill('кино');await wait(150);assert.deepEqual(await titles(),['Вечер кино'],'search by a word of the title');
 assert.equal(await result(),'Показано 1 из 5');
 await fill('  АЛЬФА ');await wait(150);assert.deepEqual(await titles(),['Альфа'],'letter case and spaces do not matter');
 await fill('сталкер');await wait(150);assert.deepEqual(await titles(),['Гамма'],'search by a person in the room');
 await fill('ls-beta');await wait(150);assert.deepEqual(await titles(),['Бета'],'search by the room address');
 await fill('такой комнаты нет');await wait(150);
 assert.equal((await titles()).length,0);assert.ok(await js('Boolean(document.querySelector("[data-directory-reset]"))'),'an empty result offers «Сбросить фильтры»');
 assert.equal(await result(),'Показано 0 из 5');
 await js('document.querySelector("[data-directory-reset]").click()');await wait(150);
 assert.equal((await titles()).length,5,'reset shows every room again');assert.equal(await js('document.querySelector("[data-lobby-directory-search]").value'),'','reset clears the field');
 // ---- favourites ----
 const stars=await js('document.querySelectorAll("[data-directory-room] [data-directory-fav]").length');assert.equal(stars,5,'every room card has a star');
 const emptyBefore=await js('[...document.querySelectorAll(".directory-group")].at(-1).querySelectorAll("[data-directory-room] .directory-room-info b").length');assert.equal(emptyBefore,4);
 const groupTitles=()=>js('[...[...document.querySelectorAll(".directory-group")].at(-1).querySelectorAll("[data-directory-room] .directory-room-info b")].map(b=>b.textContent.trim())');
 const serverOrder=await groupTitles();
 const target='Игры по средам';
 await js(`[...document.querySelectorAll('[data-directory-room]')].find(c=>c.querySelector('.directory-room-info b').textContent.trim()===${JSON.stringify(target)}).querySelector('[data-directory-fav]').click()`);await wait(300);
 {const st=await js('({cat:Boolean(document.querySelector("[data-lobby-directory-refresh]")),room:Boolean(document.querySelector("#leave")),form:Boolean(document.querySelector("#room")?.getClientRects().length),sel:document.querySelector(".directory-room.is-selected .directory-room-info b")?.textContent||""})');assert.ok(st.cat&&!st.room&&!st.form&&!st.sel,'a click on the star does not open or select the room: '+JSON.stringify(st));}
 assert.equal((await groupTitles())[0],target,'the favourite room is first in its group: '+(await groupTitles()).join(', '));
 const star=await js(`(()=>{const s=document.querySelector('[data-directory-fav].is-on');const r=s.getBoundingClientRect(),c=s.closest('[data-directory-room]').getBoundingClientRect();return {pressed:s.getAttribute('aria-pressed'),label:s.getAttribute('aria-label'),text:s.textContent,inside:r.left>=c.left-1&&r.right<=c.right+1&&r.top>=c.top-1&&r.bottom<=c.bottom+1,size:Math.round(r.width)+'x'+Math.round(r.height),opacity:getComputedStyle(s).opacity};})()`);
 assert.equal(star.pressed,'true');assert.equal(star.label,'Убрать из избранного');assert.equal(star.text,'★');assert.ok(star.inside,'the star is inside its card');assert.equal(star.opacity,'1','a favourite star is always visible');
 w.webContents.invalidate();await wait(200);fs.writeFileSync(path.join(out,'Lobby-search-favourite.png'),(await w.webContents.capturePage(undefined,{stayHidden:true})).toPNG());
 await reload();
 assert.equal((await groupTitles())[0],target,'the favourite survives a restart');
 // Keyboard: Enter on a focused star.
 await js(`(()=>{const s=[...document.querySelectorAll('[data-directory-room]')].find(c=>c.querySelector('.directory-room-info b').textContent.trim()==='Бета').querySelector('[data-directory-fav]');s.focus();s.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));})()`);await wait(300);
 assert.ok(!(await js('Boolean(document.querySelector("#leave")||document.querySelector("#room")?.getClientRects().length||document.querySelector(".directory-room.is-selected"))')),'Enter on the star does not open or select the room');
 assert.deepEqual((await groupTitles()).slice(0,2).sort(),['Бета',target].sort(),'two favourites lead the group');
 // Un-favourite returns the room to its place.
 await js(`document.querySelectorAll('[data-directory-fav].is-on').forEach(s=>s.click())`);await wait(300);
 assert.deepEqual(await groupTitles(),serverOrder,'without favourites the order is the server one again');
 assert.equal(await js('localStorage.getItem("voxora-fav-rooms")'),'[]');
 // ---- order ----
 const sort=await js('(()=>{const s=document.querySelector("[data-lobby-directory-sort]");return s?[...s.options].map(o=>o.value).join(","):null;})()');
 assert.equal(sort,'default,name,people','order choices');
 const pick=v=>js(`(()=>{const s=document.querySelector('[data-lobby-directory-sort]');s.value=${JSON.stringify(v)};s.dispatchEvent(new Event('change',{bubbles:true}));})()`);
 await pick('name');await wait(200);
 assert.deepEqual(await groupTitles(),['Альфа','Бета','Вечер кино','Игры по средам'],'by title');
 await js(`[...document.querySelectorAll('[data-directory-room]')].find(c=>c.querySelector('.directory-room-info b').textContent.trim()==='Вечер кино').querySelector('[data-directory-fav]').click()`);await wait(300);
 assert.deepEqual(await groupTitles(),['Вечер кино','Альфа','Бета','Игры по средам'],'favourites stay first in any order');
 await reload();
 assert.equal(await js('document.querySelector("[data-lobby-directory-sort]").value'),'name','the order is remembered');
 assert.deepEqual(await groupTitles(),['Вечер кино','Альфа','Бета','Игры по средам']);
 // The toolbar still fits: nothing of it leaves the panel or overlaps.
 await js('document.activeElement?.blur?.();if(!document.querySelector(".vx15-rooms-page"))document.dispatchEvent(new KeyboardEvent("keydown",{key:"/",bubbles:true,cancelable:true}));0');
 await until(()=>js('(()=>{const p=document.querySelector(".vx15-rooms-page");return Boolean(p&&p.getBoundingClientRect().width>300)})()'),'The page «Все комнаты» is open again');await wait(300);
 const fit=await js(`(()=>{const bar=document.querySelector('[data-lobby-directory-search]').closest('.product-directory-toolbar,.lobby-directory-toolbar,div');const kids=[document.querySelector('.product-directory-search'),...document.querySelectorAll('[data-lobby-directory-filter]'),document.querySelector('[data-lobby-directory-sort]'),document.querySelector('[data-lobby-directory-refresh]')].map(e=>e.getBoundingClientRect());
   const out=[];for(let i=0;i<kids.length;i++){if(kids[i].right>innerWidth||kids[i].width<20)out.push('off '+i);for(let j=i+1;j<kids.length;j++){const a=kids[i],b=kids[j];if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>2&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>2)out.push('overlap '+i+'/'+j);}}return out;})()`);
 assert.deepEqual(fit,[],'toolbar controls do not overlap');
 w.webContents.invalidate();await wait(200);fs.writeFileSync(path.join(out,'Lobby-search-sorted.png'),(await w.webContents.capturePage(undefined,{stayHidden:true})).toPNG());
 void bad;
 console.log('PASS: lobby search (title, person, address, case), empty result with reset, favourite rooms (star, first in the group, restart, keyboard, un-favourite), order of rooms (by title, remembered, favourites first), toolbar fits');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

// 12.0 chat, two real clients: a channel message with several pictures and a file (tray, progress chip, send), the
// viewer with paging, a file card, block formatting (code with «Копировать», quote, list), preview before sending,
// «печатает…», forward into the room chat, pins list, saved messages, link to a message, edit history, the search
// over everything (channel + room chat) and a link preview card (from a page served by this test).
import {app,BrowserWindow,clipboard} from 'electron';
import http from 'node:http';import {once} from 'node:events';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-chat-files-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';process.env.LINK_PREVIEW_ALLOW_LOCAL='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,b,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=(w,s)=>w.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return true;await wait(100);}throw Error('Timeout: '+label);}
async function shot(w,name){await wait(350);w.webContents.invalidate();await wait(150);fs.writeFileSync(path.join(out,name),(await w.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
async function join(w,name){await until(()=>js(w,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby '+name);
 await js(w,`for(const k of ['voxora-field-hint','voxora-first-run-v2','voxora-glass-intro'])localStorage.setItem(k,'1');localStorage.setItem('voxora-seen-release','99.0');document.querySelector('#lobbyJoinByAddress').click()`);await until(()=>js(w,'Boolean(document.querySelector("#room"))'),'Form '+name);
 await js(w,`for(const [id,v] of [['name',${JSON.stringify(name)}],['room','chat-files']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js(w,'Boolean(document.querySelector("#leave"))'),'Room '+name);}
const openChannel=w=>js(w,'[...document.querySelectorAll("[data-channel-open]")].find(x=>x.offsetParent)?.click()');
const type=(w,text)=>js(w,`(()=>{const t=document.querySelector('.channel-sheet textarea');t.value=${JSON.stringify(text)};t.dispatchEvent(new Event('input',{bubbles:true}));})()`);
const send=w=>js(w,'document.querySelector(".channel-sheet form").requestSubmit()');
const menu=async(w,mid,item)=>{await js(w,`document.querySelector('.channel-sheet [data-mid="${mid}"] [data-act=more]').click()`);await until(()=>js(w,'Boolean(document.querySelector(".chat-menu"))'),'message menu',30);await js(w,`document.querySelector('.chat-menu [data-menu=${item}]').click()`);};
async function run(){try{
 const site=http.createServer((rq,rs)=>{if(rq.url==='/pic.png'){rs.writeHead(200,{'Content-Type':'image/png'});return rs.end(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==','base64'));}
  rs.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});rs.end('<html><head><meta property="og:title" content="Расписание турнира"><meta property="og:description" content="Сетка игр на выходные"><meta property="og:image" content="/pic.png"><meta property="og:site_name" content="Клуб"></head></html>');});
 site.listen(0,'127.0.0.1');await once(site,'listening');const siteUrl=`http://127.0.0.1:${site.address().port}/turnir`;
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();a.webContents.setBackgroundThrottling(false);
 b=new BrowserWindow({show:false,width:1280,height:800,webPreferences:{partition:'qa-cf-b',backgroundThrottling:false}});b.setOpacity(0);b.setSkipTaskbar(true);b.showInactive();await b.loadURL(new URL(a.webContents.getURL()).origin+'/');
 await join(a,'Пегма');await join(b,'Андуча');await wait(800);
 // A hidden test window has no focus, and the system clipboard refuses unfocused pages: record what the app copies instead.
 await js(b,'window.__copied="";navigator.clipboard.writeText=async t=>{window.__copied=String(t);};0');
 await openChannel(a);await until(()=>js(a,'Boolean(document.querySelector(".channel-sheet textarea"))'),'A channel');
 await openChannel(b);await until(()=>js(b,'Boolean(document.querySelector(".channel-sheet textarea"))'),'B channel');
 // ---- 1. several files in one message ----
 await js(a,`(async()=>{const mk=async(hue,name)=>{const c=document.createElement('canvas');c.width=640;c.height=400;const g=c.getContext('2d');g.fillStyle='hsl('+hue+' 60% 45%)';g.fillRect(0,0,640,400);g.fillStyle='#fff';g.font='bold 60px sans-serif';g.fillText(name,60,220);return new File([await new Promise(r=>c.toBlob(r,'image/png'))],name+'.png',{type:'image/png'});};
   const dt=new DataTransfer();dt.items.add(await mk(20,'первая'));dt.items.add(await mk(200,'вторая'));dt.items.add(await mk(120,'третья'));dt.items.add(new File([new Uint8Array(70000)],'отчёт за год.zip',{type:'application/zip'}));
   const input=document.querySelector('.channel-sheet input[type=file]');input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));})()`);
 await until(()=>js(a,'document.querySelectorAll(".channel-attachments .attach-chip.is-ready").length===4'),'four files uploaded into the tray',200);
 await shot(a,'ChatFiles-tray.png');
 await js(a,'document.querySelector(".channel-attachments [data-attach-remove]").click()');
 assert.equal(await js(a,'document.querySelectorAll(".channel-attachments .attach-chip").length'),3,'a file can be removed from the tray before sending');
 await type(a,'Отчёт и картинки');await send(a);
 await until(()=>js(b,'(()=>{const m=[...document.querySelectorAll(".channel-sheet .channel-message")].at(-1);return Boolean(m&&m.querySelectorAll(".chat-gallery-item img").length===2&&m.querySelector(".chat-file"));})()'),'B sees two pictures and the file card',150);
 const card=await js(b,'(()=>{const f=[...document.querySelectorAll(".channel-sheet .chat-file")].at(-1);return {name:f.querySelector("b").textContent,size:f.querySelector("small").textContent,href:f.getAttribute("href"),download:f.getAttribute("download")};})()');
 assert.equal(card.name,'отчёт за год.zip');assert.match(card.size,/КБ/);assert.match(card.href,/^\/api\/files\/[0-9a-f-]{36}\/.*\?download=1$/);
 assert.equal(await js(a,'document.querySelector(".channel-attachments").hidden'),true,'tray is empty after sending');
 await until(()=>js(b,'[...document.querySelectorAll(".channel-sheet .chat-gallery-item img")].every(i=>i.complete&&i.naturalWidth===640)'),'pictures really load for B',100);
 // the viewer
 await js(b,'[...document.querySelectorAll(".channel-sheet .chat-gallery-item")].at(-2).click()');await until(()=>js(b,'Boolean(document.querySelector(".chat-lightbox img")?.naturalWidth)'),'viewer opens',60);
 const first=await js(b,'document.querySelector(".chat-lightbox figcaption").textContent');assert.match(first,/1 из 2/);
 await js(b,'document.dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowRight",bubbles:true}))');assert.match(await js(b,'document.querySelector(".chat-lightbox figcaption").textContent'),/2 из 2/,'arrow key pages');
 await shot(b,'ChatFiles-viewer.png');
 await js(b,'document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');assert.equal(await js(b,'Boolean(document.querySelector(".chat-lightbox"))'),false,'Esc closes the viewer');
 assert.equal(await js(b,'Boolean(document.querySelector(".channel-sheet"))'),true,'…and not the conversation behind it');
 // ---- 2. formatting, preview before sending, typing ----
 const rich='# План\n> цитата из вчера\n- первый пункт\n- второй пункт\n```js\nconst answer = 42; // ответ\nconsole.log("да");\n```\nи обычный **жирный** текст';
 await type(a,rich);
 await until(()=>js(b,'/Пегма печатает/.test(document.querySelector(".channel-typing")?.textContent||"")&&!document.querySelector(".channel-typing").hidden'),'B sees «печатает…»',60);
 assert.equal(await js(a,'document.querySelector(".channel-sheet [data-preview]").hidden'),false,'preview is offered for a formatted message');
 await js(a,'document.querySelector(".channel-sheet [data-preview]").click()');
 assert.ok(await js(a,'Boolean(document.querySelector(".channel-preview .chat-pre code")&&document.querySelector(".channel-preview .chat-quote")&&document.querySelectorAll(".channel-preview .chat-list li").length===2)'),'the preview shows code, quote and list');
 await shot(a,'ChatFiles-preview.png');
 await send(a);
 await until(()=>js(b,'Boolean([...document.querySelectorAll(".channel-sheet .channel-message")].at(-1)?.querySelector(".chat-pre"))'),'B gets the formatted message',100);
 const fm=await js(b,'(()=>{const m=[...document.querySelectorAll(".channel-sheet .channel-message")].at(-1);return {h:m.querySelector(".chat-heading")?.textContent,q:m.querySelector(".chat-quote")?.textContent,li:m.querySelectorAll(".chat-list li").length,lang:m.querySelector(".chat-pre-head span")?.textContent,code:m.querySelector(".chat-pre code").textContent,k:m.querySelectorAll(".tok-k").length,s:m.querySelectorAll(".tok-s").length,c:m.querySelectorAll(".tok-c").length,b:m.querySelector(".chat-rich b")?.textContent,mid:m.dataset.mid,typing:document.querySelector(".channel-typing").hidden};})()');
 assert.deepEqual([fm.h,fm.q,fm.li,fm.lang,fm.b],['План','цитата из вчера',2,'JavaScript','жирный']);assert.equal(fm.code,'const answer = 42; // ответ\nconsole.log("да");');assert.ok(fm.k>=1&&fm.s>=1&&fm.c>=1,'code is highlighted');assert.equal(fm.typing,true,'«печатает…» goes away when the message arrives');
 await js(b,'[...document.querySelectorAll(".channel-sheet [data-copy-code]")].at(-1).click()');await wait(300);assert.equal(await js(b,'window.__copied'),'const answer = 42; // ответ\nconsole.log("да");','«Копировать» copies exactly the code');
 await shot(b,'ChatFiles-formatting.png');
 // ---- 3. link preview ----
 await type(a,'Смотрите '+siteUrl);await send(a);
 await until(()=>js(b,'Boolean(document.querySelector(".channel-sheet .chat-preview-card b"))'),'link preview card',120);
 const pv=await js(b,'(()=>{const c=[...document.querySelectorAll(".channel-sheet .chat-preview-card")].at(-1);return {t:c.querySelector("b").textContent,d:c.querySelector("em").textContent,s:c.querySelector("small").textContent,img:c.querySelector("img")?.getAttribute("src")||""};})()');
 assert.deepEqual([pv.t,pv.d,pv.s],['Расписание турнира','Сетка игр на выходные','Клуб']);assert.match(pv.img,/^\/api\/preview\/image\//,'the preview picture comes through our server');
 // ---- 4. edit history ----
 const filesMid=await js(a,'[...document.querySelectorAll(".channel-sheet .channel-message.own")].find(m=>m.querySelector(".chat-file")).dataset.mid');
 await js(a,`document.querySelector('.channel-sheet [data-mid="${filesMid}"] [data-act=edit]').click()`);await type(a,'Отчёт и картинки (исправлено)');await send(a);
 await until(()=>js(b,`Boolean(document.querySelector('.channel-sheet [data-mid="${filesMid}"] .chat-edited'))`),'B sees «изменено»',80);
 await js(b,`document.querySelector('.channel-sheet [data-mid="${filesMid}"] .chat-edited').click()`);await until(()=>js(b,'document.querySelectorAll(".chat-history li").length===2'),'history dialog',60);
 assert.deepEqual(await js(b,'[...document.querySelectorAll(".chat-history li .chat-rich")].map(x=>x.textContent)'),['Отчёт и картинки','Отчёт и картинки (исправлено)']);
 await js(b,'document.querySelector(".conv-dialog [data-close]").click()');
 // ---- 5. pin, save, link ----
 await menu(b,filesMid,'pin');await until(()=>js(a,`document.querySelector('.channel-sheet [data-mid="${filesMid}"]').classList.contains('is-pinned')`),'pin reaches A',60);
 await js(a,'document.querySelector(".channel-sheet [data-pins]").click()');await until(()=>js(a,'document.querySelectorAll(".channel-results [data-hit]").length===1'),'pins list',60);
 assert.match(await js(a,'document.querySelector(".channel-results").textContent'),/Закреплённые · 1[\s\S]*исправлено/);
 await js(a,'document.querySelector(".channel-sheet [data-pins]").click()');
 await menu(b,filesMid,'save');await menu(b,filesMid,'link');await wait(300);
 const link=await js(b,'window.__copied');assert.match(link,new RegExp('#m/channel/general/'+filesMid+'$'),'link to the message: '+link);
 // ---- 6. forward into the room chat ----
 await menu(b,filesMid,'forward');await until(()=>js(b,'Boolean(document.querySelector(".forward-list [data-forward]"))'),'forward dialog',60);
 assert.ok(await js(b,'[...document.querySelectorAll(".forward-list [data-forward]")].some(x=>x.dataset.forward.startsWith("room:"))'),'the room chat is offered');
 assert.ok(await js(b,'![...document.querySelectorAll(".forward-list [data-forward]")].some(x=>x.dataset.forward==="channel:general")'),'the place the message is already in is not offered');
 await shot(b,'ChatFiles-forward.png');
 await js(b,'[...document.querySelectorAll(".forward-list [data-forward]")].find(x=>x.dataset.forward.startsWith("room:")).click()');
 await until(()=>js(b,'!document.querySelector(".conv-dialog")'),'forward dialog closes',60);
 await js(a,'document.querySelector(".channel-sheet [data-close]").click()');await js(a,'if(!document.querySelector("#chatComposer")?.getClientRects().length)document.querySelector("#chatToggle").click()');
 await until(()=>js(a,'Boolean(document.querySelector("#voxChatList .chat-forwarded"))'),'forwarded message in the room chat of A',100);
 const fw=await js(a,'(()=>{const m=document.querySelector("#voxChatList .chat-forwarded").closest(".vox-chat-message");return {from:m.querySelector(".chat-forwarded b").textContent,imgs:m.querySelectorAll(".chat-gallery-item").length,file:m.querySelector(".chat-file b")?.textContent,text:m.querySelector(".chat-rich")?.textContent};})()');
 assert.deepEqual(fw,{from:'Пегма',imgs:2,file:'отчёт за год.zip',text:'Отчёт и картинки (исправлено)'},'the forwarded message keeps author, text and files');
 await shot(a,'ChatFiles-room-forwarded.png');
 // ---- 7. search over everything + saved ----
 await js(b,'document.querySelector("[data-global-search]").click()');await until(()=>js(b,'Boolean(document.querySelector(".conv-dialog [data-gs-q]"))'),'search window',60);
 await js(b,`(()=>{const q=document.querySelector('[data-gs-q]');q.value='отчёт';q.dispatchEvent(new Event('input',{bubbles:true}));})()`);
 await until(()=>js(b,'document.querySelectorAll(".global-hit").length>=2'),'hits from the channel and from the room chat',80);
 const places=await js(b,'[...new Set([...document.querySelectorAll(".global-hit-where")].map(x=>x.textContent.trim()))]');
 assert.ok(places.includes('#общий')&&places.includes('Чат комнаты'),'both places are searched: '+places.join(', '));
 await shot(b,'ChatFiles-search.png');
 await js(b,'document.querySelector("[data-gs-files]").click()');await wait(600);assert.ok(await js(b,'document.querySelectorAll(".global-hit").length>=1&&[...document.querySelectorAll(".global-hit-text")].every(x=>/📎|🖼/.test(x.textContent))'),'filter «только с файлами»');
 await js(b,'document.querySelector("[data-gs-tab=saved]").click()');await until(()=>js(b,'document.querySelectorAll(".global-hit").length===1'),'saved tab lists the saved message',40);
 await js(b,'document.querySelector(".channel-sheet [data-close]")?.click()');
 await js(b,'document.querySelector(".global-hit").click()');
 await until(()=>js(b,`Boolean(document.querySelector('.channel-sheet [data-mid="${filesMid}"].is-found'))&&!document.querySelector('.conv-dialog')`),'a saved message opens its channel and shows the message',100);
 console.log('PASS: chat 12.0 — several files in one message (tray, remove, send), viewer with paging, file card, formatting with highlighted code and copy, preview before sending, «печатает…», link preview, edit history, pin + pins list, saved, link to a message, forward into the room chat with files, search over channel and room chat with a filter');code=0;
 site.close();
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

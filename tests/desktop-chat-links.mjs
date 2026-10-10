// Chat links: http(s) addresses become <a>, a YouTube link gets a cover card, «Смотреть вместе» on it starts the shared player.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-links-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=s=>a.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}throw Error('Timeout: '+label);}
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(1280,800);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 await until(()=>js('Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
 await js(`localStorage.setItem('voxora-glass-intro','1');localStorage.setItem('voxora-field-hint','1')`);
 await js(`document.querySelector('#lobbyJoinByAddress').click()`);await until(()=>js('Boolean(document.querySelector("#room"))'),'Form');
 await js(`for(const [id,v] of [['name','Пегма'],['room','links']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js('Boolean(document.querySelector("#leave"))'),'Room');
 const chatShown='(()=>{const c=document.querySelector("#chatComposer");return Boolean(c&&c.getClientRects().length)})()';if(!await js(chatShown))await js('document.querySelector("#chatToggle").click()');await until(()=>js(chatShown),'Chat');
 const send=async t=>{await js(`(()=>{const i=document.querySelector('#chatComposer');i.value=${JSON.stringify(t)};i.closest('form').requestSubmit();})()`);};
 await send('глянь https://example.com/a?b=1&c=2. и <script>x</script>');
 await until(()=>js('Boolean(document.querySelector(".vox-chat-message a.chat-link"))'),'Link rendered');
 const link=await js(`(()=>{const a=document.querySelector('.vox-chat-message a.chat-link');return {href:a.getAttribute('href'),text:a.textContent,target:a.target,scripts:document.querySelectorAll('.vox-chat-bubble script').length}})()`);
 console.log('LINK',JSON.stringify(link));
 assert.equal(link.href,'https://example.com/a?b=1&c=2','trailing dot stays outside, & decoded');assert.equal(link.target,'_blank');assert.equal(link.scripts,0);
 await send('смотрим? https://youtu.be/dQw4w9WgXcQ');
 await until(()=>js('Boolean(document.querySelector(".chat-yt-card [data-chat-watch]"))'),'YouTube card');
 assert.equal(await js('document.querySelectorAll(".vox-chat-message.is-cont").length'),1,'second message from the same person is grouped');
 await wait(600);fs.writeFileSync(path.join(out,'Chat-links.png'),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());
 await send('**важно** и *тихо*, `код_тут` и ||концовка фильма||');
 await until(()=>js('Boolean(document.querySelector(".chat-spoiler"))'),'Formatting');
 const f=await js(`(()=>{const p=[...document.querySelectorAll('.vox-chat-bubble p')].pop();const sp=p.querySelector('.chat-spoiler');const hidden=getComputedStyle(sp).color;sp.click();
   return {b:p.querySelector('b')?.textContent,i:p.querySelector('i')?.textContent,code:p.querySelector('code')?.textContent,hidden,open:sp.classList.contains('is-open'),contTime:Boolean(document.querySelector('.is-cont .vox-chat-cont-time'))};})()`);
 console.log('FORMAT',JSON.stringify(f));
 assert.equal(f.b,'важно');assert.equal(f.i,'тихо');assert.equal(f.code,'код_тут');assert.equal(f.hidden,'rgba(0, 0, 0, 0)');assert.ok(f.open);assert.ok(f.contTime);
 await wait(500);fs.writeFileSync(path.join(out,'Chat-format.png'),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());
 // Emoji picker from the composer stays open above it: the text field is not covered and shows the pick.
 await js('document.querySelector("[data-chat-emoji]").click()');
 await until(()=>js('Boolean(document.querySelector(".emoji-picker-grid [data-emoji]"))'),'Emoji picker');
 await wait(300);
 const em=await js(`(()=>{const box=document.querySelector('.emoji-picker').getBoundingClientRect(),ta=document.querySelector('#chatComposer').getBoundingClientRect();
   document.querySelector('.emoji-picker-grid [data-emoji]').click();
   return {covers:box.bottom>ta.top+1&&box.top<ta.bottom,value:document.querySelector('#chatComposer').value,foot:document.querySelector('.emoji-picker-foot').textContent,open:Boolean(document.querySelector('.emoji-picker'))};})()`);
 console.log('EMOJI',JSON.stringify(em));
 assert.equal(em.covers,false,'picker must not cover the chat text field');assert.ok(em.value.length>0,'emoji lands in the text');assert.match(em.foot,/Добавлено/);assert.ok(em.open,'picker stays open');
 await wait(400);fs.writeFileSync(path.join(out,'Chat-emoji-open.png'),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());
 await js('document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');
 await js('document.querySelector(".chat-yt-card [data-chat-watch]").click()');
 await until(()=>js('Boolean(document.querySelector(".watch-together iframe[src*=\'dQw4w9WgXcQ\']"))'),'Shared player started');
 console.log('PASS: chat links clickable, grouped follow-up, formatting + spoiler, YouTube card starts watch together');code=0;
}catch(e){console.error(e);}finally{app.emit('before-quit');app.exit(code);}}
run();

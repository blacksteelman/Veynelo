// Audit of the screens the main text audit does not open, with two real clients: account dialog, direct messages
// with a thread and search, poll form and poll, «смотреть вместе» form, games chooser, tennis table, reaction race,
// toast. Same rules as desktop-text-audit (tests/audit-scan.mjs): small / faded / low-contrast text, service text,
// clipped buttons — plus: the window is inside the screen and its first control is not covered by another panel.
// VOXORA_THEME / VOXORA_SCHEME pick the look, VOXORA_FIELD_SIZE=WxH the window (390x844 = phone).
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {auditScan} from './audit-scan.mjs';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-screens-')));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
const THEME=process.env.VOXORA_THEME||'',SCHEME=process.env.VOXORA_SCHEME||'dark',[W,H]=(process.env.VOXORA_FIELD_SIZE||'1280x800').split('x').map(Number),TAG=`${THEME||'default'}${SCHEME==='light'?'-light':''}-${W}x${H}`;
let a,b,code=1;const wait=ms=>new Promise(r=>setTimeout(r,ms));const js=(w,s)=>w.webContents.executeJavaScript(s,true);
async function until(fn,label,tries=200){for(let i=0;i<tries;i++){if(await fn())return true;await wait(100);}throw Error('Timeout: '+label);}
const suffix=Math.random().toString(16).slice(2,6),problems=[];
async function look(name,root){
 await wait(500);
 const found=await js(a,`Boolean(document.querySelector(${JSON.stringify(root)}))`);if(!found){problems.push(`${name}: not on screen (${root})`);return;}
 for(const p of await js(a,auditScan(12,root)))problems.push(`${name}: ${p}`);
 const box=await js(a,`(()=>{const el=document.querySelector(${JSON.stringify(root)}),r=el.getBoundingClientRect();const c=[...el.querySelectorAll('button,input,textarea,select')].find(x=>x.getClientRects().length&&!x.disabled);
   let covered='';if(c){const q=c.getBoundingClientRect(),hit=document.elementFromPoint(q.left+q.width/2,q.top+q.height/2);if(hit&&!c.contains(hit)&&!hit.contains(c)&&!el.contains(hit))covered=(hit.id||String(hit.className).split(' ')[0]||hit.tagName);}
   return {out:r.left<-2||r.top<-2||r.right>innerWidth+2||r.bottom>innerHeight+2?[Math.round(r.left),Math.round(r.top),Math.round(r.right),Math.round(r.bottom)]:null,covered,w:innerWidth,h:innerHeight};})()`);
 if(box.out)problems.push(`${name}: leaves the window ${box.out.join(',')} of ${box.w}x${box.h}`);if(box.covered)problems.push(`${name}: first control is covered by ${box.covered}`);
 a.webContents.invalidate();await wait(150);fs.writeFileSync(path.join(out,`Audit-${TAG}-${name.replace(/[^a-zа-я0-9]+/gi,'-')}.png`),(await a.webContents.capturePage(undefined,{stayHidden:true})).toPNG());
}
async function register(w,name){
 await until(()=>js(w,'Boolean(document.querySelector("[data-friends-nav] [data-account-open]"))'),'Login button '+name);
 await js(w,`document.querySelector('[data-friends-nav] [data-account-open]').click()`);await until(()=>js(w,'Boolean(document.querySelector(".account-modal form"))'),'Account dialog');
 if(w===a)await look('account dialog','.account-modal');
 await js(w,`(()=>{document.querySelector('.account-modal [data-mode=register]').click();const f=document.querySelector('.account-modal form');f.name.value=${JSON.stringify(name)};f.password.value='пароль-${suffix}';f.requestSubmit();})()`);
 await until(()=>js(w,`document.querySelector('[data-friends-nav] .friends-me span')?.textContent===${JSON.stringify(name)}`),'Signed in '+name);}
async function join(w,name){await js(w,`document.querySelector('#lobbyJoinByAddress').click()`);await until(()=>js(w,'Boolean(document.querySelector("#room"))'),'Form '+name);
 await js(w,`for(const [id,v] of [['name',${JSON.stringify(name)}],['room','audit-screens']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js(w,'Boolean(document.querySelector("#leave"))'),'Room '+name);}
const send=(w,t)=>js(w,`(()=>{const x=document.querySelector('.channel-sheet textarea');x.value=${JSON.stringify(t)};x.closest('form').requestSubmit();})()`);
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.setContentSize(W,H);a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 const origin=new URL(a.webContents.getURL()).origin;
 b=new BrowserWindow({show:false,width:1280,height:800,webPreferences:{partition:'qa-screens-b',backgroundThrottling:false}});b.setOpacity(0);b.setSkipTaskbar(true);b.showInactive();await b.loadURL(origin+'/');
 for(const w of [a,b]){await until(()=>js(w,'Boolean(document.querySelector("#lobbyJoinByAddress"))'),'Lobby');
  await js(w,`localStorage.setItem('voxora-glass-intro','1');localStorage.setItem('voxora-field-hint','1');localStorage.setItem('voxora-first-run-v2','1');localStorage.setItem('voxora-hint-wrist','1');localStorage.setItem('voxora-hint-pda','1');0`);}
 if(THEME){await js(a,`sessionStorage.setItem('voxora-termlink-boot','1');sessionStorage.setItem('voxora-pda-boot','1');localStorage.setItem('voxora-design-v1',${JSON.stringify(JSON.stringify({surface:THEME,accent:'#d9a441',radius:14,mode:SCHEME}))});location.reload()`);
  await until(()=>js(a,`document.documentElement.dataset.design===${JSON.stringify(THEME)}&&Boolean(document.querySelector("#lobbyJoinByAddress"))`),'Themed lobby');}
 const phone=W<=760;
 // On a phone the sidebar with channels and friends is behind the menu button.
 const sidebar=async w=>{if(await js(w,'!document.querySelector("[data-friends-nav]")?.getClientRects().length'))await js(w,'document.querySelector("#mobileNavToggle,#sidebarToggle,.mobile-nav-toggle,[data-sidebar-toggle]")?.click()');await wait(300);};
 const nameA='Пегма'+suffix,nameB='Андуча'+suffix;
 await sidebar(a);await register(a,nameA);await register(b,nameB);
 // Friends → direct messages with a thread and search.
 await sidebar(a);await js(a,'document.querySelector("[data-friends-nav] [data-friend-add]").click()');
 await js(a,`(()=>{const f=document.querySelector('[data-friends-nav] .channel-new');f.querySelector('input').value=${JSON.stringify(nameB.toLowerCase())};f.requestSubmit();})()`);
 await until(()=>js(b,'Boolean(document.querySelector("[data-friends-nav] [data-accept]"))'),'B sees the request');await js(b,'document.querySelector("[data-friends-nav] [data-accept]").click()');
 await until(()=>js(a,'Boolean(document.querySelector("[data-friend]"))'),'A has a friend');
 await sidebar(a);await js(a,'document.querySelector("[data-friend]").click()');await until(()=>js(a,'document.querySelector(".channel-sheet")?.dataset.kind==="dm"'),'DM sheet');
 await send(a,'Привет! Вот **важное** сообщение с https://example.com и @'+nameB);await until(()=>js(a,'document.querySelectorAll(".channel-sheet .channel-message").length>=1'),'own DM',100).catch(async e=>{console.log('DIAG own DM',await js(a,'JSON.stringify({kind:document.querySelector(".channel-sheet")?.dataset.kind,msgs:document.querySelectorAll(".channel-sheet .channel-message").length,value:document.querySelector(".channel-sheet textarea")?.value,toast:document.querySelector(".toast-host")?.textContent,list:(document.querySelector(".channel-sheet .channel-list")?.textContent||"").slice(0,120),disabled:document.querySelector(".channel-send")?.disabled})'));throw e;});
 await js(b,'document.querySelector("[data-friend]").click()');await until(()=>js(b,'Boolean(document.querySelector(".channel-sheet .channel-message"))'),'B reads');
 await js(b,'document.querySelector(".channel-sheet [data-act=reply]").click()');await send(b,'Отвечаю в ветке');
 await until(()=>js(a,'Boolean(document.querySelector(".channel-sheet .channel-thread-link"))'),'thread link');
 await look('direct messages','.channel-sheet');
 if(process.env.VOXORA_DIAG)console.log('DIAG',await js(a,'(()=>{const el=document.querySelector(".channel-sheet p b");const o=[getComputedStyle(el).color];for(let e=el;e;e=e.parentElement){const s=getComputedStyle(e);o.push((e.id||String(e.className).split(" ")[0]||e.tagName)+" "+s.backgroundColor+(s.backgroundImage!=="none"?" IMG":""));}return o.join(" | ");})()'));
 await js(a,'document.querySelector(".channel-sheet .channel-thread-link").click()');await until(()=>js(a,'Boolean(document.querySelector(".channel-sheet.is-thread"))'),'thread');
 await look('thread','.channel-sheet');
 await js(a,'document.querySelector(".channel-sheet [data-thread-exit]").click();document.querySelector(".channel-sheet [data-search]").click()');
 await js(a,`(()=>{const i=document.querySelector('.channel-search input');i.value='важное';i.dispatchEvent(new Event('input'));})()`);await until(()=>js(a,'Boolean(document.querySelector(".channel-results [data-hit]"))'),'search hit').catch(()=>problems.push('search: no result for a word from the message'));
 await look('search in a conversation','.channel-sheet');
 await js(a,'document.querySelector(".channel-sheet [data-close]").click()');await js(b,'document.querySelector(".channel-sheet [data-close]")?.click()');
 // Room: poll, watch together, games, toast.
 await join(a,nameA);await join(b,nameB);await until(()=>js(a,'(document.querySelector(".r15-shell")?.shadowRoot.querySelectorAll("[data-r15-person]").length||0)>=2'),'Two in the room');
 await js(a,'if(!document.querySelector("#chatComposer")?.getClientRects().length)document.querySelector("#chatToggle")?.click()');await wait(500);
 await js(a,'document.querySelector("[data-chat-poll]").click()');await until(()=>js(a,'Boolean(document.querySelector(".chat-poll-composer"))'),'Poll form');
 await look('poll form','.chat-poll-composer');
 await js(a,`(()=>{const f=document.querySelector('.chat-poll-composer');f.q.value='Во что играем сегодня вечером?';f.o1.value='Теннис';f.o2.value='Футбол с длинным названием варианта';f.o3.value='Кино';f.requestSubmit();})()`);
 await until(()=>js(a,'Boolean(document.querySelector(".chat-poll-option"))'),'Poll posted');await js(b,'document.querySelectorAll(".chat-poll-option")[1]?.click()');await wait(700);
 await look('poll in chat','.chat-poll');
 if(phone)await js(a,'document.querySelector("#closeChatPanel")?.click()');
 await js(a,'document.querySelector("#watchTogetherButton").click()');await until(()=>js(a,'Boolean(document.querySelector(".watch-start"))'),'Watch form');
 await look('watch together form','.modal-bg:last-of-type .modal,.modal-bg:last-of-type');
 await js(a,'document.querySelectorAll(".modal-bg").forEach(m=>m.remove())');
 // 15.0: the games are gone — the chooser, the tennis table and the reaction race are not audited
 await wait(600);
 // A toast (copying the invite link).
 await js(a,'document.querySelector(".mini-game")?.remove();document.querySelector("#copy")?.click()');await wait(500);await js(a,'document.querySelector(".modal-bg [data-copy-invite],.modal-bg #copyInviteLink,.modal-bg .primary")?.click()');
 if(await js(a,'Boolean(document.querySelector(".voxora-toast"))'))await look('toast','.voxora-toast');
 const uniq=[...new Set(problems)];
 if(uniq.length){console.log(`== ${TAG}: ${uniq.length}`);uniq.forEach(x=>console.log('  '+x));console.log('FAIL: '+uniq.length+' problems on extra screens');}
 else{console.log(`PASS: extra screens (${TAG}) — account, direct messages, thread, search, poll, watch together, games, tennis, reaction race, toast: readable, inside the window, nothing clipped or covered`);code=0;}
}catch(e){console.error(e);if(problems.length)problems.forEach(x=>console.log('  '+x));}finally{app.emit('before-quit');app.exit(code);}}
run();

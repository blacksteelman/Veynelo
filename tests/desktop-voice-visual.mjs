// Two real WebRTC clients (isolated sessions) in one Electron process. The
// second client's synthetic microphone has a speech-like envelope, so the first
// client's avatar must follow the audio it actually RECEIVES (local meter),
// decay after it stops, and stay readable with several simultaneous speakers.
import {app,BrowserWindow} from 'electron';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-voice-visual-')));
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
// Test windows are never on screen; keep frame callbacks running as for a visible window.
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';
const out=process.env.VOXORA_QA_OUT||fs.mkdtempSync(path.join(os.tmpdir(),'voxora-qa-'));
let a,b,code=1;const errors=[],wait=ms=>new Promise(r=>setTimeout(r,ms));
const js=(w,s)=>w.webContents.executeJavaScript(/\bawait\b/.test(s)?`(async()=>{${s}})()`:s,true);
async function until(fn,label,tries=150){for(let i=0;i<tries;i++){if(await fn())return;await wait(100);}const cards=a?await js(a,'[...document.querySelectorAll("[data-peer-card]")].map(c=>c.dataset.quality+": "+c.innerText.replace(/\\s+/g," ").slice(0,90)).join(" | ")').catch(()=>''):'';throw Error('Timeout: '+label+' :: '+cards);}
async function capture(w,name){w.webContents.invalidate();await js(w,'new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');await wait(120);fs.writeFileSync(path.join(out,name),(await w.webContents.capturePage(undefined,{stayHidden:true})).toPNG());}
// Synthetic mic: 180 Hz + harmonics, gated by a controllable envelope (window.qaVoice(on)).
const fakeMic=`navigator.mediaDevices.getUserMedia=async()=>{const ctx=new AudioContext();await ctx.resume();const dest=ctx.createMediaStreamDestination(),trem=ctx.createGain(),env=ctx.createGain();trem.gain.value=.6;env.gain.value=0;for(const [f,g] of [[180,.5],[360,.25],[540,.12]]){const o=ctx.createOscillator(),k=ctx.createGain();o.frequency.value=f;k.gain.value=g;o.connect(k);k.connect(trem);o.start();}
 const lfo=ctx.createOscillator(),depth=ctx.createGain();lfo.frequency.value=3.2;depth.gain.value=.4;lfo.connect(depth);depth.connect(trem.gain);lfo.start();trem.connect(env);env.connect(dest);
 window.qaVoice=on=>env.gain.setTargetAtTime(on?.14:0,ctx.currentTime,.03);const t=dest.stream.getAudioTracks()[0];t.applyConstraints=async()=>{};return dest.stream;};`;
async function join(w,name){await until(()=>js(w,'Boolean(document.querySelector("#join")||document.querySelector("#lobbyJoinByAddress"))'),'Lobby '+name);
 await js(w,`${fakeMic}document.querySelector('#lobbyJoinByAddress')?.click();`);await until(()=>js(w,'Boolean(document.querySelector("#room"))'),'Form '+name);
 await js(w,`for(const [id,v] of [['name',${JSON.stringify(name)}],['room','voice-qa']]){const el=document.querySelector('#'+id);el.value=v;el.dispatchEvent(new Event('input'));}document.querySelector('#join').click();`);
 await until(()=>js(w,'Boolean(document.querySelector("#leave"))'),'Room '+name);}
async function run(){try{
 await import('../desktop/main.mjs');await until(()=>{a=BrowserWindow.getAllWindows()[0];return a&&!a.webContents.isLoading();},'Desktop');
 a.webContents.on('console-message',e=>{if(e.level==='error')errors.push('A '+e.message);});a.webContents.setBackgroundThrottling(false);a.setContentSize(1280,800);
 const origin=new URL(a.webContents.getURL()).origin;
 b=new BrowserWindow({show:false,width:900,height:700,webPreferences:{partition:'qa-voice-b',backgroundThrottling:false}});b.webContents.on('console-message',e=>{if(e.level==='error')errors.push('B '+e.message);});
 await b.loadURL(origin+'/');
 // Hidden test windows do not produce frames; request repaints like a visible window would.
 a.setOpacity(0);a.setSkipTaskbar(true);a.showInactive();
 await join(a,'Пегма');await join(b,'Андуча');
 // Extra participants with relayed state only (no media) to check multi-speaker readability.
 await js(a,`window.qaPost=async(r,d)=>(await fetch(r,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)})).json();window.qaC=await qaPost('/api/join',{roomId:'voice-qa',name:'Чаня',profile:{frame:'soft',accent:'amber',motion:'reactive'}});window.qaD=await qaPost('/api/join',{roomId:'voice-qa',name:'Лиса',profile:{frame:'none',accent:'cyan',motion:'quiet'}});`);
 await until(()=>js(a,`[...document.querySelectorAll('[data-peer-card]')].length>=4`),'Four cards');
 const bId=await js(a,`[...document.querySelectorAll('[data-peer-card]')].find(c=>c.textContent.includes('Андуча'))?.dataset.peerCard`);assert(bId,'B card');
 await until(()=>js(a,`(()=>{const c=[...document.querySelectorAll('[data-peer-card]')].find(c=>c.dataset.peerCard===${JSON.stringify(bId)});return c&&c.dataset.quality&&c.dataset.quality!=='checking';})()`),'WebRTC connected',300);
 // Silence: no speaking ring for B.
 await wait(800);assert.equal(await js(a,`document.querySelector('[data-avatar-peer="${bId}"]').classList.contains('is-speaking')`),false,'Silent peer not speaking');
 await capture(a,'Voice-visual-silent.png');
 // B speaks: A must show it from received audio, with a real level.
 await js(b,'qaVoice(true)');const t0=Date.now();
 await until(()=>js(a,`document.querySelector('[data-avatar-peer="${bId}"]').classList.contains('is-speaking')`),'Remote speaking from received audio');const attackMs=Date.now()-t0;
 await wait(300);console.log('A diag:',(await js(a,'voxoraDiagnostics()')).split('\n').filter(l=>/^Peer/.test(l)).join('\n'));
 const levelNow=()=>js(a,`Math.max(...[...document.querySelectorAll('[data-avatar-peer="${bId}"]')].map(el=>Number(el.style.getPropertyValue('--voice-level'))||0))`);
 try{await until(async()=>await levelNow()>.05,'Measured level',40);}catch(e){console.error((await js(a,'voxoraDiagnostics()')).split('\n').filter(l=>/^Peer Анд/.test(l)).join('\n'),await js(a,`[...document.querySelectorAll('[data-avatar-peer="${bId}"]')].map(el=>el.className+' '+el.style.cssText).join(' || ')`));throw e;}
 const level=await levelNow();
 // The measured (pre-render) level of what A receives, sampled over ~1 s.
 const levels=[];for(let i=0;i<12;i++){const line=(await js(a,'voxoraDiagnostics()')).split('\n').find(l=>/^Peer Андуча/.test(l))||'';levels.push(Number(line.match(/heard=voice\/([\d.]+)/)?.[1]||0));await wait(80);}
 assert(new Set(levels.map(v=>v.toFixed(2))).size>2,'Level follows the envelope, not a constant: '+levels.join(','));
 // C and D speak via relayed state at the same time.
 await js(a,`await qaPost('/api/state',{peerId:qaC.peer.id,token:qaC.token,muted:false,speaking:true,voiceLevel:.55});await qaPost('/api/state',{peerId:qaD.peer.id,token:qaD.token,muted:false,speaking:true,voiceLevel:.3});`);
 await until(()=>js(a,'document.querySelectorAll(".people-grid .avatar-v2.is-speaking").length>=3'),'Three speakers');
 await js(a,`const c=document.createElement('canvas');c.width=c.height=32;const x=c.getContext('2d');x.fillStyle='#7488f5';x.fillRect(0,0,32,32);x.fillStyle='white';x.font='bold 20px sans-serif';x.fillText('G',7,24);await qaPost('/api/activity',{peerId:qaC.peer.id,token:qaC.token,activity:{enabled:true,name:'Тестовая игра',source:'automatic',startedAt:Date.now()-720000,icon:c.toDataURL()}});`);
 await until(()=>js(a,`Boolean(document.querySelector('.field-person[data-field-peer="'+qaC.peer.id+'"] .field-game .game-icon'))`),'Game shown in field');
 assert(await js(a,`document.querySelector('.field-person[data-field-peer="'+qaC.peer.id+'"] .field-game-text').textContent.includes('12 мин')`),'Game session duration in field');
 await capture(a,'Voice-visual-speaking.png');
 const box=await js(a,`(()=>{const el=document.querySelector('[data-avatar-peer="${bId}"]'),r=el.getBoundingClientRect(),v=getComputedStyle(el.querySelector('.avatar-voice'));return {w:r.width,h:r.height,opacity:v.opacity,shadow:v.boxShadow};})()`);
 assert(Math.abs(box.w-box.h)<1,'Avatar stays circular');assert(box.shadow!=='none');
 // Stop: release must decay to zero, not freeze.
 await js(b,'qaVoice(false)');await until(()=>js(a,`!document.querySelector('[data-avatar-peer="${bId}"]').classList.contains('is-speaking')`),'Speaking ends',60);
 try{await until(async()=>await levelNow()<.01,'Level released',40);}catch(e){console.error('LEVELS',await js(a,`[...document.querySelectorAll('[data-avatar-peer="${bId}"]')].map(el=>el.closest('.people-grid,.live-field,aside,section')?.className+': '+el.style.cssText+' _='+el._voiceLevel+' cls='+el.className).join(' || ')`),(await js(a,'voxoraDiagnostics()')).split('\n').find(l=>/^Peer Анд/.test(l)));throw e;}
 // Mute: badge visible and ring off.
 await js(a,`await qaPost('/api/state',{peerId:qaC.peer.id,token:qaC.token,muted:true,speaking:false,voiceLevel:0});`);
 await until(()=>js(a,`(()=>{const c=[...document.querySelectorAll('[data-peer-card]')].find(c=>c.textContent.includes('Чаня'));return c&&getComputedStyle(c.querySelector('.mic-state')).opacity==='1';})()`),'Mute badge');
 await capture(a,'Voice-visual-muted.png');
 // Live field: distance is the same volume as the slider; keyboard, real mouse drag, popover.
 assert.equal(await js(a,'document.documentElement.dataset.roomView'),'field','Field is the default view');
 const volumeOf=()=>js(a,`Number(document.querySelector('[data-volume="${bId}"]').value)`);
 const fieldAvatar=`.field-person[data-field-peer="${bId}"] .field-avatar`;
 await js(a,`const b=document.querySelector('${fieldAvatar}');b.focus();for(let i=0;i<3;i++)b.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true}));`);
 assert.equal(await volumeOf(),70,'Arrow keys move farther = quieter');
 const center=async sel=>js(a,`(()=>{const r=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return [Math.round(r.x+r.width/2),Math.round(r.y+r.height/2)];})()`);
 const [sx,sy]=await center(fieldAvatar),[mx,my]=await center('.field-person.is-self .avatar-stage');
 a.webContents.sendInputEvent({type:'mouseDown',x:sx,y:sy,button:'left',clickCount:1});
 for(let i=1;i<=8;i++){a.webContents.sendInputEvent({type:'mouseMove',x:Math.round(sx+(mx-sx)*i/10),y:Math.round(sy+(my-sy)*i/10),button:'left'});await wait(30);}
 a.webContents.sendInputEvent({type:'mouseUp',x:Math.round(sx+(mx-sx)*.8),y:Math.round(sy+(my-sy)*.8),button:'left',clickCount:1});await wait(150);
 const dragged=await volumeOf();assert(dragged>100,'Dragging closer boosts above 100%: '+dragged);
 const [px,py]=await center(fieldAvatar);a.webContents.sendInputEvent({type:'mouseDown',x:px,y:py,button:'left',clickCount:1});a.webContents.sendInputEvent({type:'mouseUp',x:px,y:py,button:'left',clickCount:1});
 await until(()=>js(a,'!document.querySelector(".field-pop").hidden'),'Popover opens on click');
 await js(a,`const r=document.querySelector('[data-pop-range]');r.value='100';r.dispatchEvent(new Event('input',{bubbles:true}));`);assert.equal(await volumeOf(),100,'Popover slider drives the same volume');
 // Full room: six people must never overlap in the field.
 await js(a,`window.qaE=await qaPost('/api/join',{roomId:'voice-qa',name:'Марина'});window.qaF=await qaPost('/api/join',{roomId:'voice-qa',name:'Денис'});`);
 await until(()=>js(a,'(document.querySelector(".r15-shell")?.shadowRoot.querySelectorAll("[data-r15-person]").length||0)===6'),'Six in field');await wait(400);
 const overlap=await js(a,`(()=>{const r=[...document.querySelectorAll('.field-person .avatar-stage')].map(e=>e.getBoundingClientRect());let min=1e9;for(let i=0;i<r.length;i++)for(let j=i+1;j<r.length;j++){const d=Math.hypot(r[i].x+r[i].width/2-r[j].x-r[j].width/2,r[i].y+r[i].height/2-r[j].y-r[j].height/2);min=Math.min(min,d-(r[i].width+r[j].width)/2);}return min;})()`);
 assert(overlap>4,'Avatars do not overlap in a full field: '+overlap);
 await js(b,'qaVoice(true)');await wait(900);await capture(a,'Field-dark.png');
 await js(a,`document.querySelector('.field-pop').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`);assert(await js(a,'document.querySelector(".field-pop").hidden'),'Escape closes popover');
 await js(a,'document.querySelector(".theme-switch")?.click()');await wait(400);await capture(a,'Field-light.png');
 a.setMinimumSize(320,320);a.setContentSize(390,844);await wait(500);assert.equal(await js(a,'innerWidth'),390,'Phone width applied');assert(await js(a,'document.documentElement.scrollWidth<=innerWidth+1'),'No overflow on phone width');await capture(a,'Field-mobile.png');
 a.setContentSize(1280,800);await js(b,'qaVoice(false)');
 assert.deepEqual(errors.filter(e=>!/favicon|DevTools/.test(e)),[]);
 console.log(`PASS: remote avatar follows received audio (attack ${attackMs} ms, level ${level.toFixed(3)}, varying ${levels.map(v=>v.toFixed(2)).join('/')}); release to zero; 3 simultaneous speakers; mute badge; circular geometry; field default, keyboard 70%, drag ${dragged}%, popover/Escape, light, phone width`);code=0;
}catch(e){console.error(e);console.error(errors.join('\n'));}finally{app.emit('before-quit');app.exit(code);}}
run();

// Screen share on a bad link. Two peer connections talk through a UDP relay inside this test that limits the
// presenter→viewer direction to a given bitrate and drops a share of packets (a home uplink, mobile internet).
// For each link: what the viewer gets while limited (frames keep coming, bitrate fits the link) and how fast the
// picture returns to 1080p when the link is good again. VOXORA_NET_LIMITS=1 turns the expectations into failures.
import {app,BrowserWindow} from 'electron';import dgram from 'node:dgram';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'voxora-screen-net-')));
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion,WebRtcHideLocalIpsWithMdns');app.commandLine.appendSwitch('disable-renderer-backgrounding');
process.env.VOXORA_DESKTOP_SMOKE='1';process.env.VOXORA_DESKTOP_TEST_DRIVER='1';let code=1;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const LINKS=(process.env.VOXORA_NET_LINKS||'6000:0,3000:0.02,1000:0.03').split(',').map(x=>x.split(':').map(Number));
const PRESET=JSON.parse(process.env.VOXORA_NET_PRESET||'{"quality":1080,"fps":60,"priority":"motion"}');
// link: applied to packets going from the presenter to the viewer; kbps 0 = unlimited.
const link={kbps:0,loss:0},aAddr={ip:'',port:0},bAddr={ip:'',port:0};
function relay(){
 // Sa is "the presenter" as the viewer sees it, Sb is "the viewer" as the presenter sees it.
 const Sa=dgram.createSocket('udp4'),Sb=dgram.createSocket('udp4');let queue=[],budget=0,last=Date.now();
 const pump=()=>{const now=Date.now();if(link.kbps)budget=Math.min(link.kbps*125*.2,budget+(now-last)*link.kbps/8);last=now;
  while(queue.length){const p=queue[0];if(link.kbps&&p.length>budget)break;queue.shift();if(link.kbps)budget-=p.length;if(bAddr.port)Sa.send(p,bAddr.port,bAddr.ip);}
  // A real bottleneck has a short buffer: what would wait longer than ~250 ms is dropped.
  const max=link.kbps?Math.max(20,Math.round(link.kbps*125*.25/1100)):1e9;if(queue.length>max)queue.splice(0,queue.length-max);};
 const timer=setInterval(pump,4);
 Sb.on('message',msg=>{if(link.loss&&Math.random()<link.loss)return;queue.push(msg);pump();});   // presenter → viewer (media)
 Sa.on('message',msg=>{if(aAddr.port)Sb.send(msg,aAddr.port,aAddr.ip);});                        // viewer → presenter (feedback)
 return new Promise(resolve=>Sa.bind(0,()=>Sb.bind(0,()=>resolve({a:Sa.address().port,b:Sb.address().port,close(){clearInterval(timer);Sa.close();Sb.close();}}))));
}
const pick=sdp=>{const m=/a=candidate:\S+ 1 udp \d+ (\d+\.\d+\.\d+\.\d+) (\d+) typ host/i.exec(sdp);return m?{ip:m[1],port:+m[2]}:null;};
// Keep one IPv4 UDP host candidate and point it at the relay.
const only=(sdp,ip,port)=>{let used=false;return sdp.split(/\r\n/).filter(l=>{if(!l.startsWith('a=candidate:'))return true;if(used||!/ udp /i.test(l)||!/typ host/.test(l)||!/ \d+\.\d+\.\d+\.\d+ \d+ typ/.test(l))return false;used=true;return true;})
  .map(l=>l.startsWith('a=candidate:')?l.replace(/\d+\.\d+\.\d+\.\d+ \d+ typ host/,`${ip} ${port} typ host`):l).join('\r\n');};
async function run(){let r;try{
 await import('../desktop/main.mjs');let w;for(let i=0;i<150;i++){w=BrowserWindow.getAllWindows()[0];if(w&&!w.webContents.isLoading())break;await wait(100);}
 w.webContents.setBackgroundThrottling(false);w.setOpacity(0);w.setSkipTaskbar(true);w.showInactive();
 const js=s=>w.webContents.executeJavaScript(s,true);r=await relay();
 const offer=await js(`(async()=>{
  const {createCollaborationFeatures}=await import('/collaboration.js');
  const a=new RTCPeerConnection({iceServers:[]}),b=new RTCPeerConnection({iceServers:[]});
  const transceiver=a.addTransceiver('video',{direction:'sendonly'}),sender=transceiver.sender;
  const video=document.createElement('video');video.muted=true;video.autoplay=true;b.ontrack=({track})=>{video.srcObject=new MediaStream([track]);video.play().catch(()=>{});};
  const canvas=document.createElement('canvas');canvas.width=1920;canvas.height=1080;const ctx=canvas.getContext('2d');let n=0;
  setInterval(()=>{n++;ctx.fillStyle='#1b2430';ctx.fillRect(0,0,1920,1080);for(let i=0;i<24;i++){ctx.fillStyle='hsl('+((i*15+n*3)%360)+' 70% 55%)';ctx.fillRect((i*83+n*7)%1920,(i*41+n*5)%1080,140,90);}
    ctx.fillStyle='#fff';ctx.font='28px monospace';for(let r=0;r<22;r++)ctx.fillText('VEYNELO screen share line '+r+' frame '+n+' The quick brown fox 0123456789',40,60+r*46);},1000/60);
  const stream=canvas.captureStream(60);
  const state={phase:'room',selfId:'qa',participants:new Map([['qa',{id:'qa',name:'QA'}]]),peers:new Map([['remote',{screenSender:sender,pc:a}]])};
  const features=createCollaborationFeatures({state,esc:String,icon:()=>'',api:async()=>({ok:true}),auth:()=>({}),showToast:()=>{},captureScreen:async()=>stream});
  features.prepareScreenTransceiver(transceiver);
  window.__done=pc=>new Promise(r=>{if(pc.iceGatheringState==='complete')r();else pc.addEventListener('icegatheringstatechange',()=>pc.iceGatheringState==='complete'&&r());});
  await a.setLocalDescription(await a.createOffer());await window.__done(a);
  window.__qa={a,b,sender,video,features};return a.localDescription.sdp;})()`);
 Object.assign(aAddr,pick(offer)||{});if(!aAddr.port)throw Error('no IPv4 host candidate for the presenter');
 const answer=await js(`(async()=>{const {b,features}=window.__qa;
  await b.setRemoteDescription({type:'offer',sdp:${JSON.stringify(only(offer,aAddr.ip,r.a))}});await b.setLocalDescription(await b.createAnswer());await window.__done(b);return b.localDescription.sdp;})()`);
 Object.assign(bAddr,pick(answer)||{});if(!bAddr.port)throw Error('no IPv4 host candidate for the viewer');
 await js(`(async()=>{const {a,features}=window.__qa;
  await a.setRemoteDescription({type:'answer',sdp:features.tuneScreenSdp(${JSON.stringify(only(answer,bAddr.ip,r.b))})});
  await features.startScreen(${JSON.stringify(PRESET)});
  window.__read=async()=>{const {a,b,sender}=window.__qa;const sr=[...(await sender.getStats()).values()],rr=[...(await b.getStats()).values()];
    const o=sr.find(x=>x.type==='outbound-rtp'&&x.kind==='video')||{},i=rr.find(x=>x.type==='inbound-rtp'&&x.kind==='video')||{},codec=sr.find(x=>x.id===o.codecId)||{};
    return {t:performance.now(),bytes:i.bytesReceived||0,frames:i.framesDecoded||0,w:i.frameWidth||0,h:i.frameHeight||0,freezes:i.freezeCount||0,frozen:i.totalFreezesDuration||0,lost:i.packetsLost||0,limit:o.qualityLimitationReason||'',codec:(codec.mimeType||'').replace('video/','')};};0})()`);
 const read=()=>Promise.race([js('window.__read()'),wait(15000).then(()=>{throw Error('page does not answer (renderer hung) at '+link.kbps+' kbit/s');})]);
 // Measure a phase: average over [from,to] seconds after the link changed.
 const phase=async(name,kbps,loss,seconds)=>{link.kbps=kbps;link.loss=loss;await wait(seconds*500);const x=await read();await wait(seconds*500);const y=await read(),dt=(y.t-x.t)/1000;
  const out={name,w:y.w,h:y.h,fps:+((y.frames-x.frames)/dt).toFixed(1),mbps:+((y.bytes-x.bytes)*8/dt/1e6).toFixed(2),frozen:+(y.frozen-x.frozen).toFixed(1),limit:y.limit,codec:y.codec};
  console.log('NET',name.padEnd(26),`${out.w}x${out.h}`.padEnd(10),`${out.fps} fps`.padEnd(9),`${out.mbps} Mbit/s`.padEnd(13),`frozen ${out.frozen}s`,`limit=${out.limit}`,out.codec);return out;};
 const bad=[];
 const good=await phase('good link',0,0,8);
 if(good.h<1000)bad.push(`good link: ${good.w}x${good.h}`);
 for(const [kbps,loss] of LINKS){
  const lim=await phase(`${kbps/1000} Mbit/s, loss ${Math.round(loss*100)}%`,kbps,loss,16);
  if(lim.fps<12)bad.push(`${lim.name}: only ${lim.fps} fps (slideshow)`);
  if(lim.frozen>3)bad.push(`${lim.name}: picture frozen ${lim.frozen} s of 8`);
  if(lim.mbps>kbps/1000*1.2)bad.push(`${lim.name}: ${lim.mbps} Mbit/s does not fit the link`);
  const RECOVER=Number(process.env.VOXORA_NET_RECOVER||40);const back=await phase('  …link is good again ('+RECOVER+' s)',0,0,RECOVER);
  if(back.h<1000)bad.push(`after ${lim.name}: picture stays ${back.w}x${back.h} ${RECOVER} s after the link recovered`);
  if(back.fps<PRESET.fps*.6)bad.push(`after ${lim.name}: ${back.fps} fps after recovery`);
 }
 if(bad.length&&process.env.VOXORA_NET_LIMITS)console.log('FAIL: '+bad.join(' | '));else{console.log('PASS: screen share on limited links measured'+(bad.length?' (problems: '+bad.join(' | ')+')':' — degrades without freezing and recovers to 1080p'));code=0;}
}catch(e){console.error(e);}finally{r?.close();app.emit('before-quit');app.exit(code);}}
run();

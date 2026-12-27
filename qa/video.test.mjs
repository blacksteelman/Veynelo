import {test} from 'node:test';
import assert from 'node:assert/strict';
import {selectedPair,readVideo,samplePeer} from '../public/next/rtc-stats.js';
import {createBudget,updateBudget,videoCeilings,commitSender,chooseVideoCodec,serializeVideo} from '../public/next/video-budget.js';

const profile = {height:1080,width:1920,priority:'motion',bitrate:16_000_000,fps:60};
const sample = {seconds:1.5,frames:45,packets:230,lossPct:0,rttMs:13,limit:'none'};
test('sustained loss, recovery hysteresis and independent viewer settings',()=>{
  const a=createBudget(),b=createBudget();
  const bad={...sample,lossPct:4};
  const tick=s=>updateBudget(a,s,videoCeilings(profile,a));
  assert.equal(tick(bad),false);
  assert.equal(a.level,0);
  tick(bad);
  assert.ok(tick(bad));
  assert.equal(a.level,1);
  assert.equal(b.level,0);
  for(let i=0;i<9;i++)tick(bad);
  const ceiling=videoCeilings(profile,a);
  assert.ok(ceiling.fps<60 && ceiling.bitrate<16_000_000 && ceiling.scale>1);
  const level=a.level;
  for(let i=0;i<10;i++)tick(sample);
  assert.equal(a.level,level);
  tick(sample);
  assert.equal(a.level,level-1);
  assert.equal(videoCeilings(profile,b,true).scale,2);
  assert.equal(videoCeilings(profile,b).scale,1);
  assert.equal(videoCeilings(profile,b,false,{height:2160,width:3840}).scale,2);
});
test('static slide does not change codec, actual encode stall uses negotiated fallback',()=>{
  const a=createBudget();
  const stalled={...sample,codec:'AV1',frames:0,inputFrames:0};
  for(let i=0;i<15;i++)updateBudget(a,stalled,profile);
  assert.equal(a.codecOverride,'');
  for(let i=0;i<4;i++)updateBudget(a,{...stalled,inputFrames:60},profile);
  assert.equal(a.codecOverride,'H264');
  assert.equal(chooseVideoCodec({codecs:[{mimeType:'video/VP8'}]},'AV1',[],a.codecOverride).mimeType,'video/VP8');
});
test('sender uses fresh parameter snapshots after optional codec failure',async()=>{
  let serial=0;
  const sent=[];
  const sender={getParameters:()=>({transactionId:++serial,encodings:[{}]}),
    setParameters:async p=>{sent.push(p);if(p.encodings[0].codec)throw new Error('unsupported');}};
  assert.equal(await commitSender(sender,videoCeilings(profile,createBudget()),{mimeType:'video/H264'}),'portable');
  assert.equal(sent.length,2);
  assert.equal(sent[1].transactionId,2);
  assert.equal(sent[1].encodings[0].maxBitrate,16_000_000);
});
test('sender mutation queue survives one rejected change and preserves order', async()=>{
  const link={};const list=[];
  const a=serializeVideo(link,async()=>{list.push(1);await Promise.resolve();list.push(2);throw Error('failed');});
  const b=serializeVideo(link,async()=>{list.push(3)});
  await Promise.allSettled([a,b]);
  assert.deepEqual(list,[1,2,3]);
});
test('RTC deltas have nulls when counters are missing, keys change or packet counters reset',()=>{
  const fixture = (t,n,ssrc=2) => new Map([
    ['voice',{kind:'audio',type:'inbound-rtp',bytesReceived:1e5}],
    ['fallback',{id:'backup',type:'candidate-pair',nominated:true,state:'succeeded'}],
    ['transport',{type:'transport',selectedCandidatePairId:'pair'}],
    ['pair',{type:'candidate-pair',id:'selected',currentRoundTripTime:.028}],
    ['codec',{type:'codec',mimeType:'video/H264'}],
    ['v',{kind:'video',type:'inbound-rtp',id:'v',ssrc,codecId:'codec',timestamp:t,bytesReceived:n*2000,
      framesDecoded:n*30,framesDropped:n,packetsReceived:n*99,packetsLost:n,totalDecodeTime:n*.03}]
  ]);
  const a=readVideo(fixture(1000,1),false);
  assert.equal(a.stats.fps,null);
  const b=readVideo(fixture(3000,3),false,a.cursor);
  assert.equal(b.stats.kbps,16);
  assert.equal(b.stats.rttMs,28);
  assert.equal(b.stats.jitterMs,null);
  assert.equal(b.stats.fps,30);
  assert.equal(b.stats.lossPct,1);
  assert.equal(b.stats.dropped,2);
  assert.equal(b.stats.codecMs,1);
  assert.equal(selectedPair(fixture(3000,3)).id,'selected');
  assert.equal(readVideo(fixture(4000,1),false,b.cursor).stats.fps,null);
  assert.equal(readVideo(fixture(4000,4,42),false,b.cursor).stats.lossPct,null);
  assert.equal(readVideo(new Map(),true),null);
});
test('simultaneous inspection of voice and screen uses just one peer call', async()=>{
  let n=0;
  const pc={async getStats(){n++;return new Map()}};
  const reports=await Promise.all([samplePeer(pc,10),samplePeer(pc,10)]);
  assert.equal(reports[0],reports[1]);assert.equal(n,1);
});
test('PCM stereo worklet keeps the tail and yields silence on underrun',async()=>{
  let Worklet;
  globalThis.AudioWorkletProcessor=class {constructor(){this.port={};}};
  globalThis.registerProcessor=(_name,type)=>{Worklet=type;};
  try {
    await import('../public/process-audio-worklet.js');
    const worklet=new Worklet();
    const packet=(n,v)=>{
      const pcm=new Int16Array(n*2);
      for(let i=0;i<n;i++){pcm[i*2]=v;pcm[i*2+1]=-v}
      worklet.port.onmessage({data:pcm.buffer});
    };
    const block=[new Float32Array(128),new Float32Array(128)];
    const step=()=>worklet.process([], [block]);
    step();
    assert.equal(block[0][127],0);
    packet(1200,8192);step();
    assert.equal(block[0][127],.25);
    assert.equal(block[1][127],-.25);
    packet(4800,16384);
    assert.equal(worklet.count,4608);
    step();assert.equal(block[0][127],.5);
    for(let i=0;i<40;i++)step();
    assert.equal(worklet.count,0);
    assert.equal(block[0][127],0);
  } finally {
    delete globalThis.registerProcessor;
    delete globalThis.AudioWorkletProcessor;
  }
});

import {createShareGate,hasProgramAudio} from '../public/next/screen-safety.js';
const source=(enabled=true)=>{
  const v={enabled:true,readyState:'live'},a={enabled,readyState:'live'};
  const stream={getTracks:()=>[v,a],getAudioTracks:()=>[a],getVideoTracks:()=>[v]};
  return {v,a,stream};
};
const local=()=>{};
test('programme audio and picture stop synchronously and fail closed on a lost pause or resume',async()=>{
  const gate=createShareGate(),{v,a,stream}=source();
  const announce=async()=>{assert.ok(!a.enabled&&!v.enabled);throw new Error('offline');};
  await assert.rejects(gate.transition(stream,true,{local,announce}));
  assert.ok(!gate.pending()&&!a.enabled&&!v.enabled);
  await assert.rejects(gate.transition(stream,false,{local,announce}));
  assert.ok(!a.enabled&&!v.enabled);
  await gate.transition(stream,false,{local,announce:async(paused,audio)=>assert.ok(!paused&&audio)});
  assert.ok(a.enabled&&v.enabled);
});
test('a stop during the request never restarts either track. Muted programme stays muted on resume',async()=>{
  for(const mute of [false,true]){
    const gate=createShareGate(),{v,a,stream}=source(!mute);
    await gate.transition(stream,true,{local,announce:async()=>{}});
    let release;
    const done=gate.transition(stream,false,{local,announce:()=>new Promise(ok=>{release=ok;})});
    assert.ok(gate.pending()&&!v.enabled&&!a.enabled);
    if(!mute)gate.stop();
    release();
    await done;
    assert.equal(v.enabled,mute);
    assert.ok(!a.enabled&&!gate.pending());
  }
});
test('no routing on local, hidden, ended or silent previews',()=>{
  const {a,stream}=source();
  const view={stream,self:false,watching:true,audio:true};
  assert.equal(hasProgramAudio(view),true);
  for(const patch of [{self:true},{audio:false},{stream:null},{watching:false}])assert.equal(hasProgramAudio({...view,...patch}),false);
  a.readyState='ended';
  assert.equal(hasProgramAudio(view),false);
});

test('isolated loss reports cannot reduce the budget of a stable link',()=>{
  const a=createBudget();
  const tick=stats=>updateBudget(a,{...sample,codec:'AV1',...stats},videoCeilings(profile,a));
  for(let i=0;i<10;i++){
    assert.equal(tick({lossPct:2.56}),false);
    assert.equal(tick({lossPct:2.04}),false);
  }
  assert.equal(a.level,0);
  assert.equal(tick({lossPct:7}),false);
  assert.equal(tick({lossPct:7}),true);
  assert.equal(a.reason,'loss');
  assert.equal(a.level,1);
  assert.ok(videoCeilings(profile,a).bitrate<profile.bitrate);
});

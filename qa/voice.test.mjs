import {test} from 'node:test';
import assert from 'node:assert/strict';
import {speechOf,readSpeech,budgetSpeech,programSpeech,nextPlayout,stalledSpeech} from '../public/next/voice-link.js';
import {createVoiceActivityDetector} from '../public/voice-activity.js';
import {createNoiseGate} from '../public/noise-gate.js';
import {createAutoLevel,effectiveVolume,tuneVoiceSdp} from '../public/voice-tune.js';
import {createMicrophoneSwitcher,createOutputRouter} from '../public/audio-devices.js';

const voice={mid:'0',receiver:{track:{kind:'audio'}}};
function stats(t) {
  const base={kind:'audio',timestamp:4000*t,mid:'0',codecId:'c1'};
  return new Map([
    ['s1',{...base,type:'outbound-rtp',mid:'2',ssrc:22,bytesSent:900000*t,id:'s1'}],
    ['v1',{...base,id:'v1',type:'outbound-rtp',ssrc:11,bytesSent:40000*t,remoteId:'v2'}],
    ['v2',{...base,id:'v2',type:'remote-inbound-rtp',fractionLost:.03,roundTripTime:.032,jitter:.002}],
    ['i1',{...base,id:'i1',type:'inbound-rtp',ssrc:33,bytesReceived:38000*t,packetsReceived:198*t,packetsLost:2*t,
      totalSamplesReceived:192000*t,concealedSamples:2880*t,silentConcealedSamples:960*t,
      jitterBufferDelay:3840*t,jitterBufferEmittedCount:192000*t}],
    ['c1',{mimeType:'audio/opus',sdpFmtpLine:'minptime=10;useinbandfec=1'}]
  ]);
}
test('speech metrics ignore screen audio and cached, missing or discontinuous reports',()=>{
  assert.equal(speechOf({getTransceivers:()=>[voice,{...voice,mid:'2'}]}),voice);
  const first=readSpeech(stats(1),voice);
  assert.equal(first.metrics.lossPct,null);
  assert.equal(readSpeech(stats(1),voice,first.cursor),null);
  assert.equal(readSpeech(stats(9),voice,first.cursor).metrics.txFlowing,null);
  assert.equal(readSpeech(stats(2),{mid:null},first.cursor),null);
  const changed=stats(2);
  changed.get('i1').ssrc=44;
  assert.equal(readSpeech(changed,voice,first.cursor).metrics.rxKbps,null);
  const {metrics:m}=readSpeech(stats(2),voice,first.cursor);
  assert.deepEqual([m.codec,m.inbandFec,m.remoteRttMs,m.jitterBufferMs],['opus',true,32,20]);
  assert.deepEqual([m.txKbps,m.rxKbps,m.lossPct,m.remoteLossPct,m.concealedPct],[80,76,1,3,1]);
});
test('playout reacts to received jitter and non-silent PLC, backs off over time',()=>{
  const link={appliedPlayoutMs:20,rxFlowing:true,jitterMs:6,lossPct:0,remoteLossPct:20};
  assert.equal(nextPlayout(link,'low',0),20);
  link.concealedPct=4;
  assert.equal(nextPlayout(link,'low',3000),70);
  link.appliedPlayoutMs=70;
  link.concealedPct=0;
  assert.equal(nextPlayout(link,'low',6000),70);
  assert.equal(nextPlayout(link,'low',10500),70);
  assert.equal(nextPlayout(link,'low',13000),20);
  assert.equal(nextPlayout(link,'stable',14000),80);
});
test('silence, DTX, mute and network loss never count as active voice stalls',()=>{
  const link={},sample={metrics:{txFlowing:false,rxFlowing:true},rxDelta:{time:3300},txDelta:{time:3300}};
  const on={connected:true,sending:true,receiving:true};
  for(let i=0;i<10;i++)assert.equal(stalledSpeech(link,sample,{...on,sending:false}),'');
  for(let i=0;i<10;i++)assert.equal(stalledSpeech(link,sample,{...on,connected:false}),'');
  assert.equal(stalledSpeech(link,sample,on),'');
  assert.equal(stalledSpeech(link,sample,on),'');
  assert.equal(stalledSpeech(link,sample,on),'outboundStalls');
});
test('isolated per-recipient budget with serialized, coalesced parameters',async()=>{
  const poor={remoteLossPct:12};
  assert.equal(budgetSpeech(poor,80000,true),32000);
  assert.equal(budgetSpeech(poor,64000,false),64000);
  assert.equal(budgetSpeech({},80000,true),80000);
  const writes=[];
  let busy=false;
  const sender={getParameters:()=>({encodings:[{}]}),async setParameters(p){
    assert.ok(!busy);
    busy=true;writes.push(p.encodings[0].maxBitrate);
    await Promise.resolve();
    busy=false;
  }};
  const values=await Promise.all([80000,40000,32000].map(n=>programSpeech(sender,n)));
  assert.ok(values.every(Boolean));assert.deepEqual(writes,[80000,32000]);
});
test('FEC, DTX, packet time and mono are limited to the voice m-section',()=>{
  const first='m=audio 9 RTP/SAVPF 112\r\na=rtpmap:112 opus/48000/2\r\na=fmtp:112 stereo=1;foo=abc\r\n';
  const second=first.replace('foo=abc','preserve=1');
  const sdp=tuneVoiceSdp(first+second,{dtx:true,ptime:20,fec:true,maxBitrate:64000});
  assert.ok(sdp.endsWith(second));
  for(const prop of ['stereo=0','foo=abc','usedtx=1','useinbandfec=1','maxaveragebitrate=64000','a=ptime:20'])
    assert.ok(sdp.slice(0,-second.length).includes(prop));
});
test('VAD rejects clicks, respects mute and holds between syllables',()=>{
  const v=createVoiceActivityDetector();
  const sample=(rms,now,muted=false)=>v.sample({rms,now,muted});
  assert.equal(sample(.18,0).speaking,false);
  assert.equal(sample(0,40).speaking,false);
  for(const t of [80,120,160])sample(.08,t);
  assert.ok(sample(0,300).speaking);
  assert.equal(sample(.1,320,true).level,0);
  assert.equal(sample(.1,360).speaking,false);
  assert.ok(sample(.1,445).speaking);
  assert.equal(sample(0,730).speaking,false);
});
test('worklet expander operates on 128 sample blocks, no chopping at pauses; peer zero stays silent',()=>{
  const gate=createNoiseGate(),input=new Float32Array(128),out=input.slice();
  const feed=(amp,n)=>{input.fill(amp);while(n--)gate.process(input,out);return out.at(-1)/amp};
  gate.setMode({mode:'balanced',clicks:true});
  assert.ok(feed(.001,350)<.04);
  assert.ok(feed(.05,5)<.04);
  assert.ok(feed(.05,60)>.98);
  assert.ok(feed(.001,30)>.97);
  assert.ok(feed(.001,420)<.04);
  gate.setMode('off');
  assert.ok(feed(.001,24)>.99);
  const rider=createAutoLevel();
  for(let now=0;now<=15000;now+=80)rider.sample('p',{rms:.02,speaking:true,now});
  assert.ok(rider.gain('p')>1.5);assert.equal(effectiveVolume(0,rider.gain('p')),0);
});
test('device switch rolls back every changed sender on failure and retires unused capture',async()=>{
  const old={readyState:'live'}, replacement={readyState:'live',stop(){this.readyState='ended'}};
  const stream={getAudioTracks:()=>[replacement],getTracks:()=>[replacement]};
  const a={track:old,async replaceTrack(t){this.track=t;}},b={track:old,async replaceTrack(){throw Error('unplugged')}};
  const s=createMicrophoneSwitcher({acquire:async()=>stream,current:()=>({session:'r',track:old,active:true}),
    getSenders:()=>[a,b],commit:()=>assert.fail('should not commit')});
  await assert.rejects(s.switch('input-2'),/unplugged/);
  assert.equal(a.track,old);assert.equal(replacement.readyState,'ended');
});
test('failed output switch restores previous target, does not save missing device',async()=>{
  const a={sinkId:'current',async setSinkId(id){this.sinkId=id;}};
  const b={sinkId:'current',async setSinkId(){throw Error('denied');}};
  const route=createOutputRouter({getTargets:()=>[a,b],getSelected:()=>a.sinkId,createProbe:()=>({...a}),
    commit:()=>assert.fail('should not save')});
  await assert.rejects(route.select('next'),/denied/);assert.equal(a.sinkId,'current');
});

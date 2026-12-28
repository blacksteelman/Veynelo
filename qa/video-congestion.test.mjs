import test from 'node:test';
import assert from 'node:assert/strict';
import {createBudget,updateBudget,videoCeilings} from '../public/next/video-budget.js';

const profile={width:1280,height:720,fps:30,bitrate:5000000,priority:'detail'};
const clear={seconds:1.5,packets:266,limit:'none',lossPct:0,rttMs:2,frames:43,inputFrames:45,availableKbps:2300};
const burst={...clear,packets:98,lossPct:31.6,rttMs:310,frames:19,availableKbps:638};
const tick=(b,stats)=>updateBudget(b,stats,videoCeilings(profile,b));
test('An emergency step requires corroborating evidence and a moving source',()=>{
  for(const partial of [
    {lossPct:null},{lossPct:11},{packets:24},{limit:'cpu'},{availableKbps:0},{availableKbps:3300},
    {availableKbps:null},{rttMs:null},{rttMs:211},{frames:0},{frames:1,inputFrames:2},
    {seconds:.45},{seconds:-1},{seconds:8},{seconds:null}
  ]){
    const b=createBudget();
    tick(b,{...burst,...partial});
    assert.equal(b.emergency,0);
    assert.equal(b.level,0);
  }
  const b=createBudget();
  for(let i=0;i<10;i++)tick(b,{...burst,frames:0,inputFrames:0});
  assert.equal(b.level,0);
});

test('A sudden collapse only changes that viewer’s ceiling. Text and motion get different raster budgets',()=>{
  const a=createBudget(),other=createBudget();
  assert.ok(tick(a,burst));
  assert.equal(a.level,3);
  assert.equal(a.reason,'loss');
  assert.equal(a.emergency,675000);
  assert.deepEqual(videoCeilings(profile,a),{
    scale:1.333,fps:30,bitrate:675000,degradationPreference:'maintain-resolution'
  });
  assert.equal(videoCeilings({...profile,priority:'motion'},a).scale,1.5);
  assert.equal(videoCeilings(profile,other).scale,1);
  assert.equal(videoCeilings(profile,other).bitrate,profile.bitrate);
  assert.ok(videoCeilings(profile,a,true).scale>=2);
  assert.equal(videoCeilings(profile,a,false,{height:1440,width:2560}).scale,2.667);
  for(let i=0;i<9;i++)assert.equal(tick(a,{...burst,lossPct:5}),false);
  assert.equal(a.level,3);
});

test('Recovery requires continuous clear samples. CPU, missing RTCP, pauses or loss break the run',()=>{
  const b=createBudget();
  tick(b,burst);
  const normal={...clear,rttMs:164};
  for(const conflict of [{lossPct:2},{limit:'cpu'},{frames:null},{seconds:15},{frames:0}]){
    for(let n=0;n<4;n++)assert.equal(tick(b,normal),false);
    assert.equal(tick(b,{...clear,...conflict}),false);
    assert.equal(b.clear,0);
  }
  for(let n=0;n<4;n++)assert.equal(tick(b,normal),false);
  assert.ok(tick(b,clear));
  assert.equal(b.level,1);
  assert.equal(b.emergency,0);
  assert.equal(videoCeilings(profile,b).scale,1);
  assert.ok(videoCeilings(profile,b).bitrate<profile.bitrate);
  for(let n=0;n<10;n++)assert.equal(tick(b,clear),false);
  assert.ok(tick(b,clear));
  assert.equal(b.level,0);
  assert.equal(b.reason,'');
});

test('A deepening queue can still step down, with no rapid oscillation',()=>{
  const b=createBudget();
  tick(b,burst);
  const caps=[videoCeilings(profile,b)];
  for(let k=0;k<2;k++){
    for(let n=0;n<3;n++)assert.equal(tick(b,burst),false);
    assert.ok(tick(b,burst));
    caps.push(videoCeilings(profile,b));
    assert.ok(caps.at(-1).bitrate<caps.at(-2).bitrate);
    assert.ok(caps.at(-1).scale>=caps.at(-2).scale);
  }
  assert.equal(b.level,5);
  for(let n=0;n<30;n++)assert.equal(tick(b,burst),false);
  const small=videoCeilings(profile,b,true,{width:256,height:144});
  assert.equal(small.scale,1);
});

test('A transitory bandwidth trough cannot pin a moving slide to 360p',()=>{
  const b=createBudget();
  tick(b,{...burst,availableKbps:432});
  assert.equal(b.emergency,675000);
  assert.equal(videoCeilings(profile,b).scale,1.333);
  for(let i=0;i<5;i++)tick(b,{...burst,availableKbps:188,lossPct:3});
  for(let i=0;i<2;i++)assert.equal(tick(b,clear),false);
  assert.ok(tick(b,clear));
  assert.equal(b.level,1);
  assert.equal(b.emergency,0);
  assert.equal(videoCeilings(profile,b).scale,1);
});

import {commitProgram,programActive} from '../public/next/video-budget.js';

test('Only live enabled program sound on this viewer shares the emergency picture budget',()=>{
  const b={level:3,emergency:1200000};
  const audio={kind:'audio',enabled:true,muted:false,readyState:'live'};
  const scale=(track,p=profile)=>videoCeilings(p,b,false,{},programActive({track})).scale;
  assert.equal(scale(audio),1.333);
  assert.equal(scale(audio,{...profile,priority:'motion'}),1.5);
  assert.equal(scale(audio,{...profile,source:'camera'}),1);
  for(const override of [{enabled:false},{muted:true},{kind:'video'},{readyState:'ended'}])
    assert.equal(scale({...audio,...override}),1);
  assert.equal(scale(null),1);
  assert.deepEqual(videoCeilings(profile,createBudget(),false,{},true),videoCeilings(profile,createBudget()));
});
test('Program sound cap recovers without reattaching or altering the microphone',async()=>{
  const audio={kind:'audio',enabled:true,muted:false,readyState:'live'};
  const calls=[],attachment=[];
  let params={encodings:[{priority:'high'}]};
  const sender={
    track:null,getParameters:()=>structuredClone(params),
    async replaceTrack(t){this.track=t;attachment.push(t);},
    async setParameters(value){calls.push(value.encodings[0].maxBitrate);params=value;}
  };
  for(const n of [0,0,675000,850000,0,0])await commitProgram(sender,audio,{emergency:n});
  assert.deepEqual(calls,[128000,64000,128000]);
  assert.equal(params.encodings[0].priority,'high');
  await commitProgram(sender,null,{emergency:675000});
  assert.deepEqual(attachment,[audio,null]);
  assert.equal(calls.length,3);
  // A browser may decline setParameters. Track errors, on the other hand,
  // must reach the caller so the presenter can be notified.
  sender.setParameters=async()=>{throw Error('unavailable');};
  await commitProgram(sender,audio,{emergency:675000});
  sender.replaceTrack=async()=>{throw Error('replacement');};
  await assert.rejects(commitProgram(sender,null,{}),/replacement/);
});

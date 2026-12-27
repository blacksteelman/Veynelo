import test from 'node:test';
import assert from 'node:assert/strict';
import {screenInterest,createScreenInterest,selectedVideoModes,previewCeiling} from '../public/next/screen-interest.js';

const offer={v:1,action:'offer',session:1};
const set=(mode='watch',seq=1,session=1)=>({v:1,action:'set',session,seq,mode});
function timerModel(){
  const jobs=new Map();
  let count=0,now=0;
  return {
    schedule(fn,delay){jobs.set(++count,{fn,at:now+delay});return count;},
    cancel:key=>jobs.delete(key),
    count:()=>jobs.size,
    async tick(ms){
      const end=now+ms;
      while(true){
        const [id,entry]=Array.from(jobs).sort((a,b)=>a[1].at-b[1].at)[0]||[];
        if(!entry||entry.at>end)break;
        now=entry.at;
        jobs.delete(id);
        await entry.fn();
      }
      now=end;
    }
  };
}
function one(overrides={}){
  const peers=new Set(['v','p','legacy']);
  const out=[],applied=[],timer=timerModel();
  const ctrl=createScreenInterest({...timer,known:id=>peers.has(id),
    send:(id,{screenView:v})=>out.push({id,v}),
    apply:async id=>applied.push([id,ctrl.delivery(id)]),changed(){},...overrides});
  return {ctrl,timer,out,peers,applied};
}

test('Unsupported and unverified interest payloads cannot select other receivers',async()=>{
  const {ctrl,timer,out,applied}=one();
  ctrl.capability('v');
  ctrl.start();
  assert.deepEqual(out,[{id:'v',v:offer}]);
  for(const v of [undefined,[],0,'viewer',{}, {...offer,v:2}, {...offer,session:0}, {...set(),seq:-1},
    {...set(),action:'skip'},set('none'),set('watch',Infinity),set('off','1'),set('toString')]){
    assert.equal(screenInterest(v),null);
    ctrl.receive('v',v);
  }
  ctrl.receive('legacy',set('off'));
  ctrl.receive('outside',set('off'));
  ctrl.receive('v',{...set('off'),targetId:'legacy',fromPeerId:'p'});
  assert.equal(ctrl.status('v'),'unknown');
  await timer.tick(100);
  assert.deepEqual(applied,[['v','off']]);
  assert.equal(ctrl.status('v'),'off');
  assert.equal(ctrl.delivery('legacy'),'unknown');
  assert.equal(ctrl.delivery('p'),'unknown');
  assert.deepEqual(out.at(-1),{id:'v',v:{...set('off'),action:'ack'}});
  assert.equal(out.length,2);
});

test('Delayed, duplicated or stale rapid changes are coalesced per peer and per publication',async()=>{
  const {ctrl,timer,applied,peers}=one();
  ctrl.capability('v');ctrl.capability('p');ctrl.start();
  ctrl.receive('v',set());
  ctrl.receive('v',set('preview',2));
  ctrl.receive('p',set('watch',1));
  ctrl.receive('v',set('off',3));
  ctrl.receive('v',set('watch',3));
  ctrl.receive('v',set('preview',2));
  await timer.tick(90);
  ctrl.receive('v',set('off',3));
  ctrl.receive('v',set('off',4));
  await timer.tick(90);
  assert.deepEqual(applied,[['p','watch'],['v','off']]);
  peers.delete('v');ctrl.prune();
  assert.equal(ctrl.delivery('v'),'unknown');
  ctrl.stop();ctrl.start();
  ctrl.receive('p',set('off',8));
  assert.equal(ctrl.delivery('p'),'pending');
  assert.equal(ctrl.status('p'),'unknown');
  ctrl.receive('p',set('preview',9,2));
  await timer.tick(80);
  assert.equal(ctrl.delivery('p'),'preview');
  ctrl.receive('p',set('off',10,2));
  ctrl.clear();
  await timer.tick(500);
  assert.equal(timer.count(),0);
  assert.deepEqual(applied.at(-1),['p','preview']);
});

test('No successful acknowledgement before replacing tracks. A rejected change may be retried',async()=>{
  let first=true;
  const {ctrl,timer,out}=one({apply:async()=>{if(first){first=false;throw Error('unavailable');}}});
  ctrl.capability('v');ctrl.start();
  ctrl.receive('v',set('watch'));
  await timer.tick(75);
  assert.equal(ctrl.status('v'),'unknown');
  assert.equal(out.length,1);
  ctrl.receive('v',set('watch'));
  await timer.tick(70);
  assert.equal(ctrl.status('v'),'watch');
  assert.equal(out.length,2);
});

test('Moving between video layouts requests only the displayed sources and never the local source',()=>{
  const items=['v','me','p'].map(id=>({id}));
  const choices=(current,watch,layout)=>Object.fromEntries(selectedVideoModes(items,current,watch,layout,'me'));
  assert.deepEqual(choices('v',false,'focus'),{v:'off',p:'off'});
  assert.deepEqual(choices('p',true,'focus'),{v:'off',p:'watch'});
  assert.deepEqual(choices('p',true,'grid'),{v:'preview',p:'watch'});
  assert.deepEqual(choices('me',true,'rail'),{v:'preview',p:'preview'});
  assert.deepEqual(choices('me',false,'focus'),{v:'off',p:'off'});
  const caps={bitrate:5e6,fps:60,scale:1,degradationPreference:'maintain-resolution'};
  const low=previewCeiling(caps,{width:1920,height:1080});
  assert.deepEqual(low,{bitrate:340000,fps:12,scale:4,degradationPreference:caps.degradationPreference});
  assert.deepEqual(previewCeiling({...low,fps:8,scale:5,bitrate:3e5},{width:960,height:1280}),
    {...low,fps:8,scale:5,bitrate:3e5});
});

test('A viewer sends no page focus or background activity, retries are finite and stop at receipt',async()=>{
  const {ctrl,timer,out,peers}=one();
  ctrl.select(new Map([['p','watch']]));
  await timer.tick(100);
  assert.equal(out.length,0);
  ctrl.receive('p',offer);
  await timer.tick(100);
  assert.deepEqual(out[0],{id:'p',v:set()});
  ctrl.select(new Map([['p','off']]));
  ctrl.select(new Map([['p','preview']]));
  await timer.tick(100);
  assert.deepEqual(out[1],{id:'p',v:set('preview',3)});
  ctrl.receive('p',{...set(),action:'ack'});
  await timer.tick(1250);
  assert.deepEqual(out[2],out[1]);
  ctrl.receive('p',{...set('preview',3),action:'ack'});
  for(let i=0;i<100;i++)ctrl.select(new Map([['p','preview']]));
  await timer.tick(3600000);
  assert.equal(out.length,3);
  ctrl.resume();
  await timer.tick(30000);
  assert.equal(out.length,7);
  assert.equal(timer.count(),0);
  peers.delete('p');ctrl.prune();
  ctrl.resume();
  await timer.tick(500);
  assert.equal(out.length,7);
});

test('No initial frame for a negotiated closed player. Dropped offers fall back without blocking .41',async()=>{
  const {ctrl,timer,out,applied}=one();
  ctrl.capability('v');ctrl.capability('p');
  ctrl.start();
  assert.equal(ctrl.delivery('legacy'),'unknown');
  assert.equal(ctrl.delivery('v'),'pending');
  await timer.tick(100);
  ctrl.receive('v',set('off'));
  assert.equal(ctrl.delivery('v'),'off');
  await timer.tick(800);
  assert.equal(out.filter(e=>e.v.action==='offer'&&e.id==='v').length,1);
  assert.equal(out.filter(e=>e.v.action==='offer'&&e.id==='p').length,2);
  await timer.tick(1900);
  assert.equal(ctrl.delivery('p'),'unknown');
  assert.deepEqual(applied,[['v','off'],['p','unknown']]);
  ctrl.stop();
  ctrl.start();
  await timer.tick(900);
  ctrl.clear();
  await timer.tick(70000);
  assert.equal(applied.length,2);
  assert.equal(timer.count(),0);
});

test('A user can explicitly retry an unacknowledged watch. A late receipt cannot alter the new revision',async()=>{
  const {ctrl,timer,out}=one();
  ctrl.select(new Map([['p','watch']]));
  ctrl.receive('p',offer);
  await timer.tick(16000);
  assert.equal(ctrl.failed('p'),true);
  assert.equal(timer.count(),0);
  assert.equal(out.length,4);
  ctrl.retry('p');
  assert.equal(ctrl.failed('p'),false);
  ctrl.receive('p',{...set('watch',1),action:'ack'});
  await timer.tick(300);
  assert.deepEqual(out[4],{id:'p',v:set('watch',2)});
  ctrl.receive('p',{...set('watch',2),action:'ack'});
  await timer.tick(50000);
  assert.equal(ctrl.failed('p'),false);
  assert.equal(timer.count(),0);
  assert.equal(out.length,5);
});

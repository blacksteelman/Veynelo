import test from 'node:test';
import assert from 'node:assert/strict';
import {ageVoiceReports,roomTasks,REPORT_LIFETIME} from '../public/next/room-tasks.js';

function clock() {
  let index=1;
  const jobs=new Map();
  const arm=(fn,ms)=>{jobs.set(++index,{fn,ms});return index;};
  const stop=k=>jobs.delete(k);
  return {
    setTimeout:arm,setInterval:arm,clearTimeout:stop,clearInterval:stop,
    delays:()=>[...jobs.values()].map(v=>v.ms).sort((a,b)=>a-b),
    get(ms){return [...jobs.values()].find(t=>t.ms===ms)?.fn;},
    fire(ms){const [key,t]=[...jobs].find(([,t])=>t.ms===ms);stop(key);t.fn();}
  };
}
test('voice expiry never clears a local meter, the speaker or an unrelated listener',()=>{
  const peers=[{id:'me',speaking:true,voiceUpdatedAt:0},{id:'silent'},
    {id:'sse',speaking:true,voiceUpdatedAt:201},{id:'local',speaking:true,meterSpeaking:true,voiceUpdatedAt:201},
    {id:'mute',muted:true,speaking:true},{id:'new',speaking:true}];
  const cleared=[];
  const at=now=>ageVoiceReports(peers,'me',now,id=>cleared.push(id));
  assert.equal(at(2401),80);
  assert.deepEqual(cleared,['mute']);
  assert.equal(peers[2].speaking,true);
  assert.equal(at(2481),2121);
  assert.equal(peers[3].speaking,false);
  assert.equal(peers[3].meterSpeaking,true);
  assert.equal(peers[0].speaking,true);
  assert.deepEqual(cleared,['mute','sse']);
  peers[5].voiceUpdatedAt=4600;
  assert.equal(at(4602),2199);
  assert.equal(at(6801),0);
  assert.deepEqual(cleared,['mute','sse','new']);
});
test('room owns sampling and overlay work. Only a new signal can restart a quiet timer',()=>{
  const timers=clock();
  let mixed=0,aged=0,drawn=0;
  const tasks=roomTasks({expire:()=>{aged++;return 0;},levels:()=>mixed++,overlay:()=>drawn++,uptime:()=>{}},timers);
  tasks.report(); tasks.sample();tasks.watchOverlay(true);
  assert.deepEqual(timers.delays(),[]);
  tasks.begin();
  assert.deepEqual(timers.delays(),[10000]);
  for(let i=0;i<300;i++){tasks.sample();tasks.report();tasks.watchOverlay(true);}
  assert.deepEqual(timers.delays(),[250,400,REPORT_LIFETIME+1,10000]);
  timers.fire(400);timers.fire(REPORT_LIFETIME+1);
  assert.equal(aged,2);assert.equal(mixed,1);
  assert.deepEqual(timers.delays(),[250,10000]);
  const stale=timers.get(250);
  tasks.watchOverlay(false);
  stale();assert.equal(drawn,0);
  tasks.watchOverlay(true);timers.get(250)();
  assert.equal(drawn,1);
  tasks.sample();
  const old=timers.get(400);
  tasks.end();
  assert.deepEqual(timers.delays(),[]);
  tasks.begin();tasks.begin();
  tasks.sample();old();assert.equal(mixed,1);
  assert.deepEqual(timers.delays(),[400,10000]);
  tasks.end();
  assert.deepEqual(timers.delays(),[]);
});
test('an active report reschedules the nearest real deadline, then stops',()=>{
  const timers=clock(),delays=[550,1400,0],noop=()=>{};
  const tasks=roomTasks({expire:()=>delays.shift(),activity:noop,gameTime:noop},timers);
  tasks.begin();
  assert.deepEqual(timers.delays(),[550,5000,30000]);
  timers.fire(550);
  assert.deepEqual(timers.delays(),[1400,5000,30000]);
  timers.fire(1400);
  assert.deepEqual(timers.delays(),[5000,30000]);
  tasks.end();
  assert.deepEqual(timers.delays(),[]);
});

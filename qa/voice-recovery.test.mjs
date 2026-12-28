import test from 'node:test';
import assert from 'node:assert/strict';
import {voiceRecovery} from '../public/next/voice-recovery.js';
function lab(){
  let at=0,id=0,boostChecks=0;
  const flags=[],restarts=[],tasks=new Map();
  const voice=voiceRecovery({
    live:(_,a)=>a.inCall,
    onBlocked:state=>flags.push(state),
    restart:id=>restarts.push(id),
    checkBoost:()=>boostChecks++,
    defer:(fn,ms)=>{tasks.set(++id,{fn,at:at+ms});return id;},
    cancel:key=>tasks.delete(key),now:()=>at
  });
  const user=key=>{
    const a=Object.assign(new EventTarget(),{inCall:true,srcObject:{active:true},
      muted:true,volume:.7,paused:false,attempts:0,
      play(){a.attempts++;a.paused=false;return Promise.resolve();},
      pause(){a.paused=true;a.dispatchEvent(new Event('pause'));}
    });
    voice.watch(key,a);return a;
  };
  async function tick(dt=0){
    at+=dt;
    for(const [key,{fn,at:when}] of tasks)if(when<=at){tasks.delete(key);fn();}
    await Promise.resolve();
  }
  return {voice,user,tick,flags,restarts,tasks,checked:()=>boostChecks};
}
test('system pause coalesces and resumes without changing mute or volume',async()=>{
  const {voice,user,tick,restarts,tasks,checked}=lab();
  const a=user('A');
  a.pause();a.pause();
  assert.equal(tasks.size,1);
  await tick(115);assert.equal(a.attempts,0);
  await tick(25);
  assert.equal(a.muted,true);assert.equal(a.volume,.7);
  assert.equal(a.paused,false);assert.deepEqual(restarts,['A']);
  voice.check();
  assert.equal(checked(),1);
  a.pause();a.paused=false;await tick(2000);
  assert.equal(a.attempts,1);
  a.pause();voice.forget(a);a.pause();
  await tick(5000);assert.equal(a.attempts,1);assert.equal(tasks.size,0);
});
test('per-peer autoplay denial needs a gesture and is cleared only for that renderer',async()=>{
  const {voice,user,tick,flags}=lab();
  const a=user('A'),b=user('B');
  for(const el of [a,b]){
    el.play=()=>{el.attempts++;throw new DOMException('gesture','NotAllowedError');};
    el.pause();
  }
  await tick(240);assert.deepEqual(flags,[true]);
  await tick(3000);voice.check();assert.equal(a.attempts,1);
  voice.permission(a,false);
  assert.deepEqual(flags,[true]);
  voice.forget(b);
  assert.deepEqual(flags,[true,false]);
  a.srcObject.active=false;a.pause();await tick(200);
  assert.equal(a.attempts,1);
  voice.clear();
});
test('a late autoplay failure cannot block a replacement stream or a new room',async()=>{
  for(const action of ['replace','leave','forgotten']){
    const {voice,user,tick,flags,restarts}=lab();
    const a=user('A');
    let rejectPlay;
    a.play=()=>new Promise((_,reject)=>{a.attempts++;rejectPlay=reject;});
    a.pause();
    await tick(240);await tick(8000);voice.check();assert.equal(a.attempts,1);
    if(action==='replace')a.srcObject={active:true};
    if(action==='leave')a.inCall=false;
    if(action==='forgotten')voice.clear();
    rejectPlay(new DOMException('gesture','NotAllowedError'));
    await tick();
    assert.deepEqual(flags,[]);assert.deepEqual(restarts,[]);
  }
});
test('a paused element that sent no event is checked on the stats pass, with backoff',async()=>{
  const {voice,user,tick}=lab();
  const a=user('A');
  a.paused=true;
  a.play=()=>{a.attempts++;return Promise.reject(new DOMException('route','AbortError'));};
  voice.check();await tick(240);voice.check();
  assert.equal(a.attempts,1);
  await tick(3500);voice.check();
  assert.equal(a.attempts,2);
});

test('a second real pause inside cooldown has one trailing resume without a stats tick',async()=>{
  const {voice,user,tick,tasks,restarts}=lab();
  const a=user('A');
  a.pause();await tick(140);
  a.pause();await tick(140);a.pause();voice.check();
  assert.equal(a.paused,true);
  assert.equal(tasks.size,1);
  await tick(859);assert.equal(a.attempts,1);
  await tick(1);assert.equal(a.attempts,2);
  assert.equal(tasks.size,0);
  assert.deepEqual(restarts,['A','A']);
  a.pause();await tick(140);assert.equal(tasks.size,1);
  voice.forget(a);
  await tick(10000);
  assert.equal(a.attempts,2);
  assert.equal(tasks.size,0);
});
test('swapping into a boosted audio renderer never inherits a previous stream cooldown',async()=>{
  const {user,tick,tasks}=lab();
  const a=user('A');
  a.pause();await tick(140);
  a.srcObject={active:true};
  a.pause();await tick(140);
  assert.equal(a.attempts,2);
  assert.equal(a.paused,false);
  assert.equal(tasks.size,0);
});

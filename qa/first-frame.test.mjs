import test from 'node:test';
import assert from 'node:assert/strict';
import {cancelFirstFrame,firstFrame,changeCaptureLimit} from '../public/next/first-frame.js';
function setup(){
  const timers=new Map();
  let id=0;
  const clock={
    setTimeout(fn,timeout){timers.set(++id,{fn,timeout});return id;},
    clearTimeout(id){timers.delete(id);},
    async fire(timeout){
      assert.equal(timers.size,1);
      const [[handle,t]]=timers;
      timers.delete(handle);
      assert.equal(t.timeout,timeout);
      await t.fn();
    }
  };
  const calls=[];
  const original={width:{ideal:1280,max:1280},height:{max:720},frameRate:{ideal:30,max:30}};
  const track=Object.assign(new EventTarget(),{
    readyState:'live',enabled:true,muted:false,limits:original,
    getSettings:()=>({displaySurface:'browser'}),
    getConstraints(){return structuredClone(this.limits);},
    async applyConstraints(c){calls.push(c);this.limits=c;}
  });
  const stream={getVideoTracks:()=>[track]};
  const video=Object.assign(new EventTarget(),{readyState:0,videoWidth:0,isConnected:true,paused:false,srcObject:stream});
  const mount=()=>firstFrame(video,stream,clock);
  return {clock,timers,calls,original,track,stream,video,mount};
}

test('One short refresh on a blank local tab, with rollback on frame or timeout',async()=>{
  for(const event of [null,'playing','loadeddata','cancel']){
    const {track,video,timers,original,mount,calls,clock}=setup();
    mount();mount();
    await clock.fire(1200);
    assert.deepEqual(calls,[{...original,frameRate:{...original.frameRate,min:1}}]);
    if(event==='cancel')cancelFirstFrame(video);
    else if(event)video.dispatchEvent(new Event(event));
    else await clock.fire(1250);
    assert.equal(timers.size,0);
    assert.deepEqual(calls[1],original);
    assert.deepEqual(track.getConstraints(),original);
    if(event!=='cancel'){mount();mount();assert.equal(timers.size,0);}
    cancelFirstFrame(video);
    assert.equal(calls.length,2);
  }
});

test('No refresh on paused, visible, ended, replaced, constrained or non-tab feeds',async()=>{
  for(const revise of [
    ({video})=>{video.paused=true;}, ({video})=>{video.videoWidth=720;},({video})=>{video.readyState=2;},
    ({track})=>{track.muted=true;}, ({track})=>{track.enabled=false;},({track})=>{track.readyState='ended';},
    ({video})=>{video.srcObject=null;},({video})=>{video.isConnected=false;},
    ({track})=>{track.limits.frameRate={exact:30};},({track})=>{track.limits.frameRate={max:.5};},
    ({track})=>{track.limits.frameRate={min:2};}, ({track})=>{track.limits.frameRate=30;},
    ({stream})=>{stream.getVideoTracks=()=>[{}];},({video})=>video.dispatchEvent(new Event('loadeddata')),
    ({video})=>cancelFirstFrame(video)
  ]){
    const f=setup();
    f.mount();revise(f);
    if(f.timers.size)await f.clock.fire(1200);
    assert.deepEqual(f.calls,[]);
    assert.equal(f.timers.size,0);
  }
  for(const surface of [undefined,'window','monitor']){
    const f=setup();
    f.track.getSettings=()=>({displaySurface:surface});
    f.mount();
    assert.equal(f.timers.size,0);
  }
});

test('Profile changes and ended streams win over a slow first frame',async()=>{
  for(const operation of ['source','caption','fullyStopped','profile','in-flight']){
    const f=setup();
    f.mount();
    let resolve;
    const original=f.track.applyConstraints;
    f.track.applyConstraints=async c=>{
      await original.call(f.track,c);
      if(c.frameRate.min)await new Promise(r=>{resolve=r;});
    };
    const next=f.clock.fire(1200);
    await Promise.resolve();
    if(operation==='source')firstFrame(f.video,null,f.clock);
    if(operation==='caption')f.video.dispatchEvent(new Event('playing'));
    if(operation==='fullyStopped'){
      f.track.readyState='ended';f.track.dispatchEvent(new Event('ended'));
    }
    if(operation==='profile'){
      f.track.limits={frameRate:{min:1,max:24}};
      f.video.dispatchEvent(new Event('playing'));
    }
    if(operation==='in-flight')changeCaptureLimit(f.track);
    resolve();
    await next;
    assert.equal(f.timers.size,0);
    assert.equal(f.calls.length,['source','caption'].includes(operation)?2:1);
    if(operation==='profile')assert.equal(f.track.limits.frameRate.max,24);
  }
});

test('Browser rejection is bounded to one request. The next stream gets its own attempt',async()=>{
  const f=setup();
  let calls=0;
  f.track.applyConstraints=async()=>{calls++;throw Error('unsupported');};
  f.mount();
  await f.clock.fire(1200);
  f.mount();
  assert.equal(f.timers.size,0);
  assert.equal(calls,1);
  const next=setup();
  f.video.srcObject=next.stream;
  firstFrame(f.video,next.stream,f.clock);
  await f.clock.fire(1200);
  cancelFirstFrame(f.video);
  assert.equal(next.calls.length,2);
  assert.equal(f.timers.size,0);
});

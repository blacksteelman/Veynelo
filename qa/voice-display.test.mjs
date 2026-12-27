import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createVoiceDisplay} from '../public/next/voice-display.js';

function simulation(t) {
  const original={};
  const frames=new Map(),paint=[],meter=[],orbits=[];
  let serial=0;
  const peer={id:'one',voiceLevel:0,muted:false};
  const state={phase:'room',selfId:peer.id,participants:new Map([[peer.id,peer]])};
  const nodes=[];
  function add(...classes) {
    const node={classList:{contains:name=>classes.includes(name)},isConnected:true,
      querySelector:name=>({style:{setProperty:(property,value)=>paint.push([name,property,value])}})};
    nodes.push(node);
    return node;
  }
  const root={dataset:{motion:'off',motionMode:'disabled'}};
  for (const [k,v] of Object.entries({
    requestAnimationFrame:fn=>{frames.set(++serial,fn);return serial;},
    cancelAnimationFrame:id=>{frames.delete(id);},
    document:{documentElement:root,hidden:false,querySelectorAll:()=>nodes.filter(x=>x.isConnected)},
    CSS:{escape:x=>x},
  })){
    original[k]=Object.getOwnPropertyDescriptor(globalThis,k);
    Object.defineProperty(globalThis,k,{value:v,configurable:true});
  }
  t.after(()=>{
    for(const [k,d] of Object.entries(original))if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];
  });
  const view=createVoiceDisplay({state,paintField:()=>orbits.push(1),paintInput:value=>meter.push(value)});
  function flush(){
    const next=[...frames.values()];
    frames.clear();
    for(const cb of next)cb(performance.now()+50);
  }
  return {state,view,flush,root,frames,paint,orbits,meter,add};
}
test('Coalesce capture and peer samples, touching only live highlights on the next frame',t=>{
  const {view,flush,frames,paint,meter,orbits,add}=simulation(t);
  add('vn-seated','motion-reactive');
  const inner=add('field-avatar-media','motion-reactive');
  add('vn-seated','motion-off');
  for(let i=0;i<12;i++){
    view.displayInput(i/20,.008);
    view.display('one',i/20);
  }
  assert.equal(frames.size,1);
  assert.equal(paint.length+meter.length,0);
  flush();
  assert.equal(inner._voiceLevel>0,true);
  assert.deepEqual(paint.map(x=>x[0]),['.avatar-voice','.vn-vu-level']);
  assert.deepEqual([orbits.length,meter.length,meter[0].raw],[1,1,55]);
  assert.equal(frames.size,0);
  view.displayInput(.55,.008);
  view.display('one',.55);
  assert.equal(frames.size,0);
  view.display('one',0);
  flush();
  assert.equal(inner._voiceLevel,0);
  assert.equal(frames.size,0);
  view.stop();
});
test('Replacing an avatar refreshes both copies of a person. A suspended or departed room paints nothing',t=>{
  const {state,view,flush,frames,paint,meter,root,add}=simulation(t);
  add('vn-seated','motion-reactive');
  const old=add('motion-scan');
  view.display('one',.5);
  flush();
  old.isConnected=false;
  const next=add('motion-scan');
  view.display('one',.5);
  flush();
  assert.equal(next._voiceLevel,old._voiceLevel);
  const before=paint.length;
  view.display('one',.8);
  view.displayInput(.8,.01);
  view.stop();
  root.dataset.background='1';
  view.display('one',.75);
  view.displayInput(.75,.01);
  assert.equal(frames.size,0);
  root.dataset.background='0';
  view.display('one',.6);
  state.participants.clear();
  flush();
  assert.equal(paint.length,before);
  assert.equal(meter.length,0);
});

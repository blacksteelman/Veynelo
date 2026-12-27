import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bindCamera,cameraInputs,cameraAvailable,cameraError,cameraConstraints,
  requestLocalCamera,cameraTrack,takeCamera
} from '../public/next/camera.js';

const profile={width:1280,height:720,fps:30};
const makeTrack=(kind,settings={})=>({kind,enabled:true,muted:false,readyState:'live',
  getSettings:()=>settings, stop(){this.readyState='ended';}});
function capture(video=makeTrack('video'),...others){
  let tracks=[video,...others];
  const stream={getTracks:()=>[...tracks],getVideoTracks:()=>tracks.filter(t=>t.kind==='video'),
    addTrack:t=>tracks.push(t),removeTrack:t=>{tracks=tracks.filter(x=>x!==t);}};
  const media={async getUserMedia(req){this.req=req;return stream;}};
  return {video,stream,media};
}

test('Camera source needs secure origin, capture API and allowed Permissions-Policy',()=>{
  const e={isSecureContext:true,navigator:{mediaDevices:{getUserMedia(){}}}};
  assert.ok(cameraAvailable(e));
  assert.ok(!cameraAvailable({...e,isSecureContext:false}));
  assert.ok(!cameraAvailable({...e,navigator:{}}));
  assert.ok(!cameraAvailable({...e,document:{permissionsPolicy:{allowsFeature:q=>q!=='camera'}}}));
  const raw=[null,{}, {kind:'audioinput',deviceId:'cab'}, {kind:'videoinput',deviceId:''},
    {kind:'videoinput',deviceId:'x',label:'<b>\u202eTest</b>'},
    {kind:'videoinput',deviceId:'x',label:'ignored'}, {kind:'videoinput',deviceId:'y'}];
  assert.deepEqual([...cameraInputs(raw)],[['x','<b> Test</b>'],['y','Камера 2']]);
  assert.deepEqual([...cameraInputs(undefined)],[]);
  assert.match(cameraError({name:'NotFoundError'}),/не найдена/);
  assert.match(cameraError({name:'NotReadableError'}),/занята/);
  assert.match(cameraError({name:'NotAllowedError'}),/Нет доступа/);
  assert.ok(!cameraError({message:'my_device_name'}).includes('my_device_name'));
});

test('Camera approval consumes one track once, explicitly excludes audio and extra streams',async()=>{
  const second=makeTrack('video'),audio=makeTrack('audio');
  const {stream,media,video}=capture(makeTrack('video',{deviceId:'y'}),second,audio);
  assert.equal(takeCamera(stream),false);
  assert.equal(cameraTrack(video),false);
  const selected=await requestLocalCamera(profile,'y',media);
  assert.deepEqual(media.req,{audio:false,video:{deviceId:{exact:'y'},width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30}}});
  assert.equal('deviceId' in cameraConstraints(profile).video,false);
  assert.equal(selected,stream);
  assert.deepEqual(stream.getTracks(),[video]);
  assert.equal(second.readyState,'ended');
  assert.equal(audio.readyState,'ended');
  assert.equal(cameraTrack(video),true);
  assert.equal(takeCamera(selected),true);
  assert.equal(takeCamera(stream),false);
});

test('Never use a different device, stale frame, display or modified preview',async()=>{
  for(const source of [{displaySurface:'monitor'},{deviceId:'b'}]){
    const {video,media}=capture(makeTrack('video',source));
    await assert.rejects(requestLocalCamera(profile,'a',media),/unavailable/);
    assert.equal(video.readyState,'ended');
  }
  for(const setup of [
    (s,v)=>v.stop(),(s,v)=>v.enabled=false,(s,v)=>v.muted=true,s=>s.addTrack(makeTrack('audio')),
    (s,v)=>{s.removeTrack(v);s.addTrack(makeTrack('video'));}
  ]){
    const {video,media}=capture();
    const s=await requestLocalCamera(profile,undefined,media);
    setup(s,video);
    assert.equal(takeCamera(s),false);
  }
});

test('Hotplug preserves exact choice, ignores out-of-order enumeration, cleans up after closing',async t=>{
  const pending=[];
  class FakeOption{constructor(label,value){this.textContent=label;this.value=value;}}
  t.after(()=>delete globalThis.Option);
  globalThis.Option=FakeOption;
  class Select extends EventTarget{
    isConnected=true;
    value='id1';
    replaceChildren(...c){this.items=c;}
    setAttribute(k,v){this[k]=v;}
  }
  const media=new EventTarget();
  media.enumerateDevices=()=>new Promise(resolve=>pending.push(resolve));
  const select=new Select(),note={};
  let renders=0;
  const binding=bindCamera(select,note,()=>renders++,media);
  const first=[{deviceId:'id1',kind:'videoinput'}];
  binding.enable(true);
  media.dispatchEvent(new Event('devicechange'));
  pending[1]([]);
  pending[0](first);
  await new Promise(r=>setImmediate(r));
  assert.equal(select.value,'id1');
  assert.equal(binding.enabled(),false);
  assert.equal(select.items.at(-1).disabled,true);
  assert.equal(renders,1);
  const fresh=binding.refresh();
  pending[2](first);
  await fresh;
  assert.ok(binding.enabled());
  assert.equal(select.value,'id1');
  const late=binding.refresh();
  binding.enable(false);
  pending[3]([]);
  await late;
  media.dispatchEvent(new Event('devicechange'));
  assert.equal(pending.length,4);
  assert.equal(renders,2);
});

import {cameraProfile} from '../public/next/camera.js';
import {createBudget,videoCeilings} from '../public/next/video-budget.js';
test('Camera rate is bounded by both the request and the physical source. Display profile unchanged',()=>{
  const desktop={...profile,priority:'motion',bitrate:5000000};
  const budget=createBudget();
  const cam=cameraProfile(desktop);
  const above=cameraProfile({...desktop,height:2160,width:3840,bitrate:28000000});
  assert.equal(videoCeilings(desktop,budget).bitrate,5000000);
  assert.equal(videoCeilings(cam,budget).bitrate,2200000);
  assert.equal(videoCeilings(cam,budget,false,{height:480,width:640}).bitrate,950000);
  assert.equal(videoCeilings(above,budget,false,{height:720,width:1280,frameRate:30}).bitrate,2200000);
  assert.equal(videoCeilings(cam,budget,false,{height:1080,width:1920,frameRate:60}).bitrate,2200000);
});

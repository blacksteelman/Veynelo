import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {modelHash} from '../public/next/mesh.js';
import {geometry} from '../public/next/headset.js';
import {fillChannel,lengthSeconds,testChannel} from '../public/next/stereo-signal.js';

test('local glTF is the same Blender asset as the capture QA and passes its browser integrity check',async()=>{
  const mesh=await readFile(new URL('../public/next/headset.glb',import.meta.url));
  const original=await readFile(new URL('../media/model/headset.glb',import.meta.url));
  assert.ok(mesh.equals(original));
  assert.equal('sha256-'+createHash('sha256').update(original).digest('base64'),modelHash);
  const parsed=geometry(Uint8Array.from(mesh).buffer);
  assert.equal(parsed.objects.length,13);
  assert.equal(parsed.objects.reduce((n,o)=>n+o.indices.count/3,0),32880);
  assert.throws(()=>geometry(Uint8Array.from(mesh.slice(0,-1)).buffer));
  assert.throws(()=>geometry(new ArrayBuffer(120)));
});

test('headphone test creates only one short pulse with an exactly silent opposite channel',()=>{
  const pair=[new Float32Array(48000*lengthSeconds),new Float32Array(48000*lengthSeconds)];
  const buffer={numberOfChannels:2,sampleRate:48000,getChannelData:i=>pair[i]};
  for(const side of [-1,1]){
    fillChannel(buffer,side);
    const index=side===-1?0:1,active=pair[index];
    assert.ok(pair[1-index].every(x=>x===0));
    assert.ok(active.some(x=>Math.abs(x)>.053));
    assert.ok(active.every(x=>Math.abs(x)<=.061));
    assert.ok(Math.abs(active[0])+Math.abs(active.at(-1))<1e-8);
  }
  assert.throws(()=>fillChannel(buffer,0));
});

test('removing the intended device and cancelling a stalled route release capture without playing elsewhere',async()=>{
  const previous={window:global.window,Audio:global.Audio};
  let connections=0,stops=0,plays=0;
  try{
    global.window={AudioContext:class{
      createMediaStreamDestination(){connections++;return {stream:{getTracks:()=>[{stop(){stops++;}}]}};}
      async resume(){}
      async close(){connections--;}
    }};
    global.Audio=class{
      constructor(){this.sinkId='';}
      async play(){plays++;}
      pause(){}
    };
    const state={selectedOutput:'headset',phase:'room',deafened:false,outputVoiceLevel:100};
    const controller=new AbortController();
    const opts={state,signal:controller.signal,channel:1,started(){assert.fail('unsafe playback');}};
    const gone={apply:async()=>{state.selectedOutput='';},preferred:()=>'headset'};
    await assert.rejects(testChannel({...opts,router:gone}),/route/);
    assert.equal(connections,0);
    const stalled=testChannel({...opts,router:{apply:()=>new Promise(()=>{}),preferred:()=>''}});
    assert.equal(connections,1);
    controller.abort();
    await assert.rejects(stalled,{name:'AbortError'});
    assert.equal(state.outputTestBusy,false);assert.equal(state.outputTestAudio,null);
    assert.equal(stops,2);assert.equal(connections,0);assert.equal(plays,0);
    state.deafened=true;
    await assert.rejects(testChannel({...opts,router:gone}),/quiet/);
  }finally{
    global.window=previous.window;global.Audio=previous.Audio;
  }
});

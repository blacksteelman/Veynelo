import test from 'node:test';
import assert from 'node:assert/strict';
import {encoderNote,encoderOrder,createEncoderGuide} from '../public/next/encoder-guide.js';

const base={width:1280,height:720,bitrate:5e6,fps:30,priority:'motion'};
const direct={supported:true,smooth:true,efficient:true};
test('media capabilities are local, profile-specific, deduplicated and tolerant of older WebViews',async()=>{
  const calls=[];
  const sender={getCapabilities:()=>({codecs:['H264','VP9','VP8','rtx'].map(n=>({mimeType:'video/'+n}))})};
  const guide=createEncoderGuide({sender,media:{
    async encodingInfo({type,video}){
      calls.push(video);
      assert.equal(type,'webrtc');
      if(video.contentType==='video/VP8')throw Error('probe unavailable');
      return {supported:true,smooth:video.framerate<=60,powerEfficient:video.contentType==='video/VP9'};
    }
  }});
  const a=guide.check(base),b=guide.check({...base,priority:'detail'});
  assert.equal(a,b);
  const details=await a;
  assert.equal(guide.peek(base),details);
  assert.equal(calls.length,3);
  assert.deepEqual(calls[0],{contentType:'video/H264',width:1280,height:720,bitrate:5000000,framerate:30});
  assert.equal(details.VP8,undefined);
  assert.deepEqual(details.VP9,direct);
  assert.equal(encoderOrder('detail',details)[0],'VP9');
  const large={...base,width:2560,height:1440,bitrate:24e6,fps:120};
  assert.equal(guide.peek(large),undefined);
  const answer=await guide.check(large);
  assert.equal(answer.VP9.smooth,false);
  assert.equal(calls.length,6);
  assert.equal(calls[4].width,2560);
  assert.equal(calls[4].framerate,120);
  assert.match(encoderNote(large,'VP9',answer),/пропуски/);
});
test('automatic choice keeps costly software AV1/HEVC opt-in and ranks the requested use',()=>{
  assert.deepEqual(encoderOrder('motion'),['H264','VP9','VP8']);
  const soft={...direct,efficient:false};
  assert.equal(encoderOrder('detail',{H265:soft,AV1:soft})[0],'H264');
  const table={AV1:direct,H264:direct,VP8:soft};
  assert.equal(encoderOrder('detail',table)[0],'AV1');
  assert.equal(encoderOrder('motion',table)[0],'H264');
  assert.match(encoderNote(base,'VP8',table),/процессор/);
  assert.doesNotMatch(encoderNote(base,'auto',table),/NVENC|AMF|видеокарт/i);
  assert.equal(encoderOrder('motion',{H264:{supported:false}})[0],'VP9');
});
test('an absent MediaCapabilities API retains interoperable fallbacks',async()=>{
  const guide=createEncoderGuide({media:{},sender:{}});
  assert.deepEqual(await guide.check(base),{});
  assert.match(encoderNote(base,'auto'),/совместимый/);
});

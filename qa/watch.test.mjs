import {test} from 'node:test';
import assert from 'node:assert/strict';
import {youtubeId,watchSource,nowPosition,serverSkew,syncRate,MAX_WATCH_BYTES,checkVideo} from '../public/next/watch-source.js';

test('room player only embeds unambiguous identifiers from permitted YouTube hosts',()=>{
  const id='TEST_123-4A';
  for(const url of ['https://youtu.be/'+id+'?t=30','https://www.youtube-nocookie.com/embed/'+id,
    'https://m.youtube.com/shorts/'+id,'https://youtube.com/watch?v='+id])
    assert.equal(youtubeId(url),id);
  for(const bad of ['https://youtube.com/watch?v=broken','https://example.com/watch?v='+id,
    'https://example.com@youtube.com/watch?v='+id,'javascript:void(0)','https://youtu.be/'+id+'more',
    'https://www.youtube.com/watch?v='+id+'&v='+id,'https://youtube.com/watch?v=%22'])
    assert.equal(youtubeId(bad),'');
});
test('only same-origin video and validated attachment routes can use the authenticated media path',()=>{
  const origin='https://voice.example.org';
  const file=origin+'/api/files/00000000-0000-0000-0000-000000000001/file';
  assert.equal(watchSource(file,origin).kind,'attachment');
  assert.equal(watchSource(origin+'/media/тест.webm',origin).kind,'direct');
  for(const bad of ['https://cdn.example.org/movie.mp4','https://voice.example.org:8181/f.mp4',
    origin+'/api/health',origin+'/api/room/start.mp4',origin+'/api/files/0/file',
    'file:///movie.mp4','data:video/webm;base64,NA==',file+'?x=1',file+'#m',origin+'/file%2fclip.mp4'])
    assert.throws(()=>watchSource(bad,origin));
  assert.throws(()=>checkVideo({type:'video/webm',size:MAX_WATCH_BYTES+1}));
  assert.throws(()=>checkVideo({type:'text/html',size:1024}));
});
test('clock correction is bounded, stale response dates do not move the player',()=>{
  const sample='Sun, 27 Dec 2026 10:15:11 GMT',ms=Date.parse(sample);
  assert.equal(serverSkew(sample,ms,ms+40),0);
  assert.equal(serverSkew(sample,ms+4500,ms+4600),-4050);
  assert.equal(serverSkew(sample,ms,ms+4000),0);
  assert.equal(serverSkew('invalid',ms,ms+10),0);
  const video={position:7,playing:true,updatedAt:ms};
  assert.equal(nowPosition(video,ms+500),7.5);
  assert.equal(nowPosition(video,ms-1000),7);
  assert.equal(nowPosition({...video,playing:false},ms+500),7);
  assert.equal(syncRate(0.018),1);
  assert.equal(syncRate(0.8),1.05);
  assert.equal(syncRate(-0.8),.95);
});

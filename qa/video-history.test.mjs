import test from 'node:test';
import assert from 'node:assert/strict';
import {trackVideo,videoTrace} from '../public/next/video-history.js';

const stamp=(t,stats)=>({cursor:{stamp:t},stats:{seconds:1,...stats}});
test('real video history is bounded and omits identifiers',()=>{
  let previous=null;
  for(let i=0;i<250;i++)previous=trackVideo(previous,stamp(i*950,{fps:30,codecId:'no',implementation:'no'}));
  const points=previous.history;
  assert.equal(points.length,32);
  assert.deepEqual(Object.keys(points[0]),['t','kbps','fps','rttMs','lossPct','latencyMs']);
  assert.equal(videoTrace(points,'kbps'),null);
  assert.equal(videoTrace(points,'implementation'),null);
  assert.equal(trackVideo(previous,stamp(245500,{seconds:8})).history.length,1);
  let dense=null;
  for(let i=0;i<300;i++)dense=trackVideo(dense,stamp(i*20,{rttMs:i}));
  assert.equal(dense.history.length,40);
  assert.equal(trackVideo(dense,stamp(0,{})).history.length,1);
});
test('skipped intervals are gaps, including a missing last measurement',()=>{
  const rows=[1,2,3,4,5,6,7,12,13,14].map((s,i)=>({t:s*1000,lossPct:[0,1,NaN,8,null,0,0,12,3,null][i]}));
  const result=videoTrace(rows,'lossPct');
  assert.equal(result.count,7);
  assert.equal(result.min,0);
  assert.equal(result.max,12);
  assert.equal(result.now,null);
  assert.equal(result.ceiling,20);
  assert.equal(result.d.split('M').length-1,3);
  assert.equal(result.dots.length,1);
  assert.doesNotMatch(result.d,/NaN|Infinity/);
  assert.equal(result.seconds,13);
});
test('newest frame on right uses actual range; zero stays a measurement',()=>{
  const trace=videoTrace([{t:0,fps:0},{t:1500,fps:30}],'fps');
  assert.equal(trace.d,'M283,61L298,3');
  assert.equal(trace.ceiling,30);
  assert.equal(trace.now,30);
  const idle=videoTrace([{t:5000,kbps:0}],'kbps');
  assert.equal(idle.ceiling,1);
  assert.equal(idle.d,'');
  assert.deepEqual(idle.dots,['298,61']);
  const loss=videoTrace([{t:1000,lossPct:99}],'lossPct');
  assert.equal(loss.ceiling,100);
});

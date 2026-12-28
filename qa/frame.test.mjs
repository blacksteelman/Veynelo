import test from 'node:test';
import assert from 'node:assert/strict';
import {captionArea,dragSegments} from '../public/frame-drag.js';

test('the system owns the frame buttons, including left-side controls and fractional DPI',()=>{
  assert.deepEqual(captionArea(1200,{}),{left:0,right:140,height:34});
  assert.deepEqual(captionArea(1280,{x:0,width:1144.5,height:32.2}),{left:0,right:136,height:33});
  assert.deepEqual(captionArea(825,{x:.25,width:692,height:35.5}),{left:1,right:133,height:36});
  assert.deepEqual(captionArea(900,{x:144,width:756,height:32}),{left:144,right:0,height:32});
  for(const bad of [{height:0},{height:32,x:11,width:2000},{x:0,width:690,height:320},{x:-1,width:700,height:32}]){
    assert.deepEqual(captionArea(800,bad,38),{left:0,right:140,height:38});
  }
});

test('a compact strip leaves the native area and overlapping WebView buttons clickable',()=>{
  const boxes=[{left:68.5,right:104.25},{left:90,right:135.1},{left:252,right:324}];
  assert.deepEqual(dragSegments(324,boxes),[{left:0,width:62},{left:142,width:104}]);
  assert.deepEqual(dragSegments(100,[{left:0,right:100}]),[]);
  assert.deepEqual(dragSegments(740,[{left:0,right:80},{left:85,right:110},{left:610,right:740}]),
    [{left:116,width:488}]);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {displayPlan,contactSize,panLimits,nextMode} from '../public/next/views-plan.js';
import {miniFrame,sanitizePosition} from '../public/next/mini-player.js';

test('screen matrix always contains every source, even at thumbnail sizes',()=>{
  for(const [width,height] of [[320,92],[490,1200],[384,175],[1110,660],[1920,1080],[3840,2160]]){
    for(let n=1;n<100;n++){
      const {columns,rows,strip}=displayPlan(n,width,height);
      assert.ok(columns*rows>=n&&columns<=n&&rows<=n);
      assert.ok((rows-1)*columns<n);
      assert.ok(['bottom','right'].includes(strip));
    }
  }
  assert.deepEqual(displayPlan(2,1700,460),{columns:2,rows:1,strip:'right'});
  assert.deepEqual(displayPlan(2,500,800),{columns:1,rows:2,strip:'bottom'});
  assert.deepEqual(displayPlan(9,1170,710),{columns:3,rows:3,strip:'right'});
  assert.deepEqual(displayPlan(8,0,0),{columns:1,rows:1,strip:'bottom'});
  assert.equal(nextMode('tiled'),'focus');
  assert.equal(nextMode('grid'),'grid');
  assert.equal(nextMode('rail'),'rail');
});

test('inspection clamps to real pixels, without zooming the letterbox',()=>{
  assert.deepEqual(panLimits(720,400,100,100,false,1),{x:0,y:0});
  assert.deepEqual(panLimits(720,400,100,100,false,1.5),{x:0,y:100});
  assert.deepEqual(panLimits(720,400,100,100,true,1.5),{x:180,y:340});
  assert.deepEqual(panLimits(720,400,0,0,true,3),{x:0,y:0});
  assert.deepEqual(panLimits(1280,720,1920,1080,false,3),{x:1280,y:720});
});

test('floating player position normalizes margins and rejects non-numeric preferences',()=>{
  assert.deepEqual(sanitizePosition(),{x:1,y:0});
  assert.deepEqual(sanitizePosition({x:NaN,y:'1'}),{x:1,y:0});
  assert.deepEqual(sanitizePosition({x:-1,y:1.5}),{x:0,y:1});
  assert.deepEqual(sanitizePosition({x:0.4,y:0.15}),{x:0.4,y:0.15});
  assert.deepEqual(miniFrame(840,410,416,240),{left:12,top:10,dx:400,dy:150});
  assert.deepEqual(miniFrame(336,205,332,197),{left:2,top:4,dx:0,dy:0});
  assert.deepEqual(miniFrame(220,220,245,280),{left:0,top:0,dx:0,dy:0});
});

import {clearPlacement} from '../public/next/mini-player.js';
import {programVolume} from '../public/next/screen-preferences.js';

test('drop near a person moves to nearest free edge, if one exists',()=>{
  const frame=miniFrame(1000,810,320,265);
  const avoid=[{left:500,top:300,right:666,bottom:490}];
  assert.deepEqual(clearPlacement(543,271,320,265,frame,avoid),{x:666,y:271});
  assert.deepEqual(clearPlacement(543,271,320,265,frame,[]),{x:543,y:271});
  assert.deepEqual(clearPlacement(510,471,320,265,frame,avoid),{x:510,y:490});
  assert.deepEqual(clearPlacement(510,471,320,265,frame,[{left:0,right:1000,top:0,bottom:810}]),{x:510,y:471});
});

test('own screen volume accepts zero and ignores malformed and unsafe preferences',()=>{
  assert.equal(programVolume('0'),0);
  assert.equal(programVolume(100),100);
  assert.equal(programVolume('26'),26);
  for(const value of [undefined,null,false,-2,{},'NaN',[],120])assert.equal(programVolume(value),80);
});

test('grid bounds the frame to real landscape and portrait inputs',()=>{
  assert.deepEqual(contactSize(1042,812,2,1,[16/9,16/9]),{width:512,height:290});
  assert.deepEqual(contactSize(1042,812,2,1,[16/9,9/16]),{width:512,height:800});
  assert.deepEqual(contactSize(1042,812,2,1,[9/16,9/16]),{width:452,height:800});
  assert.deepEqual(contactSize(1042,812,2,1,[NaN,Infinity]),{width:512,height:290});
});

import {uniqueWindows,describeSource} from '../public/next/capture-review.js';

test('review identifies only reported kinds of capture surface',()=>{
  assert.equal(describeSource({displaySurface:'browser'}),'Вкладка');
  assert.equal(describeSource({displaySurface:'monitor'}),'Экран');
  assert.equal(describeSource({displaySurface:'window'}),'Окно');
  assert.equal(describeSource({displaySurface:'__proto__'}),'Источник');
  assert.equal(describeSource(null),'Источник');
});

test('sound window choice excludes ambiguous or malformed IPC entries',()=>{
  const choices=uniqueWindows([null,{}, {name:'No ID'}, {id:'',name:'Anonymous'}, {id:8,name:'  '},
      {id:1,name:'First title'}, {id:'1',name:'Duplicate title'},
      {id:2,name:'  Редактор звука  '}, {id:'window:3',name:'<b>Test</b>'}]);
  assert.deepEqual([...choices],[['2','Редактор звука'],['window:3','<b>Test</b>']]);
  assert.equal(uniqueWindows({}).size,0);
});

import {initialRoomView,ROOM_VIEW_MODES,viewFor} from '../public/room-views.js';

test('the circle is the unchosen view, independent of the old introduction flag',()=>{
  for(const flag of ['1','',null])for(const view of [...ROOM_VIEW_MODES,null,'newer'])for(const compact of ['0','1']){
    const data={'voxora-room-view':view,'voxora-compact-room':compact,'voxora-field-intro':flag};
    const storage={getItem:k=>data[k],setItem:(k,v)=>data[k]=v};
    const result=ROOM_VIEW_MODES.includes(view)?view:compact==='1'?'compact':'field';
    assert.equal(initialRoomView(storage),result);
    assert.equal(initialRoomView(storage),result);
    assert.equal(data['voxora-room-view'],view||result);
    assert.equal(data['voxora-field-intro'],'1');
    assert.equal(viewFor({studio:'stage'},'studio',ROOM_VIEW_MODES,result),'stage');
    assert.equal(viewFor({studio:'stage'},'other',ROOM_VIEW_MODES,result),result);
  }
});

test('read-only preferences preserve an explicit view even if setting the legacy flag throws',()=>{
  assert.equal(initialRoomView({getItem:k=>k==='voxora-room-view'?'stage':null,setItem:()=>{throw Error('quota')}}),'stage');
  assert.equal(initialRoomView(null),'field');
});

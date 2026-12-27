import test from 'node:test';
import assert from 'node:assert/strict';
import {optionWriter,timedInvitation} from '../public/next/room-admin.js';
import {filterRoomDirectory,inlineEntry} from '../public/next/directory.js';

test('Options run serially and a new session is independent of a late response',async()=>{
  const state={phase:'room',roomId:'a',selfId:'one',roomOwnerId:'one'};
  const requests=[],ack=[],notices=[];
  const write=optionWriter({state,auth:()=>({peerId:state.selfId}),apply:r=>ack.push(r.topic),
    api:(_path,{peerId,topic})=>new Promise(done=>requests.push(()=>done({room:{ownerPeerId:peerId,topic}}))),
    notify:msg=>notices.push(msg)});
  const first=write({topic:'1'},'one');
  const second=write({topic:'2'},'two');
  await Promise.resolve();
  assert.equal(requests.length,1);
  requests[0]();assert.equal(await first,true);
  assert.equal(requests.length,2);
  Object.assign(state,{roomId:'b',selfId:'two',roomOwnerId:'two'});
  const third=write({topic:'3'},'three');
  await Promise.resolve();
  requests[2]();assert.equal(await third,true);
  requests[1]();assert.equal(await second,false);
  assert.deepEqual(ack,['1','3']);assert.deepEqual(notices,['one','three']);
  state.roomOwnerId='guest';
  assert.equal(await write({topic:'4'},'bad'),false);
  assert.equal(requests.length,3);
});
test('Rejected room settings and disabled controls recover after an IO error',async()=>{
  const state={phase:'room',roomId:'a',selfId:'one',roomOwnerId:'one'};
  let reverted=0,seen=0;
  const btn={setAttribute(){},removeAttribute(){},disabled:false};
  const write=optionWriter({state,auth:()=>({}),apply:()=>{},notify:()=>{},api:async()=>{
    if(++seen===1)throw Error('offline');
    return {room:{ownerPeerId:'one',listenOnly:false}};
  }});
  for(let i=0;i<2;i++){
    const result=write({listenOnly:true},'',{button:btn,rollback:()=>reverted++});
    assert.equal(btn.disabled,true);
    assert.equal(await result,false);
    assert.equal(btn.disabled,false);
  }
  assert.equal(reverted,2);
});
test('Invitation contract accepts only local v17 invitation paths',()=>{
  const base='https://server.example',made={ok:true,expiresAt:4102444800000,path:'/i/'+'a'.repeat(24)};
  assert.equal(timedInvitation(made,base),base+made.path);
  for(const path of ['//other.example','/i/','data:text/plain,a','https://server.example/test'])
    assert.throws(()=>timedInvitation({...made,path},base));
});
test('Directory respects privacy even if a protected record contains stale people',()=>{
  const isPrivate={id:'a',title:'Зал',active:true,protected:true,people:[{name:'Павел'}]};
  const open={id:'b',title:'Вечерняя',topic:'Елка',active:true,people:[{name:'Алёна',activity:{name:'test',enabled:true}}]};
  const list=[isPrivate,open];
  for(const q of ['тест','павел'])assert.equal(filterRoomDirectory(list,q).length,0);
  assert.deepEqual(filterRoomDirectory(list,'teSt Алена ёлка'),[open]);
  assert.deepEqual(filterRoomDirectory(list,'','saved',new Set(['a'])),[isPrivate]);
});

test('current seat totals come from the active call, never from a stale directory',()=>{
  const room={id:'a',title:'<Гости>',maxParticipants:12,participants:0,closed:false};
  const state={phase:'room',roomId:'a',roomClosed:true,participants:new Set(['a','b','c'])};
  const markup=inlineEntry(room,state);
  assert.match(markup,/3\/12/);
  assert.match(markup,/Вход закрыт/);
  assert.match(markup,/aria-current="location"/);
  assert.doesNotMatch(markup,/<Гости>/);
  assert.doesNotMatch(markup,/ disabled/);
  assert.match(inlineEntry({...room,id:'b',participants:12},state),/ disabled/);
  assert.match(inlineEntry({...room,id:'b',protected:true},state),/По паролю/);
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeContacts, selectContact} from '../public/next/contact-index.js';
const fresh=()=>({
  view:{
    account:{id:'a'},
    incoming:[{id:'d',name:'Денис'}],outgoing:[{id:'w',name:'Вера'}],
    friends:[{id:'1',name:'Андрей',online:true},{id:'5',name:'Андрей'},
      {id:'2',name:'Ирина Чернышёва',room:{title:'У клуба'},card:{status:{text:'Буду вечером'}}},
      {id:'3',name:'лев',activity:{name:'Шахматы'}}],
    groups:[{id:'1',name:'Редакция',members:[{id:'a',name:'Толя'},{id:'5',name:'Андрей'}]}]
  },
  pins:new Set(['5']),watch:new Set(['1']),unread:new Set(['g:1','2']),statusLine:x=>x.online?'В сети':''
});
const rows=(...args)=>[...makeContacts(...args).values()].flat();
const keys=(...args)=>rows(...args).map(x=>x.key);
test('Cyrillic search combines room, status, activity and name without changing the account response',()=>{
  const state=fresh();
  const view=structuredClone(state.view);
  assert.deepEqual(keys(state,'all',' ЧЕРНЫШЕВА    клуба  вечером'),['person-2']);
  assert.deepEqual(keys(state,'all','Черныше\u0308ва'),['person-2']);
  assert.deepEqual(keys(state,'all','Шахм лев'),['person-3']);
  assert.deepEqual(keys(state,'groups','андрей'),['group-1']);
  assert.deepEqual(keys(state,'groups','Толя'),[]);
  assert.deepEqual(state.view,view);
});
test('Contact identifiers separate two matching names, a DM and a group with same id',()=>{
  const state=fresh();
  assert.deepEqual(keys(state),['accept-d','sent-w','person-5','person-2','person-1','person-3','group-1']);
  assert.deepEqual(keys(state,'all','',true),['accept-d','person-2','group-1']);
  assert.deepEqual(keys(state,'online'),['person-2','person-1']);
  const [pin,watch,group]=rows(state,'all','Андрей');
  assert.ok(pin.pin&&!pin.watch&&watch.watch&&!watch.pin&&!watch.newItem&&group.newItem);
});
test('Keyboard movement follows the filtered list and clamps at both ends',()=>{
  const r=rows(fresh(),'online');
  for(const [k,d,next] of [['',1,'person-2'],['person-1','Home','person-2'],['person-2',-1,'person-2'],
    ['person-1',1,'person-1'],['person-2','End','person-1'],['person-1',-1,'person-2']])
    assert.equal(selectContact(r,k,d),next);
  assert.equal(selectContact([],'person-1','End'),'');
});

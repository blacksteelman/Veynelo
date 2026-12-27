import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createSettingsBackup,parseSettingsBackup,applySettingsBackup,createSettingsTransfer} from '../public/settings-transfer.js';
import {normalizeDesign} from '../public/design.js';
import {rankPreference} from '../public/next/settings-search.js';
import {motionLabels} from '../public/next/move.js';

function storage(keys={}) {
  const db=new Map(Object.entries(keys));
  return {get length(){return db.size;},key:i=>[...db.keys()][i],
    getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v),removeItem:k=>db.delete(k),snapshot:()=>Object.fromEntries(db)};
}
test('legacy motion setting, new modes and invalid options',()=>{
  assert.equal(normalizeDesign({motion:false}).motionMode,'disabled');
  assert.equal(normalizeDesign({motion:true}).motionMode,'balanced');
  for(const mode of Object.keys(motionLabels)){
    const v=normalizeDesign({motionMode:mode});
    assert.equal(v.motion,mode!=='disabled');
    assert.equal(normalizeDesign(v).motionMode,mode);
  }
  assert.equal(normalizeDesign({motionMode:'x'}).motionMode,'balanced');
});
test('search finds aliases, Cyrillic word forms and two-word queries',()=>{
  for(const [q,a,b] of [
    ['микрофон шум','Шумоподавление','микрофон'],
    ['экспорт настроек','Экспорт','Сохранить настройки'],
    ['Режимы','Режим',''],['темная','Тёмная тема',''],
    ['PTT','Говорить по нажатию','ptt'],['динамики','Наушники','динамики']
  ])assert.ok(rankPreference(q,a,b)>0,q);
  assert.equal(rankPreference('***','x',''),-1);
  assert.equal(rankPreference('фрукты','Голос','микрофон'),-1);
});
test('portable settings exclude session, devices, location and unsent messages by default',()=>{
  const db=storage({
    'voxora-name':'Алиса','voxora-voice-input':'75','voxora-voice-output':'105','voxora-noise':'1','voxora-member-key':'private',
    'voxora-room-drafts':'{"room":"note"}','voxora-direct-output':'private','voxora-server':'private',
    'voxora-design-v1':JSON.stringify({surface:'neon',motionMode:'minimal',apiKey:'private'}),
    'veynelo-mix-home':'0','voxora-connection-mode':'relay','voxora-latency-mode':'low'
  });
  const backup=createSettingsBackup(db,'17.0.41','');
  assert.ok(!JSON.stringify(backup).includes('private'));
  assert.equal(Object.keys(backup.data).length,7);
  assert.ok(!('voxora-room-drafts' in backup.data));
  const explicit=createSettingsBackup(db,'17.0.41','',{includeDrafts:true});
  assert.equal(parseSettingsBackup(JSON.stringify(explicit)).data['voxora-room-drafts'],'{"room":"note"}');
});
test('old backups remain readable, unknown keys and invalid colour values do not reach state',()=>{
  const v=parseSettingsBackup(JSON.stringify({voxoraSettings:1,data:{
    'voxora-member-key':'wrong','voxora-voice-input':'oops','voxora-design-v1':'{"color":"url(bad)","motion":false,"surface":"midnight"}','voxora-room-view':'field'
  }}));
  assert.equal(Object.keys(v.data).length,2);
  const design=JSON.parse(v.data['voxora-design-v1']);
  assert.equal(design.motionMode,'disabled');assert.equal(design.surface,'midnight');assert.ok(!JSON.stringify(v.data).includes('url('));
});
test('failed avatar persistence restores all previous preferences including new keys',async()=>{
  const db=storage({'voxora-echo':'0'});
  await assert.rejects(applySettingsBackup(db,{data:{'voxora-echo':'1','voxora-ptt':'1'},avatar:'data:image/png;base64,eA=='},
    async()=>{throw new Error('test quota');}),/quota/);
  assert.deepEqual(db.snapshot(),{'voxora-echo':'0'});
});
test('import cannot replace settings when a call started while the user selected a file',async()=>{
  let active=false,warning='';
  const transfer=createSettingsTransfer({blocked:()=>active,toast:s=>warning=s});
  const file={size:93,text:async()=>{active=true;return JSON.stringify({voxoraSettings:1,data:{'voxora-ptt':'0'}});}};
  assert.equal(await transfer.importSettings(file,{ask:false}),-1);
  assert.ok(warning.includes('разговор'));
});

import {readAvatar} from '../public/avatar-storage.js';
test('legacy avatar is only removed after the media transaction succeeds',async()=>{
  const png='data:image/png;base64,ABCD';
  const jpg='data:image/jpeg;base64,1234';
  const fresh=()=>({value:png,getItem(){return this.value;},removeItem(){this.value=null;}});
  const store=fresh();
  await assert.rejects(readAvatar(store,async()=>{throw new Error('blocked');}));
  assert.equal(store.value,png);
  await assert.rejects(readAvatar(store,async data=>{if(data)throw new Error('quota');}));
  assert.equal(store.value,png);
  let moved;
  assert.equal(await readAvatar(store,async data=>{
    if(data){assert.equal(store.value,png);moved=data;}
  }),png);
  assert.equal(store.value,null);
  assert.equal(moved,png);
  const concurrent=fresh();
  assert.equal(await readAvatar(concurrent,async data=>{if(data)concurrent.value=jpg;}),png);
  assert.equal(concurrent.value,jpg);
  assert.equal(await readAvatar(fresh(),async()=>''),'');
  assert.equal(await readAvatar(fresh(),async()=>jpg),jpg);
});

import {dialFraction,unwrapDelta,dialControl} from '../public/next/dials.js';
test('mixer keeps native range, maps to 270° extent and unwraps the 180° seam',()=>{
  assert.equal(dialFraction(1),0);
  assert.equal(dialFraction(50.5),.5);
  assert.equal(dialFraction(180),1);
  assert.equal(dialFraction(NaN),0);
  const deg=Math.PI/180;
  assert.ok(Math.abs(unwrapDelta(-179*deg,179*deg)-2*deg)<1e-5);
  assert.ok(Math.abs(unwrapDelta(179*deg,-179*deg)+2*deg)<1e-5);
  assert.match(dialControl('vnInput','Голос','mic'),/type="range".*min="1" max="100"/);
});
test('control format is portable but never imports an unknown setting',()=>{
  const restored=parseSettingsBackup(JSON.stringify({voxoraSettings:1,data:{
    'veynelo-mix-linear':'1','veynelo-mix-call':'0','veynelo-mix-home':'wrong','veynelo-mix-other':'1'
  }}));
  assert.deepEqual(restored.data,{'veynelo-mix-linear':'1','veynelo-mix-call':'0'});
});

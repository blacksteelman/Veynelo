import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceDraft,beginFlight,followingDraft,followingKey} from '../public/next/send-ahead.js';
import {createMailbox} from '../public/next/mailbox.js';

const key='channel:general',name='voxora-channel-drafts';
const first='Встречаемся завтра?',second='  В 18:30\nу студии  ';
const pair=()=>({[key]:first,[followingKey(key)]:second});

test('no automatic submit on typing or reopen. Only the exact confirmed draft can advance once',()=>{
  const open={id:key},again={id:key};
  const f=beginFlight(key,open,first);
  assert.equal(f.consume(open,second),false);
  assert.equal(f.arm(open,'   '),false);
  assert.equal(f.arm(open,'a'.repeat(1001)),false);
  assert.equal(f.arm(again,second),false);
  for(const args of [[open,second+'!'],[again,second]]) {
    assert.ok(f.arm(open,second));
    assert.equal(f.consume(...args),false);
    assert.equal(f.consume(open,second),false);
  }
  f.arm(open,second);
  f.cancel();
  assert.equal(f.queued,false);
  assert.ok(f.arm(open,second));
  assert.equal(f.consume(open,second),true);
  assert.equal(f.consume(open,second),false);
});

test('promote the next draft atomically and preserve other windows and owners',()=>{
  const backing=new Map();
  const storage={getItem:k=>backing.get(k)??null,setItem:(k,v)=>backing.set(k,v),removeItem:k=>backing.delete(k)};
  const mb=createMailbox(storage);
  mb.select('account-a');
  const a=mb.current;
  const drafts=pair();
  const other='group:second';
  a.write(name,{...drafts,[other]:'Другая беседа'});
  mb.select('account-b');
  const b=mb.current;
  assert.deepEqual(b.read(name,{}),{});
  b.write(name,{[key]:'Другая запись'});
  const result=advanceDraft(a,name,drafts,key,first);
  assert.ok(result.ok);
  assert.equal(result.value,second);
  assert.equal(followingDraft(drafts,key),'');
  assert.equal(drafts[key],second);
  assert.deepEqual(a.read(name,{}),{[key]:second,[other]:'Другая беседа'});
  assert.deepEqual(b.read(name,{}),{[key]:'Другая запись'});
});

test('a late acknowledgement never erases a newer draft. An occupied slot cannot auto-send',()=>{
  for(const k of [key,followingKey(key)]){
    const newer={...pair(),[k]:'Изменено'};
    const store={read:()=>({...newer}),write:()=>assert.fail('stale write')};
    const drafts=pair();
    assert.equal(advanceDraft(store,name,drafts,key,first).reason,'conflict');
    assert.deepEqual(drafts,pair());
  }
  const drafts=pair();
  const result=advanceDraft({read:pair,write:()=>false},name,drafts,key,first);
  assert.equal(result.ok,false);
  assert.equal(result.reason,'storage');
  assert.equal(drafts[key],second);
});

test('recovery is local text only. Malformed stored content never becomes an instruction',()=>{
  for(const bad of [null,true,{},['x'],'z'.repeat(1001)])assert.equal(followingDraft({[followingKey(key)]:bad},key),'');
  const two={[followingKey(key)]:'<i onclick="x">сохранить</i>'};
  assert.equal(followingDraft(two,key),two[followingKey(key)]);
  const source=structuredClone(two);
  const result=advanceDraft({read:()=>source,write:()=>true},name,two,key,'');
  assert.equal(result.value,two[key]);
  assert.equal(Object.keys(two).length,1);
});

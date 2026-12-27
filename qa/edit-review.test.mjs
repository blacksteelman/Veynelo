import {test} from 'node:test';
import assert from 'node:assert/strict';
import {beforeEdit, editState} from '../public/next/edit-review.js';
import {verificationFailed} from '../public/next/delivery.js';

const original={id:'a',text:'Запись',at:2100};
test('Only a change in editable content requires a choice',()=>{
  assert.equal(editState(original,{...original,editedAt:2400,pinned:true,reactions:['🫶']}),'');
  assert.equal(editState(original,{...original,text:'Запись завтра'}),'changed');
  assert.equal(editState(original,null),'missing');
  assert.equal(editState(null,original),'');
  assert.equal(editState(original,{...original,id:'b'}),'missing');
});
test('Read by ID on a narrow authorized page and retry once across a timestamp tie',async()=>{
  const calls=[];
  const changed={...original,text:'Другая дата'};
  const found=await beforeEdit(original,async cursor=>{
    calls.push(cursor);
    if(calls.length===1)return {messages:[{...original,id:'c'}],more:true};
    return {messages:[changed,{...original,id:'c'}],more:true};
  });
  assert.equal(found,changed);
  assert.deepEqual(calls,['?before=2101&limit=6','?before=2101&limit=100']);
  assert.equal(await beforeEdit(original,async()=>({messages:[],more:false})),null);
  assert.equal(await beforeEdit(original,async()=>({messages:[{...original,id:'c',at:2050}],more:true})),null);
});
test('An outage or insufficient evidence cannot turn into a write or a deletion',async()=>{
  const responses=[null,{}, {messages:[]}, {messages:[{...original,at:2345}],more:false},
    {messages:[{...original,id:'b'}],more:true}, {messages:[null],more:true},
    {messages:[{id:'a',at:2100}]}];
  for(const reply of responses)await assert.rejects(beforeEdit(original,async()=>reply),{message:verificationFailed});
  await assert.rejects(beforeEdit(original,async()=>{throw new Error('offline');}),{message:verificationFailed});
});

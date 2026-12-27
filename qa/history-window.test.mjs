import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createDeliveryOrder} from '../public/next/delivery.js';
import {previousPage,historyCursor,readingTarget,recoverWindow,assertProgress} from '../public/next/history-window.js';

const msg=(n,t=n)=>({id:'m'+n,at:t,text:'сообщение '+n,editedAt:0});
const history=length=>Array.from({length},(_,i)=>msg(i+1));

test('Late edits and receipts cannot override later revisions or a deletion',()=>{
  const current={...msg(2),editedAt:123,edits:3};
  const guard=createDeliveryOrder(3);
  assert.equal(guard.accepts({...current,editedAt:122},current),false);
  assert.equal(guard.accepts({...current,edits:2},current),false);
  assert.equal(guard.accepts({...current,reactions:[{emoji:'⚡'}]},current),true);
  assert.equal(guard.accepts(msg(1),current),false);
  guard.hide('m2');
  guard.hide('m1');
  guard.hide('m1');
  guard.hide('m3');
  assert.equal(guard.accepts({...current,editedAt:125}),false);
  assert.equal(guard.accepts({}),false);
  guard.hide('m4');
  assert.equal(guard.accepts(current),true);
  assert.equal(guard.accepts(msg(3)),false);
  guard.clear();
  assert.equal(guard.accepts(msg(3)),true);
});

test('The older cursor includes the shared millisecond, capped at the server page size',()=>{
  assert.equal(previousPage([msg(1,102),msg(2,102),msg(3,103)]),'?before=103&limit=52');
  assert.equal(previousPage(history(60).map(m=>({...m,at:201}))),'?before=202&limit=100');
  assert.equal(historyCursor(0),'');
  assert.equal(historyCursor(Infinity),'');
  assert.throws(()=>assertProgress({messages:[msg(101)],more:true},101));
  assertProgress({messages:[],more:false},111);
});

test('Reconnection reads as far as the viewport or the oldest open context and never fills in unconfirmed gaps', async()=>{
  const older=history(325);
  assert.equal(readingTarget(older,{}),null);
  assert.equal(readingTarget(older,{anchor:'m141',thread:'m211',editing:'m190',replyTo:'m128'}),118);
  const data=history(326);
  data.splice(139,1);
  data[137]={...data[137],editedAt:340,text:'обновлено'};
  const tail={messages:data.slice(-100),more:true,readAt:324};
  const calls=[];
  const read=async cursor=>{
    const before=Number(new URLSearchParams(cursor).get('before'));
    calls.push(before);
    const page=data.filter(m=>m.at<before);
    return {messages:page.slice(-100),more:page.length>100};
  };
  const result=await recoverWindow(tail,{target:()=>121,read});
  assert.deepEqual(calls,[228,128]);
  assert.equal(result.readAt,324);
  assert.equal(result.more,true);
  assert.equal(result.messages.length,298);
  assert.deepEqual(result.messages,data.slice(-298));
  const end=await recoverWindow(tail,{target:()=>null,read});
  assert.deepEqual(end,tail);
  assert.equal(calls.length,2);
});

test('Tied timestamps survive a boundary, and deletions in a later page replace the previous copy',async()=>{
  const tail={messages:[msg(3,3),msg(4),msg(5)],more:true};
  const chunk=await recoverWindow(tail,{target:()=>1,read:async()=>({messages:[msg(1),msg(2,3),msg(3)],more:false})});
  assert.deepEqual(chunk.messages.map(m=>m.id),['m1','m2','m3','m4','m5']);
  const deleted=await recoverWindow(tail,{target:()=>1,read:async()=>({messages:[msg(1),msg(2)],more:false})});
  assert.deepEqual(deleted.messages.map(m=>m.id),['m1','m2','m4','m5']);
});

test('Stop pagination after a switch or a jump to latest. Reject cursors that cannot advance',async()=>{
  const tail={messages:[msg(340)],more:true};
  const controller=new AbortController();
  const request={target:()=>1,read:async()=>tail};
  await assert.rejects(recoverWindow(tail,request),/границу/);
  await assert.rejects(recoverWindow(tail,{...request,signal:controller.signal,read:async()=>{
    controller.abort();
    return {messages:[msg(330)],more:true};
  }}),{name:'AbortError'});
  let pages=0;
  const result=await recoverWindow(tail,{target:()=>pages?null:1,read:async()=>{
    pages++;
    return {messages:[msg(330),msg(340)],more:true};
  }});
  assert.equal(pages,1);
  assert.equal(result.more,true);
});

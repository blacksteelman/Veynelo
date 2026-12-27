import test from 'node:test';
import assert from 'node:assert/strict';
import {createPresenceClient} from '../public/next/presence-client.js';
import {normalizeQuery,visibleRecords} from '../public/next/roster-search.js';
test('presence search keeps disabled activities and offline statuses out of online results',()=>{
  const rows=[{name:'Алёна',status:'online',activity:{enabled:false,name:'шахматы'}},
    {name:'Ира',status:'offline',activity:{enabled:true,name:'шахматы'}},
    {name:'Семён',status:'away',room:{title:'Вечерняя сцена'}}];
  assert.deepEqual(visibleRecords(rows,'online',normalizeQuery(' алЕна ')),rows.slice(0,1));
  assert.deepEqual(visibleRecords(rows,'online','шахматы'),[]);
  assert.deepEqual(visibleRecords(rows,'all','шахматы'),[rows[1]]);
  assert.deepEqual(visibleRecords(rows,'online','сцена'),[rows[2]]);
});
function storage(){
  const memory=new Map();
  return {setItem:(k,v)=>memory.set(k,v),getItem:k=>memory.get(k)??null,removeItem:k=>memory.delete(k)};
}
function service(mock){
  global.localStorage=storage();global.sessionStorage=storage();
  const calls=[];
  global.fetch=async(path,{body})=>{
    assert.equal(path,'/api/presence');
    const kind=body?JSON.parse(body).action||'heartbeat':'get';
    calls.push(kind);
    const status=await mock?.(kind)||200;
    return Response.json(kind==='create'?{id:'test',token:'test'}:{people:[]},{status});
  };
  const client=createPresenceClient({state:{name:'Тест',phase:'lobby'},notify(){},read:()=>false,inputAge:()=>0,render(){}});
  return {calls,client};
}
test('closed panel makes no discovery requests when opted out, failed hide only retries removal',async()=>{
  let fail=true;
  const {calls,client}=service(kind=>kind==='hide'&&fail?503:200);
  await client.refresh();
  assert.deepEqual(calls,[]);
  await client.toggle();
  assert.equal(client.info().enabled,true);
  await client.toggle();
  assert.equal(client.info().enabled,false);
  assert.equal(client.info().removing,true);
  assert.equal(localStorage.getItem('voxora-presence-visible'),'0');
  fail=false;
  await client.refresh();
  await client.refresh();
  assert.equal(client.info().removing,false);
  assert.deepEqual(calls,['create','heartbeat','hide','hide']);
});
test('hide waits for an inflight status and a stale response cannot publish again',async()=>{
  const gate=Promise.withResolvers();
  let block=false;
  const {calls,client}=service(kind=>block&&kind==='heartbeat'?gate.promise:200);
  await client.toggle();block=true;
  const heartbeat=client.refresh();
  const hide=client.toggle();
  void client.refresh(false);
  gate.resolve(200);
  await Promise.all([hide,heartbeat]);
  assert.equal(client.info().enabled,false);
  assert.equal(calls.at(-1),'hide');
  assert.equal(calls.filter(k=>k==='hide').length,1);
});
test('failed activation rolls back a newly created session',async()=>{
  const {calls,client}=service(kind=>kind==='heartbeat'?503:200);
  await client.toggle();
  assert.equal(client.info().enabled,false);
  assert.equal(client.info().self,undefined);
  assert.deepEqual(calls,['create','heartbeat','hide']);
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createMailbox} from '../public/next/mailbox.js';
import {readPosition,recordRead,unreadBoundary} from '../public/next/read-position.js';

const item=(i,at=i)=>({at,id:'msg-'+i,text:'Не сохранять',files:[{name:'Заметка'}]});
function storage(){
  const table=new Map();
  return {getItem:k=>table.get(k)??null,setItem:(k,v)=>table.set(k,v),
    removeItem:k=>table.delete(k),table};
}
test('An unread divider follows the exact ID among tied millisecond timestamps',()=>{
  const messages=[item(1),item(2,1),item(3,1),item(4),item(5)];
  const open=unreadBoundary(messages,item(1),null,m=>m.id!=='msg-2');
  assert.deepEqual(open,{first:'msg-3',count:3,anchor:null});
  assert.equal(unreadBoundary(messages,null,null,()=>true),null);
  assert.equal(unreadBoundary(messages,item(5),null,()=>true),null);
  assert.deepEqual(unreadBoundary(messages,{id:'',at:1},null,()=>true),{first:'msg-4',count:2,anchor:null});
  assert.equal(unreadBoundary([item(50),item(51)],item(2),null,()=>true),null);
});

test('A remote tail separated by a gap cannot produce a fake unread total',()=>{
  const rows=[item(1),item(2),item(3),item(500),item(501)];
  const gap={from:4,until:500};
  assert.deepEqual(unreadBoundary(rows,item(2),gap,()=>true),{first:'msg-3',count:0,anchor:null});
  assert.deepEqual(unreadBoundary(rows,item(3),gap,()=>true),{first:null,count:0,anchor:'msg-3'});
  assert.deepEqual(unreadBoundary(rows,item(500),gap,()=>true),{first:'msg-501',count:1,anchor:null});
});

test('Reading cursors are monotone, bounded, account-specific and exclude the message payload',()=>{
  const db=storage(),boxes=createMailbox(db);
  const key='dm:unit';
  assert.equal(recordRead(boxes.current,key,item(1)),false);
  boxes.select('a');
  assert.equal(recordRead(boxes.current,key,item(5)),true);
  assert.equal(recordRead(boxes.current,key,item(1)),false);
  assert.equal(recordRead(boxes.current,key,item(5)),false);
  assert.deepEqual(readPosition(boxes.current,key),{at:5,id:'msg-5'});
  for(const value of db.table.values())assert.doesNotMatch(value,/сохранять|Заметка|files/);
  boxes.select('');
  assert.equal(readPosition(boxes.current,key),null);
  boxes.select('b');
  assert.equal(readPosition(boxes.current,key),null);
  assert.equal(recordRead(boxes.current,key,item(10)),true);
  boxes.select('a');
  assert.deepEqual(readPosition(boxes.current,key),{at:5,id:'msg-5'});
  for(let i=0;i<258;i++)recordRead(boxes.current,'group:'+i,item(i+6));
  assert.equal(readPosition(boxes.current,key),null);
  assert.deepEqual(readPosition(boxes.current,'group:257'),{at:263,id:'msg-263'});
  assert.deepEqual(readPosition(boxes.current,'channel:old',42),{at:42,id:''});
});

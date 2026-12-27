import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ordered,mergeHistory,prepareAttempt,findConfirmation,canVerify,uncertain} from '../public/next/delivery.js';
import {createAuthors} from '../public/next/authors.js';
import {reconnectDelay} from '../public/next/reconnect.js';
import {safeUrl,safeImageUrl,filesMarkup,firstPreviewLink} from '../public/chat-files.js';

const message = (id,at,extra = {}) => ({id,at,text:'Привет',peerId:'mine',...extra});
const own = item => item.peerId === 'mine';
test('history, duplicate acknowledgements, late edit, stable equal times and file-only', () => {
  const rows = ordered([message('a',10),message('b',12),message('c',11),message('d',12),
    message('a',10,{editedAt:14,text:'Изменено'}),message('a',10),
    message('e',13,{text:'',files:[{id:'f'}]}),message('invalid',16,{text:''})]);
  assert.deepEqual(rows.map(m=>m.id), ['a','c','b','d','e']);
  assert.equal(rows[0].text,'Изменено');
  assert.equal(ordered(rows,2)[0].id,'d');
});
test('a new server snapshot cannot resurrect an SSE deletion or erase an arriving message', () => {
  const retained = [message('a',1),message('b',2),message('c',3)];
  const page = [message('b',2),message('c',3)];
  const events = new Map([['b',{message:null}],['c',{message:message('c',3,{text:'Исправлено'})}],['d',{message:message('d',4),insert:true}]]);
  const result = mergeHistory(retained,page,{more:true,changes:events});
  assert.equal(result[1].text,'Исправлено');
  assert.deepEqual(result.map(m => m.id),['a','c','d']);
  assert.deepEqual(mergeHistory(retained,[message('e',50)],{more:true}).map(m=>m.id),['e']);
});
test('uncertain send matches owner, time, text, reply and attachment, never a previous twin', () => {
  const fields = {files:['img'],replyToId:'origin',text:'Привет'};
  const sent = {files:[{id:'img'}],replyTo:{id:'origin'}};
  const past = [message('a',14,sent),message('b',14,sent)];
  const attempt = prepareAttempt(fields,past);
  const wrong = [...past,message('c',12,sent),message('d',15,{...sent,peerId:'other'}),message('e',16,{...sent,replyTo:null}),message('f',17,{...sent,files:[]})];
  assert.equal(findConfirmation(attempt,wrong,own),undefined);
  assert.equal(findConfirmation(attempt,[...wrong,message('g',14,sent)],own).id,'g');
  assert.equal(canVerify(attempt,wrong,true),true);
  assert.equal(canVerify(attempt,wrong.slice(3),true),false);
  assert.ok(uncertain({status:502}) && uncertain(new TypeError()) && !uncertain({status:403}));
});
test('a matching alias cannot grant authority and stale account lookups do not bleed across logins', async () => {
  const lookups = new Map();
  const authors = createAuthors(id=>new Promise(resolve=>lookups.set(id,resolve)),()=>{});
  authors.update({name:'Алёна',id:'self'});
  authors.scan([{name:'Алёна',peerId:'phone'},{name:'Алёна',peerId:'stranger'}],'pc');
  lookups.get('stranger')({account:{id:'other'}});
  lookups.get('phone')({account:{id:'self'}});
  await Promise.resolve();
  assert.equal(authors.has('phone'),true);
  assert.equal(authors.has('stranger'),false);
  authors.scan([{name:'Алёна',peerId:'tablet'}],'pc');
  authors.update(null);
  lookups.get('tablet')({account:{id:'self'}});
  await Promise.resolve();
  assert.equal(authors.has('phone')||authors.has('tablet'),false);
});
test('recoveries start quickly with a bounded retry delay', () => {
  assert.equal(reconnectDelay(0,()=>.5),600);
  assert.equal(reconnectDelay(1,()=>.5),1200);
  assert.ok(reconnectDelay(1e5,()=>1)<=30000);
});
test('only first-party media URLs, escaped names, exact IDs and network-safe preview candidates', () => {
  const id='98dc173a-1835-4564-9634-5d9b8ba45cf6';
  const prefix='/api/files/'+id+'/';
  const file={id,name:'<i>Имя</i>',url:prefix+'file',type:'text/plain'};
  assert.equal(safeUrl(file),file.url);
  assert.match(filesMarkup([file]),/&lt;i&gt;/);
  assert.equal(safeUrl({...file,id:'wrong'}),'');
  for(const token of ['..','%2e%2e','?download=0','%2F','%00','#x','nested/file']) {
    assert.equal(safeUrl({...file,url:prefix+token}),'');
  }
  assert.equal(safeImageUrl('/api/channels/file/'+id+'.png'),'/api/channels/file/'+id+'.png');
  for (const url of ['javascript:alert(1)','//host.invalid','data:image/svg+xml,ABC','https://example.invalid/']) {
    assert.equal(safeImageUrl(url),'');
  }
  globalThis.location={origin:'https://example.invalid'};
  try {
    for(const url of ['https://127.0.0.1/a','http://localhost','https://[::1]','https://person@example.org/','https://example.invalid/upload'])assert.equal(firstPreviewLink(url),'');
    assert.equal(firstPreviewLink('Текст https://example.org/a'),'https://example.org/a');
  } finally { delete globalThis.location; }
});

test('per-message account ID overrides device mapping after switching accounts',async()=>{
  let calls=0;
  const authors=createAuthors(async()=>{calls++;},()=>{});
  authors.update({id:'old',name:'Алёна'});
  const first={accountId:'old',name:'Алёна',peerId:'desk'};
  const next={...first,accountId:'new',peerId:'phone'};
  authors.scan([first,next],'phone',true);
  assert.equal(calls,0);
  assert.equal(authors.mine(first,'phone'),true);
  assert.equal(authors.mine(next,'phone'),false);
  authors.update({id:'new',name:'Алёна'});
  assert.equal(authors.mine(first,'desk'),false);
  assert.equal(authors.mine(next,'desk'),true);
  assert.equal(authors.mine({peerId:'desk'},'desk'),true);
});

import {postHeaders,operationId} from '../public/next/delivery.js';
const op=(where,body,attempt)=>postHeaders(where,body,attempt)['X-Veynelo-Operation'];
const v4=/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i;
test('only message submission carries a UUID, stable for the same attempt and exact bytes',()=>{
  const record=prepareAttempt({text:'Сообщение'},[]);
  const where='/api/channels/general/send';
  const first=op(where,'one',record);
  assert.match(first,v4);
  assert.equal(op(where,'one',record),first);
  assert.notEqual(op(where,'ONE',record),first);
  assert.notEqual(op(where,'one',prepareAttempt({text:'Сообщение'},[])),first);
  for(const path of ['/api/chat/send','/api/dm/user/send','/api/group/room/send']){
    assert.match(op(path,'message',record),v4);
    assert.notEqual(op(path,'message',record),first);
  }
  for(const path of ['/api/group/user/edit','/api/chat/delete','/api/chat/typing','/api/rooms/send','/api/dm/p/send/extra','https://other.invalid/api/chat/send']){
    assert.equal(op(path,'message',record),undefined);
  }
  assert.equal(op(where,'message',undefined),undefined);
  assert.equal(op(where,'message',prepareAttempt({messageId:'edited',text:'Сообщение'},[])),undefined);
  assert.equal(JSON.stringify(record).includes('X-Veynelo-Operation'),false);
});
test('UUID uses Web Crypto with a compatibility path for HTTP and is optional without it',()=>{
  assert.match(operationId({getRandomValues:b=>globalThis.crypto.getRandomValues(b)}),v4);
  assert.equal(operationId({}),'');
  assert.equal(operationId(null),'');
});

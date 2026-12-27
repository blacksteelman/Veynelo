import test from 'node:test';
import assert from 'node:assert/strict';
import {maskedWhile,safeNotice,filterNotices} from '../public/next/notices.js';
import {pruneHistory,groupByDay} from '../public/notify-center.js';

test('screen sharing hides message fields without changing the notice routing',()=>{
  const original={kind:'dm',title:'Марк',body:'Встреча',noticeId:'u2',action:'open-conversation',urgent:true};
  for(const policy of ['auto',undefined,'malformed','always']){
    const result=safeNotice(original,maskedWhile(policy,true));
    assert.deepEqual(result,{...original,title:'VEYNELO',body:'Личное сообщение'});
    assert.equal(original.title,'Марк');
  }
  assert.equal(safeNotice(original,maskedWhile('never',true)),original);
  assert.equal(maskedWhile('auto',false),false);
  assert.equal(maskedWhile('always',false),true);
  assert.equal(safeNotice({kind:'constructor'},true).body,'Уведомление');
});
test('keep two days on this device, group by calendar, filter without deleting read rows',()=>{
  const now=new Date(2026,9,22,15).getTime(),hour=36e5;
  const row=(kind,h,read=false)=>({title:kind,kind,at:now-h*hour,read});
  const data=[{},null,row('dm',49),row('mention',32),row('dm',2,true),row('dm',1),row('dm',-1)];
  const items=pruneHistory(data,now);
  assert.equal(items.length,3);
  assert.deepEqual(groupByDay(items,now).map(x=>x.label),['Сегодня','Вчера']);
  assert.deepEqual(filterNotices(items,'dm'),items.slice(1));
  assert.equal(filterNotices(items,'new').length,2);
  assert.equal(filterNotices(items,'all').length,3);
  assert.equal(pruneHistory(Array.from({length:200},()=>items[0]),now).length,150);
});

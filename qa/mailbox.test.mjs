import test from 'node:test';
import assert from 'node:assert/strict';
import {createMailbox} from '../public/next/mailbox.js';
import {createSettingsBackup,applySettingsBackup} from '../public/settings-transfer.js';
import {loadRoomDraft,saveRoomDraft} from '../public/room-drafts.js';

const BOOK='voxora-saved-messages',TEXT='voxora-channel-drafts',ALERT='voxora-notify-history';
const database=(values={})=>{
  const rows=new Map(Object.entries(values));
  return {get length(){return rows.size;},key:i=>[...rows.keys()][i],
    getItem:k=>rows.get(k)??null,setItem:(k,v)=>rows.set(k,v),removeItem:k=>rows.delete(k)};
};
const original=()=>database({
  [TEXT]:JSON.stringify({'channel:general':'План','dm:Q':'Отчёт'}),
  [BOOK]:JSON.stringify([{kind:'group',title:'Запись'},{kind:'channel',title:'Чат'}]),
  [ALERT]:JSON.stringify([{kind:'dm'},{kind:'room'},{kind:'mention',target:{kind:'dm'}}]),
  'voxora-dm-unread':'["Q"]','voxora-member-key':'not transferable'
});
test('legacy data belongs only to the initially verified login',()=>{
  const db=original(),b=createMailbox(db),calls=[];
  b.subscribe((next,last)=>calls.push([next.user,last.user]));
  assert.deepEqual(b.current.read(TEXT,{}),{});
  b.select('A');const old=b.current;
  b.select('A');
  assert.equal(old.read(TEXT,{})['dm:Q'],'Отчёт');
  saveRoomDraft('lounge','Увидимся',old);
  b.select('');
  assert.deepEqual(b.current.read(BOOK,[]),[]);
  b.select('B');
  assert.equal(b.current.getItem(ALERT),null);
  assert.equal(loadRoomDraft('lounge',b.current),'');
  old.write(TEXT,{'dm:Q':'Актуально'});
  assert.deepEqual(b.current.read(TEXT,{}),{});
  assert.deepEqual(calls,[['A',undefined],['','A'],['B','']]);
  const reopened=createMailbox(db);
  reopened.select('A');
  assert.equal(reopened.current.read(TEXT,{})['dm:Q'],'Актуально');
  assert.equal(loadRoomDraft('lounge',reopened.current),'Увидимся');
  reopened.current.removeItem(BOOK);
  assert.deepEqual(reopened.current.read(BOOK,[]),[]);
  assert.deepEqual(JSON.parse(db.getItem(TEXT))['dm:Q'],'Отчёт');
});
test('an initially signed-out device cannot assign unattributed private messages to the next login',()=>{
  const db=original(),b=createMailbox(db);
  b.select('');
  assert.deepEqual(b.current.read(TEXT,{}),{'channel:general':'План'});
  assert.deepEqual(b.current.read(ALERT,[]),[{kind:'room'}]);
  assert.deepEqual(b.current.read(BOOK,[]),[{kind:'channel',title:'Чат'}]);
  b.select('A');
  assert.deepEqual(b.current.read(BOOK,[]),[]);
  assert.deepEqual(b.current.read('voxora-dm-unread',[]),[]);
});
test('settings transport includes only the active owner and only by opt-in',async()=>{
  const db=original(),b=createMailbox(db);
  b.select('A');
  b.select('B');
  b.current.write(TEXT,{'dm:Q':'Игра'});
  const implicit=createSettingsBackup(db,'17.0.41','',{draftStorage:b.current});
  assert.deepEqual(implicit.data,{});
  const explicit=createSettingsBackup(db,'17.0.41','',{draftStorage:b.current,includeDrafts:true});
  assert.deepEqual(explicit.data,{[TEXT]:'{"dm:Q":"Игра"}'});
  await applySettingsBackup(b.current,{data:{[TEXT]:'{}','voxora-text-scale':'1.15'}});
  assert.equal(b.current.getItem(TEXT),'{}');
  assert.equal(db.getItem('voxora-text-scale'),'1.15');
  b.select('A');
  assert.equal(b.current.read(TEXT,{})['dm:Q'],'Отчёт');
});
test('corrupt or full storage cannot expose a different private history',()=>{
  const db=original();
  db.setItem=()=>{throw new Error('quota');};
  const b=createMailbox(db);
  b.select('D');
  assert.equal(b.current.write(BOOK,[]),false);
  assert.deepEqual(b.current.read(BOOK,[]),[]);
  const dirty=createMailbox(database({[BOOK]:'{}',[TEXT]:'[]','voxora-friend-watch':'{'}));
  dirty.select('F');
  assert.deepEqual(dirty.current.read(BOOK,[]),[]);
  assert.deepEqual(dirty.current.read(TEXT,{}),{});
  assert.deepEqual(dirty.current.read('voxora-friend-watch',[]),[]);
});

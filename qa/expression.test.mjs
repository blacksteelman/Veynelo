import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {isEmoji,recentEntries} from '../public/emoji-picker.js';
import {actionSender} from '../public/next/action-message.js';
import {pollText,parsePoll} from '../public/chat-polls.js';
import {parseRoulette,rouletteText} from '../public/chat-roulette.js';

test('every supplied emoji is accepted, recent entries are bounded and never markup',async()=>{
  const data=JSON.parse(await readFile('public/vendor/emoji/ru.json','utf8'));
  assert.equal(data.length,1906);
  for(const [e] of data)assert.ok(isEmoji(e),e);
  assert.deepEqual(recentEntries(['👋','🔥','👋','<tag>','👍👍',null,0]),['👋','🔥']);
  assert.equal(recentEntries(data.map(([e])=>e)).length,32);
});
test('v17 poll and shared draw compatibility',()=>{
  assert.deepEqual(parsePoll(pollText(' A\nB ',['Да','Нет'])),{question:'A B',options:[
    {label:'Да',key:'1️⃣'},{label:'Нет',key:'2️⃣'}]});
  const text=rouletteText('Что',['Кино','Чат']);
  assert.ok([0,1].includes(parseRoulette(text).winner));
  assert.equal(parseRoulette(text.replace(/.$/,'1.4')),null);
});
test('lost acknowledgement finds the committed poll before sending any repeat',async()=>{
  const m={id:'server-id',peerId:'me',text:'poll',at:5};
  let n=0,known=false,ack;
  const send=actionSender({current:()=>true,history:()=>[],owner:r=>r.peerId==='me',
    snapshot:async()=>({messages:known?[m]:[],more:false}),
    send:async()=>{n++;throw new TypeError('network');},commit:row=>ack=row});
  await assert.rejects(send(m.text));
  known=true;
  await send(m.text);
  assert.equal(n,1);
  assert.equal(ack.id,m.id);
});
test('unverifiable history never silently resubmits an uncertain poll',async()=>{
  let n=0;
  const send=actionSender({current:()=>true,history:()=>[],owner:()=>true,
    snapshot:async()=>({messages:[],more:true}),send:async()=>{n++;throw new TypeError('network');}});
  await assert.rejects(send('poll'));
  await assert.rejects(send('poll'));
  assert.equal(n,1);
});

import {animationAsset} from '../public/next/emoji.js';
import {newReaction} from '../public/next/reaction-motion.js';
test('no retroactive playback for history, duplicate, vote removal or an unrelated row',async()=>{
  const row=(n,id='one')=>({id,reactions:[{emoji:'🔥',peers:Array(n).fill({id:'peer'})}]});
  for(const [before,after] of [[null,row(1)],[row(2),row(2)],[row(2),row(1)],[row(0),row(1,'two')]])
    assert.equal(newReaction(before,after),null);
  assert.equal(newReaction(row(1),row(2)),'🔥');
  assert.equal(animationAsset('../foo'),null);
  let total=0;
  for(const emoji of ['👍','❤️','😂','🔥','👀','🎉','👏','👋']){
    const strip=await readFile('public'+animationAsset(emoji));
    assert.equal(strip.toString('ascii',8,12),'WEBP');
    assert.ok(!strip.includes('ANIM'));
    total+=strip.byteLength;
  }
  assert.ok(total<300*1024);
});

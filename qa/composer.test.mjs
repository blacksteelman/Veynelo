import test from 'node:test';
import assert from 'node:assert/strict';
import {editText,quoteText,fullValue} from '../public/next/format.js';
import {continuesRun,dayHeading,dayKey} from '../public/next/reading.js';
import {richChatHtml} from '../public/chat-rich.js';
import {formatChatHtml,plainChatText} from '../public/chat-links.js';

test('two edits are reversible and keep a Cyrillic selection and emoji intact',()=>{
  const text='В путь 🚀 сегодня вечером';
  for(const key of ['bold','italic','code','strike','spoiler','quote','list']){
    for(const [a,b] of [[0,0],[0,text.length],[text.indexOf('🚀'),text.indexOf(' вечером')]]){
      const first=editText(text,a,b,key);
      const result=fullValue(text,first);
      assert.notEqual(result,text);
      const second=editText(result,first.a,first.b,key);
      assert.equal(fullValue(result,second),text,JSON.stringify([first,second,key,a,b]));
    }
  }
});
test('reject malformed ranges and delimiters, preserve whitespace and quote every line',()=>{
  const s='  Три  ';
  assert.equal(fullValue(s,editText(s,0,s.length,'bold')),'  **Три**  ');
  for(const args of [[s,-1,0,'bold'],[s,0,90,'list'],[s,6,0,'italic'],[s,0,1,'constructor'],['a|b',0,3,'spoiler'],['a`b',0,3,'code']])
    assert.equal(editText(...args),null);
  const body=quoteText('До и после',2,2,plainChatText('Встреча\n||тайна||'));
  assert.equal(fullValue('До и после',body),'До\n> Встреча\n> ▒▒▒\n и после');
  assert.equal(fullValue('Привет',editText('Привет',6,6,'mention')),'Привет @');
  assert.equal(fullValue('**три**',editText('**три**',2,5,'italic')),'***три***');
});
test('multiline markup renders as supported text fragments and escapes HTML',()=>{
  const value='Первая строка\nВторая строка';
  const next=editText(value,0,value.length,'bold');
  const text=fullValue(value,next);
  assert.equal(text,'**Первая строка**\n**Вторая строка**');
  assert.equal(fullValue(text,editText(text,next.a,next.b,'bold')),value);
  assert.match(richChatHtml(text,formatChatHtml),/<b>Вторая строка<\/b>/);
  const html=richChatHtml('> <b>Привет</b>\n\n**Мир**',formatChatHtml);
  assert.match(html,/&lt;b&gt;Привет/);
  assert.match(html,/<b>Мир<\/b>/);
});
test('group messages within a local date, author and reading run only',()=>{
  const previous={id:'one',at:new Date(2026,11,27,23,56).getTime(),peerId:'m'};
  const current={id:'two',at:previous.at+60000,peerId:'m'};
  assert.ok(continuesRun(current,previous));
  assert.ok(!continuesRun(current,previous,true));
  for(const difference of [{peerId:'x'},{accountId:'b'},{at:previous.at-10},{at:previous.at+240001},
                            {replyTo:{id:'one'}},{forwardFrom:'Елена'}]){
    assert.ok(!continuesRun({...current,...difference},previous));
  }
  assert.equal(dayKey(previous.at),dayKey(current.at));
  assert.ok(dayHeading(current.at).includes('декабря'));
  assert.equal(dayHeading('некорректная дата'),'');
});

import {previewText,mentionText} from '../public/chat-links.js';
test('hidden text is atomic before code, @, URLs and a live search',()=>{
  const hide='||секрет @Марк https://example.org/call||';
  const line=hide+' и `@Марк` и **@Марк**.';
  const formatted=formatChatHtml(line,value=>value.replace('@Марк','<mark class="person">@Марк</mark>'),'Марк');
  assert.equal((formatted.match(/class="person"/g)||[]).length,1);
  assert.match(formatted,/<b><mark class="person">@<mark>Марк<\/mark><\/mark><\/b>/);
  assert.match(formatted,/<code class="chat-code">@<mark>Марк<\/mark><\/code>/);
  assert.ok(formatted.includes('>секрет @Марк https://example.org/call</span>'));
  assert.doesNotMatch(formatted,/href=/);
  assert.doesNotMatch(previewText(hide+' `https://example.org`'),/https/);
  assert.doesNotMatch(mentionText(hide+' https://example.org/@Марк'),/@/);
  assert.equal(plainChatText(hide),'▒▒▒');
  assert.equal(formatChatHtml('***три***'),'<b><i>три</i></b>');
});

test('search does not rewrite href, underscores and quotes stay in text',()=>{
  const html=richChatHtml('https://example.org/a_b_c?name=test&x=2 ✉ <svg onload="alert()">',s=>formatChatHtml(s,undefined,'test'));
  assert.match(html,/href="https:\/\/example\.org\/a_b_c\?name=test&amp;x=2"/);
  assert.match(html,/name=<mark>test<\/mark>/);
  assert.doesNotMatch(html,/<svg/);
  assert.match(formatChatHtml('[.*]',undefined,'[.*]'),/<mark>\[\.\*\]<\/mark>/);
});

import {excerpt} from '../public/next/reading.js';
test('escaped search excerpts keep a late, mixed case match in view',()=>{
  const quote=s=>s.replaceAll('<','&lt;');
  const html=excerpt('слова '.repeat(80)+'<b>а[Д] .','А[д]',quote);
  assert.equal(html.slice(0,1),'…');
  assert.match(html,/&lt;b><mark>а\[Д\]<\/mark>/);
  assert.doesNotMatch(html,/<b>/);
});

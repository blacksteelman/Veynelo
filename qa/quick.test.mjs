import test from 'node:test';
import assert from 'node:assert/strict';
import {quickQuery,indexCommands,rowWindow} from '../public/next/quick-index.js';

const commands=[
  {group:'action',title:'Круг',tags:'вид'},
  {group:'people',title:'Валерий Круглов',hint:'друг'},
  {group:'people',title:'Катя Чернышёва',hint:'друг'},
  {group:'room',title:'Шахматный круг'},
  {group:'chats',title:'Общий'},
  {group:'option',title:'Передача голоса',tags:'PTT',direct:true},
  {group:'option',title:'admin',hidden:true}
];
const find=indexCommands(commands);

test('Ctrl K. Unicode, ё, mixed tokens, exact title before prefixes',()=>{
  assert.deepEqual(find('  КРУГ ').items,[commands[0],commands[3],commands[1]]);
  assert.deepEqual(find('  друг чернышева').items,[commands[2]]);
  assert.deepEqual(find('\uFF30\uFF34\uFF34 голос').items,[commands[5]]);
  assert.equal(find('admin').items.length,0);
  assert.equal(find('> { }').items.length,0);
});
test('Ctrl K. Prefix wins without changing the selected scope',()=>{
  assert.deepEqual(quickQuery(' @ Катя  ','option'),{group:'people',prefix:'@',text:'Катя'});
  assert.deepEqual(find('#  обЩ', 'people').items,[commands[4]]);
  assert.deepEqual(find('>круг', 'people').items,[commands[0]]);
  assert.deepEqual(find(' / ').items,[commands[5]]);
  assert.equal(find('').items.length,5);
  assert.equal(quickQuery('A'.repeat(250)).text.length,144);
});
test('Ctrl K. Suggest another layout only if the literal name is missing',()=>{
  assert.equal(find('rheu').correction,'круг');
  assert.equal(find('/зее').correction,'ptt');
  const literal=indexCommands([...commands,{group:'people',title:'Rheu'}]);
  assert.equal(literal('rheu').correction,'');
  assert.equal(literal('rheu').items[0].title,'Rheu');
  assert.equal(literal('>rheu').items[0].title,'Круг');
});
test('Ctrl K. Bound the list for fractional heights, overscroll and the last row',()=>{
  assert.deepEqual(rowWindow(0,100,300,56),[0,0]);
  assert.deepEqual(rowWindow(2,-25,400,55),[0,2]);
  for(const n of [3,25,12000])for(const step of [56,62.42,72]){
    for(const index of [0,Math.floor(n/2),n-1]){
      const [a,b]=rowWindow(n,index*step,355,step);
      assert.ok(a<=index&&index<b&&a>=0&&b<=n);
      assert.ok(b-a<=Math.ceil(355/step)+9);
    }
  }
});

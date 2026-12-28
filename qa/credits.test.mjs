import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {compileNotices} from '../tools/credits.mjs';
import {readNotices} from '../public/next/legal.js';

test('bundled component notices match all shipped sources and original sounds',async()=>{
  const data=await readFile('public/next/credits.json');
  const list=await readNotices(new Response(data));
  assert.deepEqual(list,await compileNotices());
  assert.equal(list.length,23);
  assert.equal(list.find(row=>row.name==='Записи животных').text.match(/\.og[ag]`/g).length,8);
  assert.ok(JSON.parse(await readFile('public/assets-v17.json')).includes('/next/credits.json'));
});
test('invalid, excessive or missing notices cannot populate the component list',async()=>{
  for(const response of [new Response('[]'),new Response('{}'),new Response('null'),new Response('[{}]'),
    new Response('[{"group":"ok","name":true,"text":"ok","terms":"ok"}]'),
    new Response('[]',{status:404}),new Response('x'.repeat(384*1024+1)),
    new Response(new Uint8Array([255,224,240]))])await assert.rejects(readNotices(response));
});

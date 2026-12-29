import test from 'node:test';
import assert from 'node:assert/strict';
import {controlsDocument} from '../public/next/shell-update.js';

const slot='vnext-12345678abcdef123456';
test('skip a second navigation only when the incoming worker confirms the exact directory',async()=>{
  for(const answer of [slot,slot.toUpperCase(),slot+'0',true,null,{},undefined,'',slot.slice(0,-1)+'9']){
    let sent;
    const controller={postMessage(message,[port]){
      sent=message;
      port.postMessage(answer);port.close();
    }};
    assert.equal(await controlsDocument(controller,slot),answer===slot);
    assert.deepEqual(sent,{type:'veynelo:current-slot'});
  }
});
test('legacy worker, timeout, refused channel and malformed slot fall back to the guarded reload',async()=>{
  let calls=0;
  const closed={postMessage(msg,[port]){calls++;port.close();}};
  for(const id of [null,'',slot+'/','vnext-old',slot.toUpperCase(),undefined,{},0])
    assert.equal(await controlsDocument(closed,id,10),false);
  assert.equal(calls,0);
  assert.equal(await controlsDocument(closed,slot,10),false);
  assert.equal(calls,1);
  assert.equal(await controlsDocument({postMessage(){throw Error('closed');}},slot),false);
});

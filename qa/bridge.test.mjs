import {test} from 'node:test';
import assert from 'node:assert/strict';
import {installWhenIdle} from '../public/app-update.js';
const ready={version:'17.0.42',status:'ready'};
test('do not install on a join between asynchronous IPC steps',async()=>{
  let active=false,calls=0;
  const ipc={async getUpdateState(){active=true;return ready;},async installUpdate(){calls++;return true;}};
  assert.equal(await installWhenIdle(ipc,ready,()=>active),false);
  assert.equal(calls,0);
});
test('reject stale ready, malformed version and ongoing verification',async()=>{
  const ipc={async getUpdateState(){return ready;},installUpdate:()=>assert.fail('unexpected install')};
  for (const item of [{...ready,version:'17.0.43'},{...ready,version:'17.x'},{...ready,version:'18.0.1'},null,{...ready,status:'verifying'}])
    assert.equal(await installWhenIdle(ipc,item,()=>false),false);
});
test('card and settings cannot run two installs',async()=>{
  let count=0;
  const ipc={async getUpdateState(){return ready;},async installUpdate(){count++;return true;}};
  assert.deepEqual(await Promise.all([installWhenIdle(ipc,ready,()=>false),installWhenIdle(ipc,ready,()=>false)]),[true,false]);
  assert.equal(count,1);
});

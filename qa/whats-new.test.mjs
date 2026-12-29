import test from 'node:test';
import assert from 'node:assert/strict';
import {UI_REVISION} from '../public/next/revision.js';

if(typeof globalThis.matchMedia!=='function'){
  globalThis.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});
}
const {noticePlan,UI_SEEN_KEY}=await import('../public/whats-new.js');

test('existing 17.0 profiles see NEXT notes once without reopening the native dialog',()=>{
  const seen={version:'17.0.41',seenRelease:'17.0',seenUi:null,inCall:false,hasRooms:true};
  const first=noticePlan(seen);
  assert.equal(first.nativeDue,false);
  assert.equal(first.uiDue,true);
  assert.equal(first.show,true);
  const again=noticePlan({...seen,seenUi:UI_REVISION});
  assert.equal(again.nativeDue,false);
  assert.equal(again.uiDue,false);
  assert.equal(again.show,false);
});

test('native 17.0 skip still holds when the remembered major already matches',()=>{
  const native=noticePlan({
    version:'17.0.41',seenRelease:'17.0',seenUi:UI_REVISION,inCall:false,hasRooms:true
  });
  assert.equal(native.release,'17.0');
  assert.equal(native.nativeDue,false);
  assert.equal(native.show,false);
});

test('a call or an empty room list postpones the notes without treating them as seen',()=>{
  const base={version:'17.0.41',seenRelease:'17.0',seenUi:null,hasRooms:true};
  assert.equal(noticePlan({...base,inCall:true}).show,false);
  assert.equal(noticePlan({...base,inCall:false,hasRooms:false}).show,false);
  assert.equal(noticePlan({...base,inCall:false,hasRooms:true}).show,true);
});

test('the UI seen key stays separate from the native release key',()=>{
  assert.equal(UI_SEEN_KEY,'voxora-seen-ui');
  assert.notEqual(UI_SEEN_KEY,'voxora-seen-release');
});

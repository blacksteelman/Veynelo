import test from 'node:test';
import assert from 'node:assert/strict';
import {installClickGuard} from '../public/click-guard.js';

function fixture() {
  const doc=Object.assign(new EventTarget(),{defaultView:new EventTarget()});
  const guard=installClickGuard({doc});
  let clicks=0;
  const btn=(id='closeModal')=>({id,closest(){return this},isConnected:true,click(){clicks++}});
  let node=btn();
  doc.closest=()=>node;
  doc.elementFromPoint=()=>node;
  function emit(type,options={}){
    doc.dispatchEvent(Object.assign(new Event(type),{
      pointerId:1,isPrimary:true,button:0,clientX:32,clientY:40,...options
    }));
  }
  return {doc,emit,guard,clicks:()=>clicks,
    replace(props={}){node.isConnected=false;node=Object.assign(btn(),props)}};
}
const tick=()=>new Promise(resolve=>setTimeout(resolve,10));
test('a completed pointer click, cancellation and focus loss release the modal node',async()=>{
  const {guard,doc,emit,replace,clicks}=fixture();
  emit('pointerdown');
  assert(guard.last()?.node);
  emit('pointerup');
  emit('click');
  replace();
  assert.equal(guard.last(),null);
  await tick();
  for(const action of ['blur','pointercancel']){
    emit('pointerdown');
    emit('pointercancel',{pointerId:2});
    assert(guard.last());
    if(action==='blur')doc.defaultView.dispatchEvent(new Event('blur'));
    else emit(action);
    assert.equal(guard.last(),null);
  }
  assert.equal(clicks(),0);
});
test('only an equivalent replacement can recover a lost click, at most once',async()=>{
  for(const [props,move,want] of [[{},0,1],[{id:'join'},0,0],[{disabled:true},0,0],[{},10,0]]){
    const {guard,emit,replace,clicks}=fixture();
    emit('pointerdown');
    replace(props);
    emit('pointerup',{clientX:32+move});
    emit('pointerup');
    await tick();
    assert.equal(clicks(),want);
    assert.equal(guard.last(),null);
  }
  const {guard,emit,clicks}=fixture();
  emit('pointerdown');
  emit('pointerup');
  await tick();
  assert.equal(guard.last(),null);
  assert.equal(clicks(),0);
});

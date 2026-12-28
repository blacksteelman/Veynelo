import test from 'node:test';
import assert from 'node:assert/strict';
import {talkGate,talkShortcut,bindTalkButton,watchReleases} from '../public/next/talk-gate.js';
import {bindKey,normalizeKeymap,loadKeymap,saveKeymap} from '../public/keymap.js';

function capture() {
  const calls=[];
  let allowed=true,connected=true;
  const gate=talkGate({enabled:()=>allowed,open:()=>{calls.push('open');return connected;},
    close:cue=>calls.push(cue?'mute':'reset')});
  return {calls,gate,disable:()=>allowed=false,disconnect:()=>connected=false};
}
test('an intentional unbinding survives persistence and no longer opens the microphone',()=>{
  const keys=bindKey(normalizeKeymap(null),'ptt','').map;
  const saved=normalizeKeymap(JSON.parse(JSON.stringify(keys)));
  assert.equal(saved.ptt,'');
  for (const code of ['Space','', 'KeyV']) assert.equal(talkShortcut({code},saved.ptt),false);
  assert.equal(talkShortcut({code:'Space'},normalizeKeymap(null).ptt),true);
});
test('single-key talk respects composition, focused controls and system shortcuts',()=>{
  const code='Space';
  for(const k of ['ctrlKey','metaKey','altKey','shiftKey','isComposing','defaultPrevented','repeat'])
    assert.equal(talkShortcut({code,[k]:true},code),false,k);
  for(const name of ['button','summary','[role=tab]','[role=slider]','textarea','input','select','[role=textbox]']){
    const target={closest:sel=>sel.split(',').includes(name)?{}:null};
    assert.equal(talkShortcut({code,target},code),false,name);
  }
  assert.equal(talkShortcut({code:'KeyB',target:{isContentEditable:true}},'KeyB'),false);
  assert.equal(talkShortcut({code:'KeyB'},'KeyB'),true);
});
test('overlapping pointer, touch and key releases are idempotent',()=>{
  const {calls,gate}=capture();
  for(const source of [0,5,'Space'])assert.equal(gate.press(source),true);
  assert.equal(gate.press(0),false);
  for (const source of [9,5,'Space',5,'Space'])gate.release(source);
  assert.deepEqual(calls,['open']);
  gate.release(0);gate.release(0);
  assert.deepEqual(calls,['open','mute']);
  gate.press('KeyP');
  gate.reset();
  gate.release('KeyP');
  assert.deepEqual(calls,['open','mute','open','reset']);
});
test('a denied, disconnected or forced-muted press leaves no latent source',()=>{
  const {calls,gate,disable,disconnect}=capture();
  gate.press(1);
  gate.clear();
  assert.equal(gate.release(1),false);
  disconnect();
  assert.equal(gate.press('KeyP'),false);
  assert.equal(gate.release('KeyP'),false);
  disable();
  assert.equal(gate.press(7),false);
  assert.deepEqual(calls,['open','open']);
});
test('focused microphone releases on blur and pointer capture failure',()=>{
  const {calls,gate}=capture(),root=new EventTarget(),mic=new EventTarget();
  bindTalkButton(mic,gate,()=>true,{capture:true});
  watchReleases(root,gate);
  const key=(type,code)=>Object.assign(new Event(type,{cancelable:true}),{code});
  mic.dispatchEvent(key('keydown','Enter'));
  mic.dispatchEvent(new Event('blur'));
  root.dispatchEvent(key('keyup','Enter'));
  mic.dispatchEvent(Object.assign(new Event('pointerdown'),{pointerId:0,button:0}));
  assert.deepEqual(calls,['open','mute','open','mute']);
});

test('storage errors and invalid bindings never silently activate the microphone',()=>{
  const broken={getItem(){throw Error('denied');},setItem(){throw Error('quota');}};
  assert.equal(saveKeymap({},broken),false);
  assert.equal(loadKeymap(broken).ptt,'');
  assert.equal(loadKeymap({getItem:()=>null}).ptt,'Space');
  for (const raw of ['null','{"ptt":null}','{"ptt":[]}','[]','{"ptt":"Enter"}','{"ptt":','{}x']) {
    assert.equal(loadKeymap({getItem:()=>raw}).ptt,'');
  }
  let text;
  const store={getItem:()=>text,setItem(k,v){text=v;}};
  assert.equal(saveKeymap({ptt:'KeyV'},store),true);
  assert.equal(loadKeymap(store).ptt,'KeyV');
});

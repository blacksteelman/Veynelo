import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bindAnswerMedia} from '../public/collaboration.js';
import {readListening,saveListening,listenKey} from '../public/next/before-room.js';
import {parseSettingsBackup,createSettingsBackup} from '../public/settings-transfer.js';

test('a listener who answers can turn on the microphone without another offer',async()=>{
  const speech={receiver:{track:{kind:'audio'}},sender:{track:null},direction:'recvonly'};
  const pc={getTransceivers:()=>[speech]};
  const result=await bindAnswerMedia(pc,null,null);
  assert.equal(speech.direction,'sendrecv');
  assert.equal(result.speechSender,speech.sender);
  assert.equal(speech.sender.track,null);
});

test('the listener option is opt-in and imports cannot silently request capture',()=>{
  let stored={};
  const storage={
    getItem:key=>stored[key]??null,setItem:(key,value)=>{stored[key]=value},
    get length(){return Object.keys(stored).length;},key:i=>Object.keys(stored)[i],
    removeItem:key=>{delete stored[key]}
  };
  assert.equal(readListening(storage),false);
  assert.ok(saveListening(true,storage));
  assert.equal(readListening(storage),true);
  const file=createSettingsBackup(storage,'17.0.41','');
  assert.equal(file.data[listenKey],'1');
  assert.equal(parseSettingsBackup(JSON.stringify(file)).data[listenKey],'1');
  for(const other of ['0','',1,'no',true,'1\n']){
    file.data[listenKey]=other;
    assert.equal(parseSettingsBackup(JSON.stringify(file)).data[listenKey],undefined);
  }
  assert.ok(saveListening(false,storage));
  assert.equal(readListening(storage),false);
  assert.equal(saveListening(true,{setItem(){throw Error('No space');}}),false);
});

import {localVoiceStatus} from '../public/next/room.js';
test('a connected PTT input is distinct from listener and muted states',()=>{
  const state={muted:true,ptt:true};
  assert.equal(localVoiceStatus(state),'Слушатель');
  state.localTrack={readyState:'live'};
  assert.equal(localVoiceStatus(state),'PTT · ожидание');
  assert.equal(localVoiceStatus({...state,deafened:true}),'Без звука');
  assert.equal(localVoiceStatus({...state,ptt:false}),'Микрофон выкл.');
  assert.equal(localVoiceStatus({...state,muted:false},true),'Говоришь');
  state.localTrack.readyState='ended';
  assert.equal(localVoiceStatus(state),'Нет сигнала');
});

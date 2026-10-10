import assert from 'node:assert/strict';
import {createOutputRouter,createMicrophoneSwitcher,deviceOptions} from '../public/audio-devices.js';
const deferred=()=>{let resolve;return {promise:new Promise(r=>resolve=r),resolve:value=>resolve(value)};};
const tick=()=>new Promise(r=>setTimeout(r,0));
function target(id=''){return {sinkId:id,calls:[],async setSinkId(next){this.calls.push(next);if(next===this.fail)throw Error('Device failed');this.sinkId=next;}};}
let selected='old';const voice=target('old'),screen=target('old'),tone=target('old'),extra=[];
const router=createOutputRouter({getTargets:()=>[voice,screen,tone,...extra],getSelected:()=>selected,commit:id=>selected=id,createProbe:()=>target()});
await router.select('headphones');assert.equal(selected,'headphones');assert([voice,screen,tone].every(item=>item.sinkId==='headphones'));
screen.fail='broken';await assert.rejects(router.select('broken'));assert.equal(selected,'headphones');assert([voice,screen,tone].every(item=>item.sinkId==='headphones'),'Rollback of partial switch');
await router.select('');assert([voice,screen,tone].every(item=>item.sinkId===''),'Default includes AudioContext');
const gate=deferred(),original=voice.setSinkId;voice.setSinkId=async function(id){if(id==='slow')await gate.promise;return original.call(this,id);};
const slow=router.select('slow');await tick();const fast=router.select('fast'),newAudio=target();extra.push(newAudio);const applying=router.apply(newAudio);gate.resolve();await Promise.all([slow,fast,applying]);assert.equal(newAudio.sinkId,'fast');assert.equal(selected,'fast');
const probe=target();probe.fail='missing';const alone=createOutputRouter({getTargets:()=>[],getSelected:()=>'',commit:()=>assert.fail('Must not save absent output'),createProbe:()=>probe});await assert.rejects(alone.select('missing'));

const track=id=>({id,readyState:'live',enabled:true,stop(){this.readyState='ended';}});
const stream=item=>({getAudioTracks:()=>[item],getTracks:()=>[item]});
let currentTrack=track('old'),currentStream=stream(currentTrack),session='room',muted=true;
const sender=()=>({track:currentTrack,async replaceTrack(next){if(next?.id===this.fail)throw Error('replaceTrack failed');this.track=next;}});
const a=sender(),b=sender();let blocked=null,created=[];
const mic=createMicrophoneSwitcher({current:()=>({track:currentTrack,stream:currentStream,session,active:session==='room',muted}),acquire:async id=>{if(blocked)await blocked.promise;const item=track(id);created.push(item);return stream(item);},getSenders:()=>[a,b],commit:next=>{currentTrack=next.track;currentStream=next.stream;}});
const old=currentTrack;await mic.switch('new');assert.equal(old.readyState,'ended');assert.equal(currentTrack.enabled,false);assert.equal(a.track,currentTrack);assert.equal(b.track,currentTrack);
b.fail='fail';await assert.rejects(mic.switch('fail'));assert.equal(currentTrack.id,'new');assert.equal(currentTrack.readyState,'live');assert.equal(a.track,currentTrack);assert.equal(created.at(-1).readyState,'ended');
blocked=deferred();const cancelled=mic.switch('late');await tick();session='lobby';mic.cancel();blocked.resolve();await assert.rejects(cancelled,{name:'AbortError'});assert.equal(created.at(-1).readyState,'ended');assert.equal(currentTrack.id,'new');
session='room';blocked=deferred();const first=mic.switch('first');await tick();const second=mic.switch('second');blocked.resolve();await assert.rejects(first,{name:'AbortError'});await second;assert.equal(currentTrack.id,'second');
assert.equal(created.find(item=>item.id==='first').readyState,'ended');
const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const options=deviceOptions([{deviceId:'default',label:'Default'},{deviceId:'one',label:'<USB>'},{deviceId:'one',label:'duplicate'}],'missing','input',escape);
assert.equal((options.match(/value="one"/g)||[]).length,1);assert(options.includes('&lt;USB>'));assert(options.includes('disabled>Устройство отключено'));assert(!options.includes('value="default"'));
console.log('PASS: output fan-out/default/probe/rollback/queue/new target; mic mute/commit/rollback/latest request/cancel on leave/track disposal; device labels and deduplication');

// 11.0: microphone errors say what happened and what to do (no error codes, different advice for the app and a browser).
{const {microphoneErrorText}=await import('../public/audio-devices.js');
 const names=['NotAllowedError','SecurityError','NotFoundError','NotReadableError','OverconstrainedError','AbortError','SomethingNew'];
 for(const desktop of [true,false])for(const n of names){const t=microphoneErrorText(n,{desktop});assert.ok(t.length>30&&/[а-я]/.test(t)&&!/Error|undefined|null/.test(t),n+': '+t);assert.ok(/[.!]$/.test(t)||/—/.test(t),n+' ends as a sentence');}
 assert.match(microphoneErrorText('NotAllowedError',{desktop:true}),/Параметры.*Микрофон/);assert.match(microphoneErrorText('NotAllowedError',{desktop:false}),/замка/);
 assert.notEqual(microphoneErrorText('NotFoundError'),microphoneErrorText('NotReadableError'));assert.match(microphoneErrorText('NotReadableError'),/занят/);
 assert.match(microphoneErrorText('X',{message:'boom'}),/boom/);
 console.log('PASS: microphone error texts — 7 cases, app and browser wording');}

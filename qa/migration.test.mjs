import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {migrateEndpoint,serverAddress,OFFICIAL,LEGACY,linkOrigin,upgradeAtStartup} from '../public/next/address.js';
import {readRoomAddress,appLinks,verifiedInstaller} from '../public/open-in-app.js';
import {installerPath,readyAction,updateReport} from '../public/app-update.js';

const prev='https://'+LEGACY;
const other='https://game.example';
test('HTTP, HTTPS, WS, WSS, API, update feed and exact host validation shared with Rust',()=>{
 const pairs=JSON.parse(readFileSync(new URL('address-cases.json',import.meta.url)));
 for(const [input,want] of pairs){
   const got=migrateEndpoint(input);
   assert.equal(got,want,input);
   if(got)assert.equal(migrateEndpoint(got),null);
 }
});
test('deep links and historical invitations retain room and expiry, third parties stay isolated',()=>{
 const token='a'.repeat(24);
 for(const scheme of ['veynelo','voxora']){
   const link=`${scheme}://join?server=${encodeURIComponent(prev)}&room=music&invite=${token}`;
   assert.equal(new URL(serverAddress(link)).searchParams.get('server'),OFFICIAL);
   assert.deepEqual(readRoomAddress(link,OFFICIAL),{room:'music',invite:token});
   assert.throws(()=>readRoomAddress(link,other));
   assert.throws(()=>readRoomAddress(link+'&server='+encodeURIComponent(other),OFFICIAL));
 }
 assert.deepEqual(readRoomAddress(prev+'/room/Музыка',OFFICIAL),{room:'Музыка',invite:''});
 assert.throws(()=>readRoomAddress(other+'/room/Музыка',OFFICIAL));
 assert.equal(linkOrigin(other,OFFICIAL),other);
 assert.equal(linkOrigin('http://localhost:8787',OFFICIAL),'http://localhost:8787');
 assert.equal(linkOrigin(prev,other),OFFICIAL);
 assert.equal(new URL(appLinks({origin:prev,room:'name'}).open).searchParams.get('server'),OFFICIAL);
});
test('native startup asks the existing bridge to verify and save the old official connection once',async()=>{
 const actions=[];
 const page={origin:prev,pathname:'/room/Зал',search:'?irrelevant=private'};
 const desktop={desktop:true,getConnection:async()=>({mode:'remote',url:prev}),
  connectToServer:async target=>{actions.push(target);return {ok:true};}};
 assert.equal(await upgradeAtStartup({desktop,page}),'switching');
 assert.deepEqual(actions,[OFFICIAL+'/room/'+encodeURIComponent('Зал')]);
 for(const origin of [OFFICIAL,other,'http://localhost:8787','https://5.16.20.122:4433']){
    assert.equal(await upgradeAtStartup({desktop,page:{origin}}),'current');
 }
 assert.equal(await upgradeAtStartup({desktop,page,busy:()=>true}),'deferred');
 assert.equal(actions.length,1);
 desktop.getConnection=async()=>({mode:'remote',url:other});
 assert.equal(await upgradeAtStartup({desktop,page}),'current');
 desktop.getConnection=async()=>({mode:'local',preferredUrl:prev,error:'unavailable'});
 assert.equal(await upgradeAtStartup({desktop,page:{origin:'http://127.0.0.1:18788'}}),'switching');
 assert.deepEqual(actions,[OFFICIAL+'/room/'+encodeURIComponent('Зал'),OFFICIAL]);
 desktop.connectToServer=async()=>({ok:false});
 assert.equal(await upgradeAtStartup({desktop,page:{origin:'http://127.0.0.1:18788'}}),'failed');
});
test('navigation never puts private parameters or a fragment into the destination',async()=>{
 let dest;
 const page={origin:prev,pathname:'/room/hello',hash:'#private',search:'?auth=secret',replace:v=>{dest=v;}};
 assert.equal(await upgradeAtStartup({page}),'switching');
 assert.equal(dest,OFFICIAL+'/room/hello');
 assert.equal(await verifiedInstaller(prev,()=>assert.fail('no update from old address')),null);
});
test('installer uses verified version and current origin, no control data in diagnostics',()=>{
 const version='17.0.41';
 const path='/updates/Voxora-Setup-17.0.41-x64.exe';
 assert.equal(installerPath(path,version,OFFICIAL),path);
 assert.equal(installerPath(OFFICIAL+path,version,OFFICIAL),path);
 for(const url of [other+path,'//game.example'+path,'data:text/plain,test','javascript:void(0)',path+'?param=123','/updates/other.exe']){
    assert.equal(installerPath(url,version,OFFICIAL),'/download');
 }
 assert.equal(readyAction({inRoom:true,waitedMs:600000}),'wait');
 assert.equal(readyAction({inRoom:false,waitedMs:300}),'countdown');
 assert.equal(readyAction({inRoom:false,waitedMs:5100}),'install');
 assert.doesNotMatch(updateReport({state:{error:'private',path:'private'},token:'private',history:[{ts:'private'}]}),/private/);
});

test('saved roots with a trailing slash migrate once, service subpaths stay untouched',async()=>{
  const page={origin:prev,pathname:'/',search:''};
  const actions=[];
  const desktop={desktop:true,getConnection:async()=>({mode:'remote',url:prev+'/'}),
    connectToServer:async url=>{actions.push(url);return {ok:true};}};
  assert.equal(await upgradeAtStartup({desktop,page}),'switching');
  desktop.getConnection=async()=>({mode:'local',preferredUrl:prev+'/',error:'offline'});
  assert.equal(await upgradeAtStartup({desktop,page:{origin:'http://localhost:8123'}}),'switching');
  desktop.getConnection=async()=>({mode:'local',preferredUrl:prev+'/proxy',error:'offline'});
  assert.equal(await upgradeAtStartup({desktop,page:{origin:'http://localhost:8123'}}),'current');
  assert.deepEqual(actions,[OFFICIAL,OFFICIAL]);
});

test('migration discards ambiguous invites and defers only matching saved origins',async()=>{
 const root={origin:prev,pathname:'/room/Лофт',search:'?invite='+'b'.repeat(24)+'&invite='+'a'.repeat(24)};
 let destination;
 const page={...root,replace:v=>{destination=v;}};
 assert.equal(await upgradeAtStartup({page}),'switching');
 assert.equal(destination,OFFICIAL+'/room/'+encodeURIComponent('Лофт'));
 assert.equal(await upgradeAtStartup({page:{origin:OFFICIAL},busy:()=>true}),'current');
 let called=false;
 const desktop={desktop:true,getConnection:async()=>({mode:'local',error:'failed',preferredUrl:prev}),
  connectToServer:async target=>{assert.equal(target,OFFICIAL);called=true;throw Error('unreachable');}};
 assert.equal(await upgradeAtStartup({page:{origin:'http://127.0.0.1:7788'},desktop}),'failed');
 assert.ok(called);
});
test('a call starting while the saved address loads wins over navigation',async()=>{
 let active=false;
 const desktop={desktop:true,getConnection:async()=>{active=true;return {mode:'remote',url:prev};},
  connectToServer(){assert.fail('must not interrupt another action');}};
 assert.equal(await upgradeAtStartup({page:{origin:prev},desktop,busy:()=>active}),'deferred');
});
test('ambiguous or unsupported desktop addresses cannot trigger a migration',async()=>{
 const bridge={desktop:true,connectToServer(){assert.fail('unexpected connection');}};
 for(const info of [
  {mode:'local',preferredUrl:prev},
  {mode:'remote',preferredUrl:prev,error:'offline'},
  {mode:'local',preferredUrl:prev+':8787',error:'offline'},
  {mode:'local',error:'unreachable',preferredUrl:other},
  {mode:'local',error:'unreachable',preferredOrigin:prev}
 ]){
   assert.equal(await upgradeAtStartup({desktop:{...bridge,getConnection:async()=>info},
      page:{origin:'http://localhost:44391'}}),'current');
 }
});

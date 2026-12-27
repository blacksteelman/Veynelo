import {test} from 'node:test';
import assert from 'node:assert/strict';
import {desktopAddress,displayServer,writePreference} from '../public/next/desktop-contract.js';

test('native and updater preferences survive concurrent changes with a full-object host',async()=>{
  const old={startAtLogin:false,closeToTray:true,notifications:false,autoInstallUpdates:true,extra:'preserved'};
  let stored={...old},writes=0;
  const bridge={getSettings:async()=>({...stored}),setSettings:async s=>{stored={...s};writes++;return true;}};
  await Promise.all([writePreference(bridge,'startAtLogin',true),writePreference(bridge,'autoInstallUpdates',false),
    writePreference(bridge,'notifications',true)]);
  assert.equal(writes,3);
  assert.deepEqual(stored,{...old,autoInstallUpdates:false,startAtLogin:true,notifications:true});
});
test('failed read and denied writes do not leave the settings queue blocked',async()=>{
  let calls=0,n=0;
  const bridge={async getSettings(){return ++n!==1?{startMinimized:false}:null;},
    async setSettings(s){if(++calls===1)return {ok:false};return s;}};
  const run=()=>writePreference(bridge,'startMinimized',true);
  const result=await Promise.allSettled([run(),run(),run()]);
  assert.deepEqual(result.map(x=>x.status),['rejected','rejected','fulfilled']);
  assert.equal(calls,2);
  await assert.rejects(writePreference(bridge,'updateUrl',false));
  await assert.rejects(writePreference(bridge,'startAtLogin','0'));
  assert.equal(calls,2);
});
test('custom LAN addresses and case-sensitive invitations are byte-preserved',()=>{
  for(const addr of ['localhost:2323','[::1]:324','10.0.0.2','voice.example.com/room/Привет','https://5.16.20.122:9987','example.org:443/a',
    'veynelo://join?server=https%3A%2F%2Fgame.example&room=Mars','http://localhost:8123'])assert.equal(desktopAddress(addr),addr);
  assert.equal(desktopAddress('http://5.16.20.122/room/Орбита'),'https://veynelo.ru/room/Орбита');
  assert.equal(displayServer('https://5.16.20.122/i/ABC?invite=unsafe'),'veynelo.ru');
  assert.equal(displayServer('https://game.example/room/Привет?invite=XYZ'),'game.example');
});
test('reject invalid destinations before passing to the native bridge',()=>{
  for(const url of ['file:///tmp','data:,','blob:https://voice.example/', 'javascript:123','ws://a',
   'https://user@example.com','//site','https://test#fragment','http://test\nsite.com',
   'veynelo://join?server=file:///tmp&room=room','veynelo://join?server=https://a&server=https://b&room=abc'])
      assert.throws(()=>desktopAddress(url));
});

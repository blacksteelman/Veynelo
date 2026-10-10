import assert from 'node:assert/strict';import {createPresenceStore} from '../public/presence-model.js';
let now=1000000,id=0;const store=createPresenceStore({random:()=>String(++id),clock:()=>now,limit:2});
const first=store.create('First'),second=store.create('Second');assert.equal(store.create('Overflow'),null);assert(!store.update({...first,token:'wrong'},{name:'Impostor'}));assert(!store.remove({...first,token:'wrong'}));
assert(store.update(first,{name:'Renamed',away:true,peerId:'voice1'}));assert.equal(store.list()[0].status,'away');assert.equal(store.list()[0].name,'Renamed');assert(!('token' in store.list()[0]));
now+=76000;assert(store.list().every(p=>p.status==='offline'));assert(store.update(first,{name:'Renamed'}));assert.equal(store.list()[0].status,'online');assert.equal(store.list()[0].peerId,'');assert(store.remove(second));assert.equal(store.list().length,1);now+=3600001;assert.equal(store.list().length,0);
console.log('PASS: opt-in session capacity/authentication/away/offline/reconnect/hidden deletion/expiry; no public tokens');

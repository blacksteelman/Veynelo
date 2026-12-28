import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {publishedInterface} from '../public/next/release-state.js';

const slot='vnext-2f8221df720bea07197f', other='vnext-301289abe76cdea10c44';
const version='17.0.41-next.1';
const listing=id=>['/index.html',...['layout.js?v=17.0.41','app.js?v=17.0.41','release.json'].map(n=>'/'+id+'/'+n)];
const info=id=>({schema:1,host:'17.0.41',slot:id,ui:version,protocol:2,count:4});
function service(items,doc,signal) {
  const calls=[];
  const request=async(path,params)=>{
    calls.push({path,...params});
    const body=calls.length===1?items:doc;
    return body instanceof Response?body:new Response(typeof body==='string'?body:JSON.stringify(body));
  };
  return {calls,get:()=>publishedInterface({slot,version,signal,request})};
}
test('Independent UI generation check, no credentials or remote script execution',async()=>{
  for(const id of [slot,other]){
    const api=service(listing(id),info(id));
    assert.deepEqual(await api.get(),{state:id===slot?'current':'changed',version});
    assert.deepEqual(api.calls.map(x=>x.path),['/assets-v17.json','/'+id+'/release.json']);
    assert.ok(api.calls.every(x=>x.credentials==='omit'&&x.mode==='same-origin'&&
      x.redirect==='error'&&x.referrerPolicy==='no-referrer'&&x.cache==='no-store'&&x.method==='GET'));
  }
  const next=service(listing(other),{...info(other),ui:'17.0.41-next.2'});
  assert.deepEqual(await next.get(),{state:'changed',version:'17.0.41-next.2'});
});

test('Only the stock inventory can identify the server rollback',async()=>{
  const stock=readFileSync(new URL('fixtures/original-assets-v17.json',import.meta.url),'utf8');
  assert.deepEqual(await service(stock).get(),{state:'restored',version:'17.0.41'});
  for(const body of [stock+' ',stock.slice(0,-9),JSON.stringify(['/index.html','/app.js?v=17.0.41'])])
    assert.deepEqual(await service(body).get(),{state:'unknown'});
});

test('Untrusted, mixed, oversized and interrupted catalogs cannot suggest an update',async()=>{
  for(const extra of ['//external.test/release.json','/api/sessions','/updates/v17/latest.json','/'+other+'/release.json',
    '/'+slot+'/a/../b','/'+slot+'/%2e%2e/release.json','/index.html',20,null,{}]){
    const api=service([...listing(slot),extra],info(slot));
    assert.deepEqual(await api.get(),{state:'unknown'});
    assert.equal(api.calls.length,1);
  }
  for(const item of [null,'[',{},'a'.repeat(1025),new Response('',{status:401}),new Response('{}',{headers:{'content-length':'1000000'}}),
      ...[{ui:'<script>'},{protocol:3},{slot:other},{host:'17.0.42'},{ui:'17.0.41-next.2'},{count:3}].map(x=>({...info(slot),...x}))]){
    assert.deepEqual(await service(listing(slot),item).get(),{state:'unknown'});
  }
  const api=service(listing(slot),info(slot),AbortSignal.abort());
  assert.deepEqual(await api.get(),{state:'unknown'});
  assert.equal(api.calls.length,0);
});

// Install in an isolated environment with the REAL service worker script
// and inventory. No outgoing network access or real browser profile.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash,webcrypto} from 'node:crypto';
import {runInNewContext} from 'node:vm';

const root=new URL('../public/',import.meta.url);
const inventory=JSON.parse(await readFile(new URL('assets-v17.json',root)));
const code=await readFile(new URL('sw.js',root),'utf8');
const media=inventory.filter(x=>x.startsWith('/next/')&&x.endsWith('.webp')||
  x.startsWith('/vendor/fonts/')&&x.endsWith('.woff2'));
const victim='/next/orbit-night.webp';
const currentOrigin='https://local.invalid';
const previous='voxora-v17.0.41-next.1-'+'c'.repeat(20);
const base='/layout.js?v=17.0.41';
const sri=bytes=>'sha256-'+createHash('sha256').update(bytes).digest('base64');

async function simulate({setup=[previous],tweak=()=>{},target=victim,fail='',crypto=webcrypto}={}){
  const calls={prior:[],reuse:[],network:[],deleted:[],activation:0};
  const events={};
  const cache={
    async put(request,item){
      assert.equal(request.url,item.url);
      assert.equal(request.integrity,sri(item.body));
      calls.reuse.push(item.path);
    },
    async addAll(requests){
      for(const req of requests){
        const path=req.url.slice(currentOrigin.length);
        assert.equal(req.credentials,'omit');
        assert.equal(req.redirect,'error');
        assert.equal(req.cache,'reload');
        assert.ok(req.integrity.startsWith('sha256-'));
        calls.network.push(path);
        if(path===fail)throw Error('Failed integrity');
      }
    },
    async match(path){
      assert.equal(path,'/index.html');
      return {text:async()=>base};
    }
  };
  const caches={
    async keys(){return setup;},
    async open(k){calls.active=k;return cache;},
    async delete(k){calls.deleted.push(k);},
    async match(request,{cacheName}){
      assert.equal(cacheName,previous);
      const path=request.url.slice(currentOrigin.length);
      calls.prior.push(path);
      assert.ok(media.includes(path));
      const body=await readFile(new URL(path.slice(1),root));
      const source={path,url:request.url,type:'basic',body,redirected:false,status:200,
        headers:new Headers({'content-type':path.endsWith('.webp')?'image/webp':'font/woff2','content-length':String(body.length)}),
        clone(){return new Response(source.body)}};
      if(path===target)tweak(source);
      return source;
    }
  };
  const location=new URL(currentOrigin);
  const self={location,crypto,addEventListener:(n,f)=>{events[n]=f;},registration:{active:{}},
    async skipWaiting(){calls.activation++;}};
  const fetch=async(path,init)=>{
    assert.equal(path,'/assets-v17.json');assert.ok(init.integrity.startsWith('sha256-'));
    return {ok:true,json:async()=>inventory};
  };
  runInNewContext(code,{self,caches,location,URL,Request,fetch,btoa},{timeout:1200});
  let task;
  events.install({waitUntil(p){task=p;}});
  if(fail)await assert.rejects(task,/Failed integrity/);
  else await task;
  return calls;
}

test('fresh install, unrelated cache or older .41 always use the checked network path',async()=>{
  for(const setup of [[],['local-other'],['voxora-v17.0.41-1']]){
    const calls=await simulate({setup});
    assert.deepEqual(calls.prior,[]);
    assert.equal(calls.activation,1);
    assert.deepEqual(calls.network,inventory);
  }
});
test('a new generation revalidates local WebP and WOFF2 while continuing to fetch code',async()=>{
  assert.ok(media.includes(victim));
  const c=await simulate({setup:['voxora-v17.0.41-1',previous,'unrelated']});
  assert.deepEqual(c.reuse.sort(),[...media].sort());
  assert.deepEqual(c.network,inventory.filter(x=>!media.includes(x)));
  assert.ok(c.network.includes(base)&&c.network.includes('/next/boot.js'));
  assert.equal(c.activation,0);
});
test('changed bytes, privacy headers, incomplete responses and disk errors cause a fresh integrity check',async()=>{
  for(const tweak of [
    t=>{t.body[19]^=1;},
    t=>t.headers.set('Content-Type','text/html'),
    t=>t.headers.set('Cache-Control','private'),
    t=>t.headers.set('Content-Length','100000000'),
    t=>t.headers.set('Content-Length','13'),
    t=>t.headers.set('Content-Length',String(t.body.length+1)),
    t=>t.headers.set('Content-Encoding','gzip'),
    t=>t.headers.delete('Content-Length'),
    t=>{t.type='opaque';},
    t=>{t.status=206;},
    t=>{t.url='https://other.invalid/data';},
    t=>{t.redirected=true;},
    ()=>{throw Error('storage unavailable');}
  ]) {
    const c=await simulate({tweak});
    assert.equal(c.reuse.length,media.length-1);
    assert.ok(c.network.includes(victim));
  }
  const c=await simulate({crypto:{}});
  assert.equal(c.reuse.length,0);
  assert.deepEqual(c.network,inventory);
});
test('network failure leaves the earlier cached generation in place',async()=>{
  const c=await simulate({tweak:t=>{t.body[41]^=1;},fail:victim});
  assert.notEqual(c.active,previous);
  assert.deepEqual(c.deleted,[c.active]);
  assert.equal(c.activation,0);
});

test('only bounded .41 gzip WOFF2 responses with the decoded digest can be reused',async()=>{
  const target=media.find(path=>path.endsWith('.woff2'));
  assert.ok(target);
  for(const condition of ['valid','tiny-header','wrong-body','unsupported','empty','too-large','failed']){
    let cancelled=0;
    const c=await simulate({target,tweak(source){
      source.headers.set('Content-Encoding',condition==='unsupported'?'br':'gzip');
      source.headers.delete('Content-Length');
      if(condition==='tiny-header'||condition==='too-large')source.headers.set('Content-Length','1');
      if(condition==='wrong-body')source.body[50]^=1;
      if(condition==='empty')source.body=Buffer.alloc(0);
      const bytes=source.body;
      source.body=Object.assign(bytes,{async cancel(){cancelled++;}});
      source.clone=()=>({body:new ReadableStream({
        start(controller){
          if(condition==='failed')return controller.error(Error('unable to read cache entry'));
          controller.enqueue(bytes.subarray(0,31));
          if(condition==='too-large')return controller.enqueue(new Uint8Array(128*1024));
          controller.enqueue(bytes.subarray(31));
          controller.close();
        },
        cancel(){cancelled++;}
      })});
    }});
    assert.equal(c.network.includes(target),!['valid','tiny-header'].includes(condition),condition);
    if(condition==='too-large')assert.equal(cancelled,2);
  }
});

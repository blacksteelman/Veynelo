import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {inspectTree,verifyWorker} from '../tools/ui-package.mjs';
import {compileForHost,mergeStyles,separateModules} from '../tools/compile.mjs';
import {renderWorker} from '../tools/worker.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const tree=kit=>new Map([...kit.files].filter(([k])=>k.startsWith('public/')).map(([k,v])=>[k.slice(7),v]));
const sri=b=>'sha256-'+createHash('sha256').update(b).digest('base64');
test('shipping cold-start graph is repeatable, local and complete',async()=>{
  const raw=await inspectTree(root);
  const first=await compileForHost(root,raw),second=await compileForHost(root,raw);
  assert.equal(first.name,second.name);
  assert(first.files.get('SHA256SUMS').equals(second.files.get('SHA256SUMS')));
  assert.notEqual(first.report.offline.cache,raw.report.offline.cache);
  assert(first.report.offline.urls<raw.report.offline.urls);
  assert.equal(first.report.delivery.minified,false);
  assert(first.report.delivery.modules>1);
  const sources=tree(raw),build=tree(first);
  const changed=[...sources].filter(([k,v])=>!v.equals(build.get(k))).map(([k])=>k).sort();
  assert.deepEqual(changed,['app.js','assets-v17.json','index.html','sw.js']);
  const entries=new Set(JSON.parse(build.get('assets-v17.json')));
  assert(entries.has('/app.js?v=17.0.41')&&entries.has('/next/render.css'));
  assert(!entries.has('/next/room.css'));
  for(const k of ['next/voice-link.js','next/crop-worker.js','next/stereo.js','voice-playback.js',
      'process-audio-worklet.js','noise-gate.js','vendor/virtual/index.js']){
    assert(entries.has('/'+k),k);
    assert(build.get(k).equals(sources.get(k)),k);
  }
  assert(!entries.has('/next/headset.glb'));
  const index=build.get('index.html').toString();
  assert(index.indexOf('id="vnBoot"')<index.indexOf('href="/next/render.css"'));
  assert(index.includes('integrity="'+sri(build.get('next/render.css'))+'"'));
  assert.equal((index.match(/ data-vn-required/g)||[]).length,1);
  const body=build.get('app.js').toString();
  assert.match(body,/MIT License/);
  assert.doesNotMatch(body,/\b(?:eval\s*\(|new Function\(|import\.meta\.url)/);
  const check=()=>verifyWorker(build,first.report.ui,first.report.protocol);
  assert.deepEqual(check(),first.report.offline);
  build.set('next/render.css',Buffer.from('/* broken */'));
  assert.throws(check,/digest/);
});

test('styles keep cascade and local asset paths. Unknown source boundaries fail closed',async()=>{
  const sources=tree(await inspectTree(root));
  const styles=mergeStyles(sources),css=styles.css.toString();
  let offset=-1;
  for(const name of styles.names){
    const at=css.indexOf('/* '+name+' */\n'+sources.get(name).toString());
    assert(at>offset,name);
    offset=at;
  }
  for(const rule of ['@import "/theme.css";','a{background:url(assets/unknown.png)}',
     'a{background:url(https://example.invalid/image.png)}','@charset "UTF-8";']){
    const bad=new Map(sources);
    bad.set('base.css',Buffer.from(rule));
    assert.throws(()=>mergeStyles(bad));
  }
  sources.delete('next/contacts.js');
  assert.throws(()=>separateModules(sources));
});

test('the offline manifest refuses remote entries, private data and incomplete static dependencies',async()=>{
  for(const path of ['//remote.test/b.js','/api/messages','/updates/meta','/i/secret','/../private','/sw.js']){
    await assert.rejects(renderWorker(new Set([path]),'17.0.41-next.1',()=>{throw Error('read');}),/Unexpected cached/);
  }
  await assert.rejects(renderWorker(new Set(['/main.js']),'17.0.41-next.1',
    ()=>Buffer.from("import x from './missing.mjs'")),/Offline import missing/);
});

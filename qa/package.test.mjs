import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {mkdtemp,rm,writeFile,readFile,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {staticName,checkCatalog,inspectTree,verifyWorker,writeBuild} from '../tools/ui-package.mjs';

test('shipping inventory rejects unreviewed assets, normalized collisions and sensitive material',()=>{
  const approved=['index.html','vendor/noise/LICENSE','next/orbit-day.webp'];
  checkCatalog(approved,approved);
  for(const file of ['C:temp','/.env','..','sub/../notes','data/log.sqlite','vault.p12','gov.PEM',
    'x//y','editor.tmp/','public\\raw','file.' ,'a\nb','next/.config']){
    assert.equal(staticName(file),false,file);
  }
  assert.throws(()=>checkCatalog(approved,[...approved,'next/new.js']),/Missing/);
  assert.throws(()=>checkCatalog([...approved,'notes.txt'],approved),/Unreviewed/);
  assert.throws(()=>checkCatalog(approved,[...approved,'INDEX.html']),/Repeated/);
});
test('the cached static UI and optional stereo mesh must match their digests',async()=>{
  const root=fileURLToPath(new URL('../',import.meta.url));
  const {files,report}=await inspectTree(root);
  assert.equal(report.protocol,'17.0.41');
  assert.equal(report.ota,false);
  assert.ok(report.assets>report.offline.files);
  const sources=new Map([...files].filter(([k])=>k.startsWith('public/')).map(([k,v])=>[k.slice(7),v]));
  const check=map=>verifyWorker(map,report.ui,report.protocol);
  for(const name of ['next/quick.js','next/headset.glb','sw.js','assets-v17.json']){
    const mixed=new Map(sources);
    mixed.set(name,Buffer.concat([mixed.get(name),Buffer.from(' ')]));
    assert.throws(()=>check(mixed),name);
  }
  assert.deepEqual(check(sources),report.offline);
});
test('repeat a staging operation without silently overwriting another build',async t=>{
  const root=await mkdtemp(join(tmpdir(),'veynelo-shipping-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const kit={files:new Map([['public/a.js',Buffer.from('export const a=1;')]]),name:'review'};
  const previous=await writeBuild(root,kit);
  assert.equal(previous,await writeBuild(root,kit));
  const path=join(previous,'public/a.js');
  await writeFile(path,'keep local edits');
  await assert.rejects(writeBuild(root,kit),/previous build/);
  assert.equal(await readFile(path,'utf8'),'keep local edits');
  if(process.platform!=='win32'){
    await symlink(path,join(previous,'alias'));
    await assert.rejects(writeBuild(root,kit),/Unsafe file/);
  }
});

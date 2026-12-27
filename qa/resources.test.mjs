import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';

const doc=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const data=name=>JSON.parse(doc('docs/'+name+'.json'));
const sources=data('github-sources'),visual=data('github-visual'),tech=data('github-technical');
const skills=data('skills-review');
const resources=doc('DESIGN_RESOURCES.md');
const methods=doc('docs/SKILLS_APPLIED.md');
const other=doc('docs/EXTERNAL_TOOLS.md');

test('design and technical inventories link to reviewed revisions and actual source files',()=>{
  const design=[...sources.slice(0,34),...visual.slice(0,4),tech[11],tech[10],...tech.slice(12),...visual.slice(4)];
  assert.equal(design.length,50); // 43 resources plus seven product comparisons
  const check=(input,entries)=>{
    const groups=input.split(/^### \d+\. /m).slice(1);
    assert.equal(groups.length,entries.length);
    entries.forEach(({repository,revision,files},i)=>{
      const part=groups[i];
      assert.ok(part.includes(repository+'/tree/'+revision),repository);
      const paths=[...part.matchAll(/\]\((https:\/\/github\.com\/[^)]+)\)/g)]
        .map(m=>m[1]).filter(url=>url.startsWith(repository+'/blob/'));
      assert.ok(paths.length>=2,repository);
      for(const path of paths){
        const file=decodeURIComponent(path.split('/blob/'+revision+'/')[1]);
        assert.match(files[file],/^[0-9a-f]{40}$/,file);
      }
    });
  };
  check(resources,design);
  check(other,tech.slice(0,10));
  for(const [root,text] of [['../',resources],['../docs/',methods],['../docs/',other]]){
    for(const [,link] of text.matchAll(/\]\(([^)]+)\)/g)){
      if(!link.startsWith('https://'))assert.ok(existsSync(new URL(root+link,import.meta.url)),link);
    }
  }
});

test('all reviewed skill families are accounted for without bundling third party agents',()=>{
  const names=new Set(),digests=new Set();
  let paths=0;
  for(const item of skills.content){
    paths+=item.paths.length;
    names.add(item.skill);
    assert.ok(methods.includes('`'+item.skill+'`'),item.skill);
    assert.match(item.sha256,/^[\da-f]{64}$/);
    assert.ok(!digests.has(item.sha256));
    digests.add(item.sha256);
  }
  assert.equal(names.size,skills.distinctNames);
  assert.equal(paths,skills.files);
  assert.equal(digests.size,skills.uniqueContent);
  const files=JSON.parse(doc('tools/source/public-files.json')).files;
  assert.ok(!files.some(name=>/SKILL\.md|AGENTS\.md|node_modules/i.test(name)));
});

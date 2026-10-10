// 15.0: index.html preloads exactly the modules app.js loads at start
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {staticGraph, withPreloads} from '../tools/module-preload.mjs';
const files = {'app.js': "import {a} from './a.js';\nimport './b.js';const later = () => import('./lazy.js');", 'a.js': "import {c} from './c.js';export const a = 1;", 'b.js': '', 'c.js': "export const c = 1;", 'lazy.js': ''};
assert.deepEqual(staticGraph(f => { if (!(f in files)) throw Error('missing'); return files[f]; }), ['a.js', 'b.js', 'c.js'], 'static imports, through the whole graph; a dynamic import is not preloaded');
const html = '<head></head><body><script type="module" src="/app.js"></script></body>', once = withPreloads(html, ['a.js', 'b.js']);
assert.ok(once.includes('<link rel="modulepreload" href="/a.js">') && once.indexOf('modulepreload') < once.indexOf('src="/app.js"'), 'the list stands before the script');
assert.equal(withPreloads(once, ['a.js', 'b.js']), once, 'running it again changes nothing'); assert.ok(!withPreloads(once, ['a.js']).includes('/b.js'), 'a module that is gone leaves the list');
assert.throws(() => withPreloads('<html></html>', ['a.js']));
const pub = new URL('../public/', import.meta.url), real = staticGraph(f => fs.readFileSync(new URL(f, pub), 'utf8')), index = fs.readFileSync(new URL('index.html', pub), 'utf8');
assert.equal(withPreloads(index, real), index, 'index.html is stale — run: node tools/module-preload.mjs');
for (const f of real) assert.ok(fs.existsSync(new URL(f, pub)), 'preloaded file exists: ' + f);
console.log('PASS: module-preload — index.html preloads the ' + real.length + ' modules of the start, nothing else');

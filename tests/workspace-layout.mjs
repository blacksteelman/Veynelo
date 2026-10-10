import assert from 'node:assert/strict';
import {normalizeWorkspace,chatWidthLimit} from '../public/workspace-layout.js';
assert.deepEqual(normalizeWorkspace(),{collapsed:false,chatWidth:340});
assert.deepEqual(normalizeWorkspace(null),{collapsed:false,chatWidth:340});
assert.deepEqual(normalizeWorkspace({collapsed:true,chatWidth:5000}),{collapsed:true,chatWidth:480});
assert.equal(normalizeWorkspace({chatWidth:-99}).chatWidth,280);
assert.equal(normalizeWorkspace({chatWidth:'bad'}).chatWidth,340);
assert.equal(normalizeWorkspace({collapsed:'yes'}).collapsed,false);
for(let width=1051;width<=2560;width+=37)for(const nav of [0,200,224,240]){const max=chatWidthLimit(width,nav);assert(max>=280&&max<=480);assert(width-nav-max>=400);}
console.log('PASS: workspace preferences bounded; chat width preserves >=400px scene on desktop');

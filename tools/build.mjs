import {fileURLToPath} from 'node:url';
import {join,relative} from 'node:path';
import {compileForHost} from './compile.mjs';
import {inspectTree,writeBuild} from './ui-package.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const source=await inspectTree(root);
const bundle=process.argv.includes('--source')?source:await compileForHost(root,source);
const path=process.argv.includes('--check')?null:relative(root,await writeBuild(join(root,'dist'),bundle));
console.log(JSON.stringify({...bundle.report,path},null,2));

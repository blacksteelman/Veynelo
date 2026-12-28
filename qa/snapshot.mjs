// Simulate a second locally produced shell after changing just one lazy
// module in a disposable fixture. The test is the same for a release build
// and the original development tree. Never touch the source worker.
import {readFile,realpath,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {renderWorker} from '../tools/worker.mjs';

const folder=await realpath(process.argv[2]);
const original=fileURLToPath(new URL('../public',import.meta.url));
assert.notEqual(folder,resolve(original));
const load=name=>readFile(join(folder,name));
const marker=process.argv[3];
assert.ok(marker&&marker.length<128);
assert.ok((await load('next/stereo.js')).toString().endsWith('// '+marker+'\n'));
const inventory=await load('assets-v17.json');
const {version}=JSON.parse(await readFile(new URL('../package.json',import.meta.url)));
const {worker,contents}=await renderWorker(new Set(JSON.parse(inventory)),version,load);
assert.equal(contents,inventory.toString());
assert.notEqual(worker,(await load('sw.js')).toString());
await writeFile(join(folder,'sw.js'),worker);

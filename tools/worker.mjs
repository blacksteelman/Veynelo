import {createHash} from 'node:crypto';

// Use the exact served bytes, including the final generated HTML and JS.
// This is an integrity snapshot. The signed native updater is independent.
export async function renderWorker(entries,version,get) {
  const files=[...entries].sort();
  const contents=JSON.stringify(files)+'\n';

  // An independent revision for the NEXT UI. API and native manifest versions
  // remain 17.0.41. Never hash/cache personal data, API calls or OTA payloads.
  const digest=bytes=>createHash('sha256').update(bytes).digest('base64');
  const integrity=bytes=>'sha256-'+digest(bytes);
  const hashes=[];
  for(const file of files){
    if(!/^\/[a-zA-Z0-9_. /-]+(?:\?v=17\.0\.41)?$/.test(file) || file.includes('..') ||
      /^\/(?:\/|api\/|i\/|updates\/|sw\.js)/.test(file))throw Error('Unexpected cached asset '+file);
    const bytes=await get(file.slice(1).split('?')[0]);
    if(/\.m?js$/.test(file.split('?')[0])){
      for(const match of bytes.toString().matchAll(/(?:from\s*|import\s*\(?\s*)['"](\.{0,2}\/[^'"]+\.m?js(?:\?v=\d+\.\d+\.\d+)?)['"]/g)){
        const url=new URL(match[1],'https://check.invalid'+file);
        if(!entries.has(url.pathname+url.search))throw Error(`Offline import missing in ${file} → ${match[1]}`);
      }
    }
    hashes.push(integrity(bytes));
  }
  const worker=(await get('sw.js')).toString('utf8');
  const block=/\/\* generated-shell \*\/[\s\S]*?\/\* end-shell \*\//;
  if(!block.test(worker))throw Error('Worker shell fence missing');
  const template=worker.replace(block,'');
  const revision=createHash('sha256').update(template).update(contents).update(hashes.join('')).digest('hex').slice(0,20);
  const generated=`/* generated-shell */
const CACHE = 'voxora-v${version}-${revision}';
const FILES_HASH = '${integrity(contents)}';
const HASHES = ${JSON.stringify(hashes,null,2)};
/* end-shell */`;
  return {contents,worker:worker.replace(block,generated)};
}

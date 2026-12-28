// An immutable application graph. Existing tabs, the public website and
// native update endpoints retain their old files. Exactly three public
// resources select the new graph: document, precache inventory, then worker.
import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join,dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {renderWorker} from '../worker.mjs';
import {staticName,verifyWorker,hash} from '../ui-package.mjs';

const excluded=new Set(['site.css','sitemap.xml','robots.txt','about.html','beta.html','changelog.html',
  'faq.html','features.html','privacy.html','support.html','terms.html','welcome.html','download.html']);
const sri=data=>'sha256-'+createHash('sha256').update(data).digest('base64');
const basename=uri=>uri.slice(1).split('?')[0];

function qualify(content, slot, names) {
  // Restrict changes to known static paths inside string/URL literals.
  // APIs, location, the SW scope and user-provided paths are never rewritten.
  return content.replace(/(["'`(])\/([A-Za-z0-9_.-]+)(?=[?/"'`)#])/g,
    (original,quote,first)=>{
      if(!['next','vendor','sounds'].includes(first)&&!names.has(first))return original;
      if(first==='index.html')return original;
      return quote+'/'+slot+'/'+first;
    });
}

export async function makeSlot(input,directory){
  const info=JSON.parse(await readFile(join(input,'BUILD.json'),'utf8'));
  if(!info.delivery||info.protocol!=='17.0.41'||info.ota||info.kind!=='veynelo-local-ui')throw Error('Expected verified NEXT UI');
  const sums=await readFile(join(input,'SHA256SUMS'));
  const assets=new Map();
  for(const line of sums.toString().trimEnd().split('\n')){
    const [digest,name]=line.split('  ');
    if(!name.startsWith('public/'))continue;
    const path=name.slice(7);
    if(!staticName(path)||assets.has(path))throw Error('Unexpected static name');
    const body=await readFile(join(input,name));
    if(hash(body)!==digest)throw Error('Invalid digest for '+path);
    assets.set(path,body);
  }
  verifyWorker(assets,info.ui,info.protocol);
  const slot='vnext-'+hash(Buffer.concat([sums,await readFile(fileURLToPath(import.meta.url))])).slice(0,20);
  const entries=new Set(JSON.parse(assets.get('assets-v17.json')).filter(url=>!excluded.has(basename(url))));
  const names=new Set([...entries].map(basename));
  // The model stays lazy. Notices travel alongside the relevant libraries.
  const extras=[...assets.keys()].filter(name=>name==='next/headset.glb'||(/^vendor\//.test(name)&&/(LICENSE|NOTICE|COPYING|README|OFL)/i.test(name)));
  const output=new Map();
  const put=(k,data)=>{if(output.has(k)||!staticName(k))throw Error('Bad slot asset '+k);output.set(k,Buffer.from(data));};
  for(const name of new Set([...names,...extras])){
    if(name==='index.html')continue;
    const raw=assets.get(name);
    if(!raw)throw Error('Missing asset '+name);
    const transform=/\.(m?js|css|webmanifest)$/.test(name)&&!name.startsWith('vendor/');
    put(slot+'/'+name,transform?qualify(raw.toString(),slot,names):raw);
  }
  const entry=qualify(assets.get('index.html').toString(),slot,names);
  const styleBefore=sri(assets.get('next/render.css'));
  const styleAfter=sri(output.get(slot+'/next/render.css'));
  if(!entry.includes(styleBefore)||!entry.includes('/'+slot+'/layout.js?v=17.0.41'))throw Error('Unknown HTML entry');
  const tag=`data-next-release="${info.ui}"`;
  if(!entry.includes(tag))throw Error('Missing release identity');
  let page=entry.replace(styleBefore,styleAfter).replace(tag,tag+` data-next-slot="${slot}"`);
  for(const source of ['layout.js?v=17.0.41','next/boot.js','app.js?v=17.0.41','next/fonts.css']){
    const link='"/'+slot+'/'+source+'"';
    if(!page.includes(link))throw Error('Missing entry '+source);
    const integrity=sri(output.get(slot+'/'+source.split('?')[0]));
    page=page.replaceAll(link,link+' integrity="'+integrity+'"');
  }
  put('index.html',page);
  // The root SW continues to control / and /room. Scope is not broadened.
  const workerSource=assets.get('sw.js').toString()
    .replace("const layoutEntry = '/layout.js", "const layoutEntry = '/"+slot+"/layout.js");
  const urls=new Set([...entries].map(url=>url==='/index.html'?url:'/'+slot+url));
  // Settings reads this immutable descriptor via the same inventory
  // used for publication. The host's API and OTA version remain independent.
  urls.add('/'+slot+'/release.json');
  put(slot+'/release.json',JSON.stringify({schema:1,slot,ui:info.ui,host:info.protocol,protocol:2,count:urls.size})+'\n');
  const {worker,contents}=await renderWorker(urls,info.ui,name=>{
    if(name==='sw.js')return Buffer.from(workerSource);
    if(!output.has(name))throw Error('Missing offline file '+name);
    return output.get(name);
  });
  put('assets-v17.json',contents);
  put('sw.js',worker);
  const metadata={schema:1,slot,version:info.ui,protocol:info.protocol,source:hash(sums),
    cache:worker.match(/const CACHE = '([^']+)'/)[1],offline:urls.size,
    files:Object.fromEntries([...output].sort(([a],[b])=>a>b?1:-1).map(([path,body])=>[path,hash(body)]))};
  await mkdir(directory,{recursive:false});
  for(const [path,body] of output){
    const file=join(directory,'public',path);
    await mkdir(dirname(file),{recursive:true});
    await writeFile(file,body,{flag:'wx'});
  }
  await writeFile(join(directory,'SLOT.json'),JSON.stringify(metadata,null,2)+'\n',{flag:'wx'});
  return metadata;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [, ,input,out]=process.argv;
  if(!input||!out)throw Error('node tools/joint/slot.mjs <build> <new directory>');
  const {files,...result}=await makeSlot(input,out);
  console.log(JSON.stringify({...result,count:Object.keys(files).length}));
}

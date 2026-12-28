import {createHash} from 'node:crypto';
import {lstat,readdir,readFile,writeFile,mkdir,mkdtemp,rename,rm} from 'node:fs/promises';
import {dirname,join} from 'node:path';

export const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const sri=bytes=>'sha256-'+createHash('sha256').update(bytes).digest('base64');
export function staticName(name){
  return typeof name==='string' && /^[A-Za-z0-9_/-][A-Za-z0-9_ ./-]*$/.test(name)
    && !name.split('/').some(segment=>!segment||segment.startsWith('.')||segment.endsWith('.')||segment.trim()!==segment)
    && !/\.(?:key|exe|dll|pfx|p12|pk8|pem|sqlite|log|env|toml|db|bak|sh|ps1)$/i.test(name);
}
export function checkCatalog(actual,expected){
  const allowed=new Set(expected),all=new Set(actual);
  if(allowed.size!==expected.length||new Set(expected.map(p=>p.toLowerCase())).size!==allowed.size)
    throw Error('Repeated path in release inventory');
  for(const name of actual){
    if(!staticName(name)||!allowed.has(name))throw Error('Unreviewed asset in public/ · '+name);
  }
  for(const name of expected)if(!all.has(name))throw Error('Missing release asset · '+name);
}
async function list(path,base=''){
  const root=await lstat(path);
  if(!root.isDirectory()||root.isSymbolicLink())throw Error('Expected a real directory · '+path);
  const paths=[];
  for(const dirent of await readdir(path,{withFileTypes:true})){
    const name=base+dirent.name;
    if(dirent.isFile())paths.push(name);
    else if(dirent.isDirectory())paths.push(...await list(join(path,dirent.name),name+'/'));
    else throw Error('Unsafe file type · '+name);
  }
  return paths.sort();
}
function checkText(name,bytes){
  if(!/\.(?:js|mjs|html|css|svg|txt|json|md|webmanifest)$/.test(name))return;
  const text=bytes.toString('utf8');
  if(/-----BEGIN (?:[A-Z0-9 ]* )?PRIVATE KEY-----/.test(text))
    throw Error('Private material in '+name);
  if(name.endsWith('.html')&&/<script\b[^>]*\bsrc\s*=\s*['"]?(?:https?:)?\/\//i.test(text))
    throw Error('Remote script in '+name);
}
export function verifyWorker(publicFiles,uiVersion,hostVersion){
  const bytes=name=>{
    const body=publicFiles.get(name);
    if(!body)throw Error('Missing resource · '+name);
    return body;
  };
  const stock=bytes('assets-v17.json'),worker=bytes('sw.js').toString('utf8');
  const manifest=JSON.parse(stock);
  const declaration=worker.match(/const HASHES = (\[[\s\S]+?\]);/);
  if(!declaration||!worker.includes(`const FILES_HASH = '${sri(stock)}';`))throw Error('Manifest and service worker disagree');
  const hashes=JSON.parse(declaration[1]);
  if(!Array.isArray(manifest)||!manifest.length||!Array.isArray(hashes)||hashes.length!==manifest.length||
    new Set(manifest).size!==manifest.length)throw Error('Invalid shell inventory');
  const unique=new Set();
  for(const [offset,uri] of manifest.entries()){
    if(typeof uri!=='string'||!uri.startsWith('/')||/^\/(?:api\/|updates\/|i\/|sw\.js)/.test(uri))
      throw Error('Non-static URI in offline shell');
    const path=uri.slice(1).split('?')[0];
    if(!staticName(path)||!['/'+path,'/'+path+'?v='+hostVersion].includes(uri))
      throw Error('Invalid compatibility URI · '+uri);
    if(sri(bytes(path))!==hashes[offset])throw Error('Wrong worker digest · '+path);
    unique.add(path);
  }
  const expected='voxora-v'+uiVersion+'-';
  const cache=worker.match(/const CACHE = '([^']+)';/)?.[1];
  const template=worker.replace(/\/\* generated-shell \*\/[\s\S]*?\/\* end-shell \*\//,'');
  const revision=createHash('sha256').update(template).update(stock).update(hashes.join('')).digest('hex').slice(0,20);
  if(cache!==expected+revision)throw Error('Cache revision mismatch');
  const model=bytes('next/headset.glb');
  if(!bytes('next/mesh.js').toString().includes(sri(model).slice(7)))throw Error('Stereo model checksum mismatch');
  const index=bytes('index.html').toString();
  if(!index.includes('/layout.js?v='+hostVersion)||!bytes('layout.js').toString().includes(`const version = '${hostVersion}';`))
    throw Error('UI and .41 loader do not match');
  return {cache,urls:manifest.length,files:unique.size,bytes:[...unique].reduce((n,p)=>n+bytes(p).length,0)};
}

export async function inspectTree(root){
  const protocol=(await readFile(join(root,'VERSION'),'utf8')).trim();
  const ui=JSON.parse(await readFile(join(root,'package.json'),'utf8')).version;
  if(protocol!=='17.0.41'||!/^17\.0\.41-next\.\d+$/.test(ui))throw Error('Unsupported package identity');
  const base=join(root,'public');
  const expected=JSON.parse(await readFile(join(root,'tools/source/public-files.json'),'utf8'));
  const paths=await list(base);
  checkCatalog(paths,expected.files);
  const assets=new Map();
  for(const path of paths){
    const bytes=await readFile(join(base,path));
    checkText(path,bytes);
    if(expected.immutable[path]&&expected.immutable[path]!==hash(bytes))throw Error('Shipped asset changed · '+path);
    assets.set(path,bytes);
  }
  for(const path of Object.keys(expected.immutable))if(!assets.has(path))throw Error('Missing original · '+path);
  return packaged(assets,ui,protocol,Object.keys(expected.immutable).length);
}

export function packaged(assets,ui,protocol,unchanged,details={}){
  for(const [name,value] of assets){
    if(!staticName(name)||!Buffer.isBuffer(value))throw Error('Unexpected asset in final tree · '+name);
    checkText(name,value);
  }
  const offline=verifyWorker(assets,ui,protocol);
  const report={kind:'veynelo-local-ui',ui,protocol,ota:false,assets:assets.size,
    bytes:[...assets.values()].reduce((a,b)=>a+b.length,0),unchanged,offline,...details};
  const files=new Map([...assets].map(([name,bytes])=>['public/'+name,bytes]));
  files.set('VERSION',Buffer.from(protocol+'\n'));
  files.set('BUILD.json',Buffer.from(JSON.stringify(report,null,2)+'\n'));
  const inventory=[...files].map(([name,bytes])=>hash(bytes)+'  '+name+'\n').join('');
  files.set('SHA256SUMS',Buffer.from(inventory));
  return {report,files,name:`veynelo-ui-${ui}-${hash(inventory).slice(0,12)}`};
}
async function sameTree(folder,files){
  const actual=await list(folder);
  if(files.size!==actual.length)return false;
  for(const path of actual){
    const expected=files.get(path);
    if(!expected||!(await readFile(join(folder,path))).equals(expected))return false;
  }
  return true;
}

export async function writeBuild(dest,bundle){
  const {name,files}=bundle;
  await mkdir(dest,{recursive:true});
  const dir=await lstat(dest);
  if(!dir.isDirectory()||dir.isSymbolicLink())throw Error('Unsafe output directory');
  const target=join(dest,name);
  if((await readdir(dest)).includes(name)){
    if(!await sameTree(target,files))throw Error('A previous build differs from its inventory · '+target);
    return target;
  }
  const stage=await mkdtemp(join(dest,'.ui-'));
  try{
    for(const [path,bytes] of files){
      const to=join(stage,path);
      await mkdir(dirname(to),{recursive:true});
      await writeFile(to,bytes,{flag:'wx',mode:0o644});
    }
    if(!await sameTree(stage,files))throw Error('Incomplete staged UI build');
    await rename(stage,target);
    return target;
  }finally{await rm(stage,{recursive:true,force:true});}
}

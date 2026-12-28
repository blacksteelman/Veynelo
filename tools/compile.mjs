// Produce one readable ES module for synchronous app code and one ordered
// stylesheet. No eval, runtime loader, native repacking or remote resources.
import {build,version as compilerVersion} from 'esbuild';
import {readFile} from 'node:fs/promises';
import {join,relative,resolve,sep} from 'node:path';
import {createHash} from 'node:crypto';
import {packaged,staticName} from './ui-package.mjs';
import {renderWorker} from './worker.mjs';

const MODULE=/\.m?js$/;
const STYLES=/<!-- styles -->[\s\S]*?<!-- end-styles -->/;
const RENDER='next/render.css';
const removeVersion=x=>x.split('?')[0];
const nameOf=uri=>removeVersion(uri.slice(1));
const sha=body=>'sha256-'+createHash('sha256').update(body).digest('base64');
function read(assets,name){
  if(!staticName(name)||!assets.has(name))throw Error('Missing approved asset · '+name);
  return assets.get(name);
}
function address(path,source){
  if(!/^(\.{0,2}\/)[a-z0-9._/-]+\.m?js(?:\?v=17\.0\.41)?$/i.test(path)||path.startsWith('//'))
    throw Error('Unexpected module address · '+path);
  const url=new URL(path,'https://local.invalid/'+source);
  const name=url.pathname.slice(1);
  if(!staticName(name)||url.hostname!=='local.invalid')throw Error('Unexpected dependency · '+path);
  return {url:url.pathname+url.search,name,suffix:url.search};
}

// The startup graph shares modules with on-demand dialogs, audio, workers,
// and the public pages. Keep their URLs AND their singleton state, even when
// imported from both sides. Direct imports do not need a second wrapper.
export function separateModules(assets){
  const separate=new Set([
    'layout.js','next/boot.js','next/crop.js','next/crop-worker.js','next/voice-link.js',
    'process-audio-worklet.js','noise-processing.js','noise-gate.js','voice-playback.js',
    'open-in-app.js','download-page.js','support-report.js','music-relay.js',
    'design.js','app-update.js','next/icons.js','next/quick.js'
  ]);
  const imports=new Map();
  for(const [name,bytes] of assets){
    if(!MODULE.test(name)||name.startsWith('vendor/')||name==='sw.js')continue;
    const dependencies=[];
    for(const match of bytes.toString().matchAll(/(from\s*|import\s*\(?\s*)['"](\.{0,2}\/[^'"]+\.m?js(?:\?v=\d+\.\d+\.\d+)?)['"]/g)){
      const target=address(match[2],name).name;
      read(assets,target);
      if(match[1].includes('('))separate.add(target);
      else dependencies.push(target);
    }
    imports.set(name,dependencies);
  }
  for(const name of separate){
    read(assets,name);
    for(const other of imports.get(name)||[])separate.add(other);
  }
  if(separate.has('app.js'))throw Error('Circular dependency into the startup module');
  return separate;
}

// No path is handed to a disk resolver. esbuild sees exactly the byte map
// that passed the same allowlist and hash checks as the unbundled package.
async function compileJS(root,assets,allowed,separate){
  const dir=resolve(root,'public');
  const local=file=>relative(dir,file).split(sep).join('/');
  const notice=await readFile(join(root,'node_modules/esbuild/LICENSE.md'),'utf8');
  if(!notice.startsWith('MIT License')||notice.includes('*/'))throw Error('Review compiler notice');
  const bundled=new Set();
  const plugin={name:'approved-web-assets',setup(ctx){
    ctx.onResolve({filter:/.*/},args=>{
      if(args.kind==='entry-point'){
        if(resolve(dir,args.path)!==join(dir,'app.js')||!allowed.has('/app.js?v=17.0.41'))
          throw Error('Unexpected entry point');
        return {path:join(dir,'app.js')};
      }
      const {url,name,suffix}=address(args.path,local(args.importer));
      read(assets,name);
      if(!allowed.has(url))throw Error('Module is outside the offline inventory · '+url);
      if(name.startsWith('vendor/')||separate.has(name))return {external:true,path:url};
      if(args.kind==='dynamic-import')throw Error('Unclassified lazy module · '+name);
      return {path:join(dir,name),suffix};
    });
    ctx.onLoad({filter:/.*/},args=>{
      const name=local(args.path);
      bundled.add(name);
      return {contents:read(assets,name),loader:'js',resolveDir:dir};
    });
  }};
  const result=await build({
    absWorkingDir:dir,entryPoints:['app.js'],outfile:'startup.js',plugins:[plugin],
    bundle:true,write:false,minify:false,sourcemap:false,platform:'browser',
    format:'esm',target:'es2022',charset:'utf8',legalComments:'inline',
    banner:{js:'/* VEYNELO · ES module build. Compiler helpers.\n'+notice.trim()+'\n*/'},
    logLevel:'silent'
  });
  if(result.warnings.length)throw Error('Review build warnings · '+result.warnings.map(x=>x.text).join('\n'));
  if(result.outputFiles.length!==1||!bundled.has('app.js'))throw Error('Unexpected startup output');
  const code=Buffer.from(result.outputFiles[0].contents);
  if(code.includes('import.meta.url')||code.includes('sourceMappingURL='))throw Error('Preserve path-sensitive modules separately');
  return {code,bundled};
}

export function mergeStyles(assets){
  const index=read(assets,'index.html').toString();
  const block=index.match(STYLES)?.[0];
  if(!block||assets.has(RENDER))throw Error('Use the verified source tree once');
  const list=[...block.matchAll(/<link rel="stylesheet" data-vn-required href="(\/[a-z0-9./-]+\.css(?:\?v=17\.0\.41)?)">/g)].map(x=>nameOf(x[1]));
  if(!list.length||list.length!==block.split('<link').length-1||new Set(list).size!==list.length)
    throw Error('Unexpected stylesheet order');
  const css=list.map(name=>{
    const data=read(assets,name).toString();
    if(/@(import|charset|namespace)\b/i.test(data))throw Error('Handle stylesheet preamble first · '+name);
    // The merged target is a sibling of the NEXT sheets. Stock rules may
    // use only root-relative paths or embedded data in this build.
    for(const match of data.matchAll(/url\(\s*['"]?([^'")\s]+)/gi)){
      const url=match[1];
      if(/^data:|^%23/.test(url))continue;
      if(!/^(?:\.\/|\/)[\w.\-/]+$/.test(url)||url.startsWith('//')||
        (!name.startsWith('next/')&&url.startsWith('.')))throw Error('Unresolved CSS URL · '+name);
      read(assets,url.startsWith('.')?'next/'+url.slice(2):url.slice(1));
    }
    return '/* '+name+' */\n'+data;
  }).join('\n');
  const bytes=Buffer.from(css);
  const link=`<link rel="stylesheet" data-vn-required href="/${RENDER}" integrity="${sha(bytes)}">`;
  const html=index.replace(STYLES,`<!-- styles -->\n  ${link}\n  <!-- end-styles -->`);
  return {html:Buffer.from(html),css:bytes,names:new Set(list)};
}

export async function compileForHost(root,input){
  const source=new Map([...input.files].filter(([name])=>name.startsWith('public/'))
    .map(([name,data])=>[name.slice(7),data]));
  const entries=new Set(JSON.parse(read(source,'assets-v17.json').toString()));
  const separate=separateModules(source);
  const styles=mergeStyles(source);
  const {code,bundled}=await compileJS(root,source,entries,separate);
  const served=new Map(source);
  served.set('index.html',styles.html);
  served.set(RENDER,styles.css);
  served.set('app.js',code);
  // Keep .41 URLs available to older open windows. The new worker only
  // downloads the modules/styles it will actually need after activation.
  for(const uri of entries){
    const name=nameOf(uri);
    if((bundled.has(name)&&name!=='app.js')||styles.names.has(name))entries.delete(uri);
  }
  entries.add('/'+RENDER);
  const {contents,worker}=await renderWorker(entries,input.report.ui,name=>read(served,name));
  served.set('assets-v17.json',Buffer.from(contents));
  served.set('sw.js',Buffer.from(worker));
  const {protocol,ui,unchanged}=input.report;
  return packaged(new Map([...served].sort(([a],[b])=>a<b?-1:a>b?1:0)),ui,protocol,unchanged,
    {delivery:{compiler:'esbuild '+compilerVersion,modules:bundled.size,styleSheets:styles.names.size,
      sourceCache:input.report.offline.cache,minified:false}});
}

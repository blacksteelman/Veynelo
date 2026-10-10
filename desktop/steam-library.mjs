// Read only Steam's installed-game metadata, on an explicitly enabled activity scan.
// Paths remain in the main/native processes. Renderer receives counts and matched names only.
import fs from 'node:fs/promises';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const exec=promisify(execFile),MAX_BYTES=1024*1024,MAX_GAMES=512;

export function parseVdf(text){
  if(typeof text!=='string'||text.length>MAX_BYTES)throw Error('Invalid Steam metadata size');
  const tokens=text.match(/"(?:\\.|[^"\\])*"|[{}]|\/\/[^\r\n]*/g)||[];let index=0;
  const string=token=>{if(!token?.startsWith('"'))throw Error('Invalid Steam metadata');return token.slice(1,-1).replace(/\\([\\"])/g,'$1');};
  function object(depth=0){
    if(depth>12)throw Error('Steam metadata nesting limit');
    const result=Object.create(null);
    while(index<tokens.length){
      const token=tokens[index++];if(token.startsWith('//'))continue;
      if(token==='}'){if(!depth)throw Error('Unexpected closing brace');return result;}
      const key=string(token).toLowerCase();while(tokens[index]?.startsWith('//'))index++;
      const value=tokens[index++];result[key]=value==='{'?object(depth+1):string(value);
    }
    if(depth)throw Error('Unclosed Steam metadata');return result;
  }
  return object();
}
export function gameFromManifest(text,steamapps){
  const data=parseVdf(text).appstate;if(!data||typeof data!=='object')return null;
  const id=data.appid,dir=data.installdir;
  if(!/^\d{1,10}$/.test(id||'')||typeof dir!=='string'||!dir.trim()||/[\\/:\u0000-\u001f]/.test(dir)||dir==='.'||dir==='..')return null;
  const name=String(data.name||'').replace(/[<>\u0000-\u001f]/g,'').trim().slice(0,64);if(!name)return null;
  const common=path.resolve(steamapps,'common'),root=path.resolve(common,dir);
  if(!root.toLowerCase().startsWith(common.toLowerCase()+path.sep))return null;
  return {id,name,root};
}
async function readMetadata(file){const info=await fs.stat(file);if(!info.isFile()||info.size>MAX_BYTES)throw Error('Invalid metadata');return fs.readFile(file,'utf8');}
export async function discoverSteamRoots(){
  const roots=[];
  if(process.platform==='win32')try{
    // ASCII transport avoids the active Windows console code page corrupting non-Latin paths.
    const command="$p=(Get-ItemProperty -LiteralPath 'HKCU:\\Software\\Valve\\Steam' -Name SteamPath -ErrorAction Stop).SteamPath; if($p){[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes([string]$p))}";
    const {stdout}=await exec('powershell.exe',['-NoProfile','-NonInteractive','-Command',command],{windowsHide:true,timeout:5000,maxBuffer:8192});
    const encoded=stdout.trim();if(/^[A-Za-z0-9+/]+=*$/.test(encoded))roots.push(Buffer.from(encoded,'base64').toString('utf8'));
  }catch{}
  const base=process.env['ProgramFiles(x86)']||process.env.ProgramFiles;if(base)roots.push(path.join(base,'Steam'));
  return roots;
}
export function createSteamLibrary({findRoots=discoverSteamRoots,clock=Date.now}={}){
  let cached=null,checkedAt=-Infinity,inflight=null;
  async function scan(){
    const bases=[...new Set((await findRoots()).filter(root=>typeof root==='string'&&path.isAbsolute(root)).map(root=>path.resolve(root)))].slice(0,8);
    const libraries=new Set();let present=false,errors=0;
    for(const base of bases){
      try{if(!(await fs.stat(path.join(base,'steamapps'))).isDirectory())continue;present=true;libraries.add(base);}catch{continue;}
      try{
        const entries=parseVdf(await readMetadata(path.join(base,'steamapps','libraryfolders.vdf'))).libraryfolders||{};
        for(const [key,value] of Object.entries(entries)){
          const folder=typeof value==='string'?value:value?.path;
          if(/^\d+$/.test(key)&&typeof folder==='string'&&path.isAbsolute(folder)&&libraries.size<32)libraries.add(path.resolve(folder));
        }
      }catch(error){if(error.code!=='ENOENT')errors++;}
    }
    const games=[];const seen=new Set();
    for(const base of libraries){
      const steamapps=path.join(base,'steamapps');let entries;
      try{entries=(await fs.readdir(steamapps)).filter(file=>/^appmanifest_\d+\.acf$/i.test(file)).slice(0,MAX_GAMES);}catch{errors++;continue;}
      for(const file of entries){
        if(games.length>=MAX_GAMES)break;
        try{
          const game=gameFromManifest(await readMetadata(path.join(steamapps,file)),steamapps);
          if(!game||file.toLowerCase()!==`appmanifest_${game.id}.acf`||seen.has(game.id))continue;
          if(!(await fs.stat(game.root)).isDirectory())continue;
          seen.add(game.id);games.push(game);
        }catch{errors++;}
      }
    }
    const catalog=Object.fromEntries(games.map(game=>['@steam:'+game.id,game.name]));
    const input=games.map(game=>game.id+'|'+Buffer.from(game.root,'utf8').toString('base64')).join('\n')+'\n';
    return {catalog,input,steamGames:games.length,steamStatus:!present?'not-installed':errors?'partial':'ready'};
  }
  return {async load(force=false){
    if(inflight)return inflight;
    if(!force&&cached&&clock()-checkedAt<60_000)return cached;
    inflight=scan();try{cached=await inflight;checkedAt=clock();return cached;}finally{inflight=null;}
  }};
}

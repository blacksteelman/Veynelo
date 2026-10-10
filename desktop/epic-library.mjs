// Independently implemented reader for Epic's local .item installation metadata.
// No account/session files, network access, recursive game scans or launch commands.
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
const MAX_BYTES=1024*1024,MAX_GAMES=512;
export function epicGameFromManifest(text){
  if(typeof text!=='string'||text.length>MAX_BYTES)throw Error('Invalid Epic metadata size');
  const data=JSON.parse(text.replace(/^\uFEFF/,''));
  if(!data||typeof data!=='object'||data.bIsIncompleteInstall||data.bIsExecutable===false)return null;
  if(data.MainGameAppName&&data.MainGameAppName!==data.AppName)return null; // DLC is not a running game.
  if(Array.isArray(data.AppCategories)&&!data.AppCategories.includes('games'))return null;
  const app=typeof data.AppName==='string'?data.AppName.trim():'';
  const name=typeof data.DisplayName==='string'?data.DisplayName.replace(/[<>\u0000-\u001f]/g,'').trim().slice(0,64):'';
  const location=data.InstallLocation,launch=data.LaunchExecutable;
  if(!app||app.length>256||!name||typeof location!=='string'||typeof launch!=='string')return null;
  // Windows-local absolute paths only. Do not allow metadata to trigger UNC/network access.
  if(!/^[a-z]:[\\/]/i.test(location)||/[\u0000-\u001f]/.test(location)||!launch||!/[.]exe$/i.test(launch)||path.win32.isAbsolute(launch)||/[\u0000-\u001f:]/.test(launch))return null;
  const root=path.win32.resolve(location),parts=root.slice(3).split('\\').filter(Boolean);
  if(parts.length<2||/^(windows|programdata)$/i.test(parts[0])||launch.split(/[\\/]/).includes('..'))return null;
  const executable=path.win32.resolve(root,launch);
  if(!executable.toLowerCase().startsWith(root.toLowerCase()+'\\'))return null;
  const id='@epic:'+createHash('sha256').update(app).digest('hex').slice(0,24);
  return {id,name,root,executable};
}
export function createEpicLibrary({manifestDir=process.env.ProgramData?path.join(process.env.ProgramData,'Epic/EpicGamesLauncher/Data/Manifests'):'',clock=Date.now}={}){
  let cached=null,checkedAt=-Infinity,inflight=null;
  async function scan(){
    const empty=status=>({catalog:{},input:'',epicGames:0,epicStatus:status});
    if(!manifestDir)return empty('not-installed');
    let files;
    try{files=(await fs.readdir(manifestDir)).filter(file=>file.toLowerCase().endsWith('.item')).sort();}
    catch(error){return empty(error.code==='ENOENT'?'not-installed':'error');}
    let errors=files.length>MAX_GAMES;const games=[],seen=new Set(),roots=new Set();
    for(const file of files.slice(0,MAX_GAMES))try{
      const location=path.join(manifestDir,file),stat=await fs.stat(location);
      if(!stat.isFile()||stat.size>MAX_BYTES){errors=true;continue;}
      const game=epicGameFromManifest(await fs.readFile(location,'utf8'));
      if(!game||seen.has(game.id)||roots.has(game.root.toLowerCase()))continue;
      if(!(await fs.stat(game.root)).isDirectory()||!(await fs.stat(game.executable)).isFile())continue;
      seen.add(game.id);roots.add(game.root.toLowerCase());games.push(game);
    }catch{errors=true;}
    return {catalog:Object.fromEntries(games.map(game=>[game.id,game.name])),input:games.map(game=>game.id+'|'+Buffer.from(game.root,'utf8').toString('base64')).join('\n')+'\n',epicGames:games.length,epicStatus:errors?'partial':'ready'};
  }
  return {async load(force=false){
    if(inflight)return inflight;
    if(!force&&cached&&clock()-checkedAt<60_000)return cached;
    inflight=scan();try{cached=await inflight;checkedAt=clock();return cached;}finally{inflight=null;}
  }};
}

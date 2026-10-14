import {createHash} from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs/promises';
// Local registry metadata from the native helper; paths never enter the renderer or server.
export function installedGameRows(output){
  const games=[],seen=new Set();
  for(const row of String(output).split(/\r?\n/).slice(0,1024)){
    const [source,title,location]=row.split('|');if(!['ea','ubisoft','installed'].includes(source))continue;
    const name=Buffer.from(title||'','base64').toString('utf8').replace(/[<>\u0000-\u001f]/g,'').trim().slice(0,64);
    const decoded=Buffer.from(location||'','base64').toString('utf8');
    if(!name||/launcher|anticheat|anti-cheat|redistributable|^(ubisoft connect|ea app|ea desktop|origin)$|updater/i.test(name)||!/^[a-z]:[\\/]/i.test(decoded)||/[\u0000-\u001f]/.test(decoded))continue;
    const root=path.win32.resolve(decoded),parts=root.slice(3).split('\\');
    if(parts.length<2||/^(windows|programdata)$/i.test(parts[0])||seen.has(root.toLowerCase()))continue;
    seen.add(root.toLowerCase());games.push({source,name,root,id:'@installed:'+createHash('sha256').update(root.toLowerCase()).digest('hex').slice(0,24)});
  }return games;
}
export function createInstalledLibrary(scan,{clock=Date.now}={}){
  let cached,at=-Infinity,inflight;
  return {async load(force=false){
    if(inflight)return inflight;if(!force&&cached&&clock()-at<60000)return cached;
    inflight=(async()=>{const games=[];for(const game of installedGameRows(await scan())){try{if((await fs.stat(game.root)).isDirectory())games.push(game);}catch{}}
      return {catalog:Object.fromEntries(games.map(g=>[g.id,g.name])),input:games.map(g=>g.id+'|'+Buffer.from(g.root).toString('base64')).join('\n')+'\n',eaGames:games.filter(g=>g.source==='ea').length,ubisoftGames:games.filter(g=>g.source==='ubisoft').length,installedGames:games.length,installedStatus:'ready'};})();
    try{cached=await inflight;at=clock();return cached;}finally{inflight=null;}
  }};
}

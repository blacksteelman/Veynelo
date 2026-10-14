// Local executable rules + IDs from installed Steam metadata. No titles or command lines.
export const GAME_EXECUTABLES=Object.freeze({
  cs2:'Counter-Strike 2',dota2:'Dota 2',valorant:'VALORANT','valorant-win64-shipping':'VALORANT',
  'fortniteclient-win64-shipping':'Fortnite',r5apex:'Apex Legends',overwatch:'Overwatch 2',
  'league of legends':'League of Legends',rocketleague:'Rocket League',
  gta5:'Grand Theft Auto V',gta5_enhanced:'Grand Theft Auto V',rdr2:'Red Dead Redemption 2',
  cyberpunk2077:'Cyberpunk 2077',eldenring:'ELDEN RING',witcher3:'The Witcher 3',
  bg3:'Baldur’s Gate 3',bg3_dx11:'Baldur’s Gate 3',helldivers2:'HELLDIVERS 2',
  terraria:'Terraria','stardew valley':'Stardew Valley',valheim:'Valheim',rustclient:'Rust',
  minecraft:'Minecraft','minecraft.windows':'Minecraft',robloxplayerbeta:'Roblox',
  genshinimpact:'Genshin Impact',starrail:'Honkai: Star Rail',zenlesszonezero:'Zenless Zone Zero',
  geometrydash:'Geometry Dash',hollow_knight:'Hollow Knight',hades:'Hades',hades2:'Hades II',
  factorio:'Factorio',satisfactory:'Satisfactory','factorygame-win64-shipping':'Satisfactory',
  'deadbydaylight-win64-shipping':'Dead by Daylight','tslgame':'PUBG: BATTLEGROUNDS',
  rainbow6:'Rainbow Six Siege',rainbow6_dx11:'Rainbow Six Siege',warframe_x64:'Warframe',
  destiny2:'Destiny 2',ffxiv_dx11:'FINAL FANTASY XIV',wow:'World of Warcraft',
  pathofexile_x64:'Path of Exile',pathofexilesteam:'Path of Exile',war3:'Warcraft III',
  dontstarve_steam:'Don’t Starve Together',left4dead2:'Left 4 Dead 2',portal2:'Portal 2',
  lethalcompany:'Lethal Company',amongus:'Among Us',phasmophobia:'Phasmophobia',
  ts4_x64:'The Sims 4',ts4:'The Sims 4',bf2042:'Battlefield 2042',bfv:'Battlefield V',bf1:'Battlefield 1',bf4:'Battlefield 4',
  nfsheat:'Need for Speed Heat',nfsunbound:'Need for Speed Unbound',fc25:'EA SPORTS FC 25',fifa23:'FIFA 23',
  acodyssey:'Assassin’s Creed Odyssey',acorigins:'Assassin’s Creed Origins',acvalhalla:'Assassin’s Creed Valhalla',acmirage:'Assassin’s Creed Mirage',
  farcry6:'Far Cry 6',farcry5:'Far Cry 5',farcry4:'Far Cry 4',watchdogs:'Watch Dogs',watchdogs2:'Watch Dogs 2',watchdogslegion:'Watch Dogs: Legion',
  thedivision:'Tom Clancy’s The Division',thedivision2:'Tom Clancy’s The Division 2',grw:'Ghost Recon Wildlands',grb:'Ghost Recon Breakpoint',
  'osu!':'osu!',osu:'osu!',worldoftanks:'World of Tanks',aces:'War Thunder'
});
export function normalizeGameRules(value){
  const result={};if(!value||typeof value!=='object')return result;
  for(const [raw,title] of Object.entries(value).slice(0,32)){
    const exe=raw.toLowerCase().replace(/\.exe$/,'');
    if(!/^[\p{L}\p{N} ._!()-]{1,100}$/u.test(exe)||['java','javaw','node','electron','cmd','powershell','explorer','__proto__','constructor'].includes(exe))continue;
    const name=String(title).replace(/[<>\u0000-\u001f]/g,'').trim().slice(0,64);if(name)result[exe]=name;
  }return result;
}
export function detectedGame(output,previous='',custom={},installed={}) {
  return detectedGameDetails(output,previous,custom,installed).name;
}
export function normalizeGameOverrides(value) {
  const result={};if(!value||typeof value!=='object'||Array.isArray(value))return result;
  for(const [key,item] of Object.entries(value).slice(0,100)){
    if(!/^[\p{L}\p{N}@ ._:!()-]{1,160}$/u.test(key)||['__proto__','constructor','prototype'].includes(key.toLowerCase())||!item||typeof item!=='object')continue;
    const name=String(item.name||'').replace(/[<>\u0000-\u001f]/g,'').trim().slice(0,64);
    const icon=/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]{0,22000}$/.test(item.icon||'')?item.icon:'';
    result[key.toLowerCase()]={name,icon,hidden:item.hidden===true};
  }return result;
}
export function detectedGameDetails(output,previous='',custom={},installed={},preferences={}) {
  const catalog={...GAME_EXECUTABLES,...installed,...normalizeGameRules(custom)},overrides=normalizeGameOverrides(preferences);
  const helper=exe=>/^(steam|steamwebhelper|epicgameslauncher|epicwebhelper|battle\.net|riotclientservices|eadesktop|ealauncher|upc|ubisoftconnect|setup|launcher|crashpad.*|crashreport.*|unitycrashhandler.*|easyanticheat.*|eosoverlayrenderer.*|unins.*)$/.test(exe);
  const matches=String(output).split(/\r?\n/).map(row=>{const parts=row.trim().split('|');parts[0]=parts[0].toLowerCase();parts[4]=(parts[4]||'').toLowerCase();return parts;}).filter(([exe,,, ,actual])=>Object.hasOwn(catalog,exe)&&!helper(actual||exe)&&!overrides[exe]?.hidden&&!overrides[actual]?.hidden);
  matches.sort((a,b)=>(Number(a[2])||Infinity)-(Number(b[2])||Infinity));
  const picked=matches.find(([,focused])=>focused==='1')||matches.find(([exe,,,,actual])=>(overrides[actual]?.name||overrides[exe]?.name||catalog[exe])===previous)||matches[0];
  if(!picked)return {name:'',startedAt:0,icon:''};
  const started=Number(picked[2]);
  const preference=overrides[picked[4]]||overrides[picked[0]]||{};
  return {key:picked[4]||picked[0],name:preference.name||catalog[picked[0]],startedAt:Number.isFinite(started)&&started>0&&started<=Date.now()?started:0,icon:preference.icon||(/^iVBORw0KGgo[A-Za-z0-9+/=]{0,22000}$/.test(picked[3]||'')?'data:image/png;base64,'+picked[3]:'')};
}
export function createActivityMonitor(scan,clock=Date.now){
  let revision=0,inflight=null,enabled=false,joined=false,rules={},overrides={},lastAttempt=-Infinity;
  let state={name:'',status:'disabled',checkedAt:0,error:''};
  const snapshot=()=>({...state,enabled,rules:{...rules},overrides:normalizeGameOverrides(overrides),catalogSize:Object.keys({...GAME_EXECUTABLES,...rules}).length});
  const configure=(next)=>{
    const nextRules=normalizeGameRules(next.rules??rules),nextEnabled=next.enabled??enabled,nextJoined=next.joined??joined;
    const nextOverrides=normalizeGameOverrides(next.overrides??overrides);
    if(nextEnabled!==enabled||nextJoined!==joined||JSON.stringify(nextRules)!==JSON.stringify(rules)||JSON.stringify(nextOverrides)!==JSON.stringify(overrides)){
      revision++;enabled=nextEnabled;joined=nextJoined;rules=nextRules;overrides=nextOverrides;lastAttempt=-Infinity;
      state={name:'',status:!enabled?'disabled':!joined?'outside-room':'waiting',checkedAt:0,error:''};
    }return snapshot();
  };
  async function poll(force=false){
    if(!enabled||!joined)return snapshot();
    if(inflight){await inflight;if(state.status==='waiting')return poll(force);return snapshot();}
    if(!force&&clock()-lastAttempt<3000)return snapshot();
    const generation=revision,catalog={...GAME_EXECUTABLES,...rules};lastAttempt=clock();state.status='scanning';
    inflight=(async()=>{try{
      const result=await scan(Object.keys(catalog),force);if(generation!==revision)return;
      const data=typeof result==='string'?{output:result}:result;
      const game=detectedGameDetails(data.output,state.name,rules,data.catalog,overrides);
      state={...game,status:'ready',checkedAt:clock(),error:'',steamGames:data.steamGames||0,steamStatus:data.steamStatus||'unknown',epicGames:data.epicGames||0,epicStatus:data.epicStatus||'unknown',eaGames:data.eaGames||0,ubisoftGames:data.ubisoftGames||0,installedStatus:data.installedStatus||'unknown'};
    }catch(error){if(generation!==revision)return;state={name:'',status:'error',checkedAt:clock(),error:error?.code==='ENOENT'?'Компонент определения игр отсутствует. Переустанови Desktop.':error?.killed?'Проверка процессов не успела завершиться. Повтори проверку.':'Не удалось проверить запущенные игры. Проверь доступность Desktop-компонента.'};}})();
    try{await inflight;}finally{inflight=null;}return snapshot();
  }
  return {configure,poll,snapshot};
}

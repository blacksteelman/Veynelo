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
export function detectedGameDetails(output,previous='',custom={},installed={}) {
  const catalog={...GAME_EXECUTABLES,...normalizeGameRules(custom),...installed};
  const matches=String(output).split(/\r?\n/).map(row=>{const parts=row.trim().split('|');parts[0]=parts[0].toLowerCase();return parts;}).filter(([exe])=>Object.hasOwn(catalog,exe));
  const picked=matches.find(([,focused])=>focused==='1')||matches.find(([exe])=>catalog[exe]===previous)||matches[0];
  if(!picked)return {name:'',startedAt:0,icon:''};
  const started=Number(picked[2]);
  return {name:catalog[picked[0]],startedAt:Number.isFinite(started)&&started>0&&started<=Date.now()?started:0,icon:/^iVBORw0KGgo[A-Za-z0-9+/=]{0,22000}$/.test(picked[3]||'')?'data:image/png;base64,'+picked[3]:''};
}
export function createActivityMonitor(scan,clock=Date.now){
  let revision=0,inflight=null,enabled=false,joined=false,rules={},lastAttempt=-Infinity;
  let state={name:'',status:'disabled',checkedAt:0,error:''};
  const snapshot=()=>({...state,enabled,rules:{...rules},catalogSize:Object.keys({...GAME_EXECUTABLES,...rules}).length});
  const configure=(next)=>{
    const nextRules=normalizeGameRules(next.rules??rules),nextEnabled=next.enabled??enabled,nextJoined=next.joined??joined;
    if(nextEnabled!==enabled||nextJoined!==joined||JSON.stringify(nextRules)!==JSON.stringify(rules)){
      revision++;enabled=nextEnabled;joined=nextJoined;rules=nextRules;lastAttempt=-Infinity;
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
      const game=detectedGameDetails(data.output,state.name,rules,data.catalog);
      state={...game,status:'ready',checkedAt:clock(),error:'',steamGames:data.steamGames||0,steamStatus:data.steamStatus||'unknown',epicGames:data.epicGames||0,epicStatus:data.epicStatus||'unknown'};
    }catch(error){if(generation!==revision)return;state={name:'',status:'error',checkedAt:clock(),error:error?.code==='ENOENT'?'Компонент определения игр отсутствует. Переустанови Desktop.':error?.killed?'Проверка процессов не успела завершиться. Повтори проверку.':'Не удалось проверить запущенные игры. Проверь доступность Desktop-компонента.'};}})();
    try{await inflight;}finally{inflight=null;}return snapshot();
  }
  return {configure,poll,snapshot};
}

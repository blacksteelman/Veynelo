// Ephemeral, opt-in presence. No account or permanent offline roster is implied.
export function createPresenceStore({random,clock=Date.now,limit=256,ttl=75000,retention=3600000}){
  const sessions=new Map();
  const prune=()=>{for(const [id,item] of sessions)if(clock()-item.seen>retention)sessions.delete(id);};
  function create(name){prune();if(sessions.size>=limit)return null;const item={id:random(),token:random(),name,seen:clock(),away:false,peerId:''};sessions.set(item.id,item);return {id:item.id,token:item.token};}
  function update({id,token},patch){const item=sessions.get(id);if(!item||item.token!==token)return false;Object.assign(item,{name:patch.name||item.name,away:patch.away===true,peerId:patch.peerId||'',seen:clock()});return true;}
  function remove({id,token}){const item=sessions.get(id);if(!item||item.token!==token)return false;sessions.delete(id);return true;}
  function list(){prune();return [...sessions.values()].map(({token,seen,...item})=>({...item,status:clock()-seen>ttl?'offline':item.away?'away':'online'}));}
  return {create,update,remove,list};
}

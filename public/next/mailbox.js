// Local account boundaries for one server origin. This is UI isolation, not
// encryption. Local users with access to the browser profile can read it.
// The host memberKey, avatar and sign-in protocol are deliberately untouched.
const BIND='veynelo-mail:v1:legacy';
const keys=new Set([
  'voxora-notify-history','voxora-channel-drafts','voxora-room-drafts',
  'voxora-saved-messages','voxora-dm-unread','voxora-friend-watch',
  'veynelo-contacts-pin','veynelo-read-positions-v1','voxora-channel-read',
  'voxora-channel-mentions','veynelo-own-channel-at'
]);

// If 17.0.41 was already signed out, there is no verified owner for old
// direct/group content. Leave it at the old key. A later login cannot claim it.
function guestCopy(key,raw) {
  if(['voxora-room-drafts','voxora-channel-read','voxora-channel-mentions','veynelo-own-channel-at'].includes(key))return raw;
  try {
    const data=JSON.parse(raw);
    if(key==='voxora-channel-drafts'&&data&&typeof data==='object')
      return JSON.stringify(Object.fromEntries(Object.entries(data).filter(([name])=>name.startsWith('channel:'))));
    if(key==='voxora-saved-messages')
      return JSON.stringify(data.filter(x=>['channel','room'].includes(x?.kind)));
    if(key==='voxora-notify-history')
      return JSON.stringify(data.filter(x=>['mention','room','event','join'].includes(x?.kind)&&
        !['dm','group','friend-request'].includes(x?.target?.kind)));
  }catch{}
  return null;
}

// Each async operation captures a snapshot. A late callback can never be
// redirected into a subsequently signed-in account.
export function createMailbox(storage) {
  const listeners=new Set();
  function make(user) {
    const verified=user!==undefined;
    const owner=user?'id-'+encodeURIComponent(user):'guest';
    const prefix='veynelo-mail:v1:'+owner+':';
    let inherits=false;
    if(verified) {
      try {
        if(storage.getItem(BIND)===null)storage.setItem(BIND,owner);
        inherits=storage.getItem(BIND)===owner;
      }catch{}
    }
    const temporary=new Map();
    function getItem(name) {
      if(!keys.has(name))return storage.getItem(name);
      if(!verified)return temporary.get(name)??null;
      const value=storage.getItem(prefix+name);
      if(value!==null)return value===''?null:value;
      if(!inherits)return null;
      const raw=storage.getItem(name);
      return user||raw===null?raw:guestCopy(name,raw);
    }
    function setItem(name,value) {
      if(!keys.has(name))storage.setItem(name,value);
      else if(!verified)temporary.set(name,value);
      else storage.setItem(prefix+name,value);
    }
    function removeItem(name) {
      if(!keys.has(name))storage.removeItem(name);
      else if(!verified)temporary.delete(name);
      else if(inherits&&storage.getItem(name)!==null)storage.setItem(prefix+name,'');
      else storage.removeItem(prefix+name);
    }
    function read(name,fallback) {
      try {
        const parsed=JSON.parse(getItem(name));
        if(Array.isArray(fallback))return Array.isArray(parsed)?parsed:fallback;
        return parsed&&typeof parsed==='object'&&!Array.isArray(parsed)?parsed:fallback;
      }catch{return fallback;}
    }
    function write(name,value) {
      try { setItem(name,JSON.stringify(value));return true; }
      catch { return false; }
    }
    return Object.freeze({user,verified,getItem,setItem,removeItem,read,write});
  }
  let current=make();
  return Object.freeze({
    get current(){return current;},
    select(user) {
      const id=user?String(user):'';
      if(current.user===id)return;
      const previous=current;
      current=make(id);
      for(const update of listeners)update(current,previous);
    },
    subscribe(callback){listeners.add(callback);return ()=>listeners.delete(callback);}
  });
}

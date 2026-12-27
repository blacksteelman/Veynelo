// Large animated avatars belong in IndexedDB, not synchronous localStorage.
export function avatarStorage(value) {
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open('voxora-media',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('profile');
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{
      const db=request.result,write=value!==undefined,tx=db.transaction('profile',write?'readwrite':'readonly');
      const task=write?tx.objectStore('profile').put(value,'avatar'):tx.objectStore('profile').get('avatar');
      tx.oncomplete=()=>{db.close();resolve(write?value:task.result);};
      tx.onerror=()=>{db.close();reject(tx.error);};tx.onabort=tx.onerror;
    };
  });
}
export function validAvatarSource(value,limit=28_000_000){
  return typeof value==='string'&&((value.length<=limit&&/^data:image\/(?:png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(value))||/^\/api\/avatars\/[a-f0-9]{64}\.(?:png|jpeg|webp|gif)$/.test(value));
}

// Resolve one source of truth only after the transaction completes. Changing
// theme, room layout or performance mode must never erase the legacy fallback.
export async function readAvatar(storage,media=avatarStorage) {
  const key='voxora-avatar-data';
  const legacy=storage.getItem(key);
  const saved=await media();
  let result='';
  if(typeof saved==='string'&&(!saved||validAvatarSource(saved)))result=saved;
  else if(validAvatarSource(legacy)){
    await media(legacy);
    result=legacy;
  }
  // A second window may have changed the old profile during the transaction.
  if(legacy&&storage.getItem(key)===legacy&&validAvatarSource(legacy)){
    try {storage.removeItem(key);} catch { /* retry the cleanup next launch */ }
  }
  return result;
}

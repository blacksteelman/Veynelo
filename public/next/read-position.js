// Per verified local account and server origin. Store no text, contacts,
// credentials or attachment details. These are reading bookmarks only.
// The server's dm.readAt means "the other party has read this far".
const KEY='veynelo-read-positions-v1';
const LIMIT=256;
const usable=at=>Number.isSafeInteger(at)&&at>0;
function load(store) {
  const positions=store.read(KEY,{});
  return Array.isArray(positions)?{}:positions;
}
export function readPosition(store,key,legacy=0){
  const value=load(store)[key];
  if(value&&typeof value.id==='string'&&value.id.length<=100&&usable(value.at))
    return {id:value.id,at:value.at};
  return usable(legacy)?{id:'',at:legacy}:null;
}
export function recordRead(store,key,message){
  if(!message?.id||!usable(message.at)||!key||!store.verified)return false;
  const positions=load(store);
  const {id,at}=message;
  const before=positions[key];
  if(before?.id===id||before?.at>at)return false;
  delete positions[key];
  positions[key]={id,at};
  const keys=Object.keys(positions);
  for(let i=0;i<keys.length-LIMIT;i++)delete positions[keys[i]];
  return store.write(KEY,positions);
}

export function unreadBoundary(messages,position,gap,canRead){
  if(!position||!messages.length)return null;
  const index=position.id?messages.findIndex(m=>m.id===position.id):-1;
  // Do not treat a history page as all new when an older cursor is missing.
  if(index<0&&messages[0].at>position.at)return null;
  let first=null,count=0,unloaded=false;
  for(let i=index+1;i<messages.length;i++){
    const m=messages[i];
    if(index<0&&m.at<=position.at)continue;
    if(gap&&m.at>=gap.until&&position.at<gap.until)unloaded=true;
    if(!canRead(m))continue;
    if(!unloaded&&!first)first=m.id;
    count++;
  }
  if(first)return {first,count:unloaded?0:count,anchor:null};
  if(index>=0&&unloaded)return {first:null,count:0,anchor:position.id};
  return null;
}

// Room options return the whole room. Serialize same-session writes to prevent an
// older response replacing a newer title/limit when the network changes order.
function reflects(room,changes){
  return Object.entries(changes).every(([key,value])=>{
    if(!Object.hasOwn(room,key))return false;
    if(key==='design'&&value&&typeof value==='object')
      return Object.keys(value).every(field=>room.design?.[field]===value[field]);
    return room[key]===value;
  });
}
export function optionWriter({state,auth,api,apply,notify}) {
  let tail=Promise.resolve(),owner='';
  const pending=new WeakSet();
  return function write(changes,message,{button,rollback,success,tone='good',notice}={}){
    const id=state.selfId;
    const roomId=state.roomId;
    const session=()=>id&&state.phase==='room'&&state.selfId===id&&state.roomId===roomId;
    const allowed=()=>session()&&state.roomOwnerId===id;
    if(!allowed()||button&&pending.has(button))return Promise.resolve(false);
    if(button){
      pending.add(button);button.setAttribute('aria-busy','true');button.disabled=true;
    }
    if(owner!==id){owner=id;tail=Promise.resolve();}
    const run=async()=>{
      try{
        if(!allowed())return false;
        const result=await api('/api/room/options',{...auth(),...changes},{signal:AbortSignal.timeout(10000)});
        if(!allowed())return false;
        const room=result?.room;
        if(!room||room.ownerPeerId!==id)throw Error('Сервер не подтвердил изменение комнаты.');
        apply(room);
        if(!reflects(room,changes))
          throw Error('Сервер вернул другое значение. Проверь параметры комнаты.');
        success?.(room);
        if(message)notify(message,tone,notice);
        return true;
      }catch(error){
        if(session()) {
          rollback?.();
          notify(error?.name==='TimeoutError'?'Сервер долго не отвечает. Проверь состояние комнаты.':
            error?.message||'Настройки комнаты не сохранены.','warn');
        }
        return false;
      }finally{
        if(button){pending.delete(button);button.removeAttribute('aria-busy');button.disabled=!allowed();}
      }
    };
    tail=tail.then(run,run);
    return tail;
  };
}
export function timedInvitation(made,base){
  if(!/^\/i\/[a-f0-9]{24}$/.test(made?.path)||made?.ok!==true||!Number.isSafeInteger(made.expiresAt)||made.expiresAt<1)
    throw Error('Сервер не подтвердил временную ссылку.');
  return new URL(made.path,base).href;
}

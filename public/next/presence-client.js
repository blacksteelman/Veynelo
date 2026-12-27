// Preserve the .41 create/heartbeat/hide contract, serialize writes, and
// keep visibility opt-in. The local room roster requires no public request.
export function createPresenceClient({state,render,notify,openProfile,read,inputAge}){
  const key='voxora-presence-visible';
  const tab='voxora-presence-session';
  let enabled=false,session=null,loaded=false,error='',people=[];
  try{enabled=localStorage.getItem(key)==='1';session=JSON.parse(sessionStorage.getItem(tab)||'null');}catch{}
  if(!session?.id||!session?.token)session=null;
  let pending=null,change=false,refreshQueued=false,lastSync=0,otherTab=false;
  // Persist the user's wish to stop advertising immediately. Keep the old
  // session in this tab until the server has confirmed the hide.
  let removing=!enabled&&!!session;
  function forget(){
    session=null;
    try{sessionStorage.removeItem(tab);}catch{}
  }
  const save=()=>{
    try{localStorage.setItem(key,enabled?'1':'0');}
    catch{notify('Не удалось сохранить выбор видимости на этом устройстве.','warn');}
  };
  async function post(body){
    const response=await fetch('/api/presence',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(body),signal:AbortSignal.timeout(7000)});
    if(response.status===401)forget();
    const data=await response.json();
    if(!response.ok)throw Error(data.error||'Не удалось обновить статус');
    return data;
  }
  async function writeStatus(){
    if(!session){
      const data=await post({action:'create',name:state.name});
      if(!data?.id||!data.token)throw Error('Не получена сессия присутствия');
      session={id:data.id,token:data.token};
      try{sessionStorage.setItem(tab,JSON.stringify(session));}catch{}
    }
    await post({...session,name:state.name,
      away:state.phase!=='room'&&inputAge()>300000&&!state.speaking,
      voice:state.selfId?{peerId:state.selfId,token:state.token}:null});
    lastSync=Date.now();
  }
  async function hide(){
    if(!session)return;
    try{await post({...session,action:'hide'});}
    catch(e){if(session)throw e;}
    forget();
  }
  async function tick(heartbeat){
    if(!enabled&&session)await hide();
    if(!enabled)removing=false;
    if(enabled&&state.name.trim()&&(heartbeat||!session||Date.now()-lastSync>=14000))await writeStatus();
    if(!read())return;
    const response=await fetch('/api/presence',{cache:'no-store',signal:AbortSignal.timeout(7000)});
    if(!response.ok)throw Error('Список недоступен');
    const data=await response.json();
    people=Array.isArray(data.people)?data.people.filter(p=>typeof p?.name==='string'):[];
    loaded=true;error='';
  }
  function refresh(heartbeat=true){
    if(change||pending){
      refreshQueued=true;
      return pending;
    }
    if(!read()&&!enabled&&!session){if(removing){removing=false;render();}return;}
    pending=tick(heartbeat).catch(e=>{
      error=e.message==='Список заполнен'?'Список на сервере заполнен.':'Список обновится автоматически, когда связь восстановится.';
    }).finally(()=>{
      pending=null;
      render();
      if(refreshQueued&&!change){refreshQueued=false;refresh();}
    });
    render();
    return pending;
  }
  async function toggle(){
    if(change)return;
    if(!enabled&&!state.name.trim()){
      notify('Укажи имя в профиле, затем включи видимость на сервере.','neutral');
      openProfile();return;
    }
    change=true;
    const on=!enabled&&!removing;
    if(!on){enabled=false;removing=!!session||!!pending;save();}
    render();
    try{
      // Finish a publish before hiding it. Do not flash "hidden" before
      // the server has accepted a removal.
      if(pending)await pending;
      if(on)await writeStatus();
      if(on&&!otherTab){enabled=true;save();}
      else{await hide();removing=false;}
      error='';
    }catch{
      if(on&&session){try{await hide();}catch{/* retry on the next tick */}}
      removing=!enabled&&!!session;
      notify(removing?'Сервер не подтвердил скрытие. Повторим автоматически.':
          'Не удалось включить видимость. Проверь связь и попробуй снова.','warn');
    }finally{
      change=false;otherTab=false;
      const repeat=refreshQueued;
      refreshQueued=false;
      render();if(!removing)void refresh(repeat);
    }
  }
  function departure(){
    if(session){
      const body=enabled?{...session,name:state.name,away:true}:{...session,action:'hide'};
      navigator.sendBeacon('/api/presence',new Blob([JSON.stringify(body)],{type:'application/json'}));
    }
  }
  function onStorage(event){
    if((event.key!==key&&event.key!==null)||event.newValue==='1')return;
    otherTab=change;enabled=false;removing=!!session||!!pending;
    render();refresh(false);
  }
  return {refresh,toggle,departure,onStorage,info:()=>({people,error,loaded,busy:!!pending,change,enabled,removing,self:session?.id})};
}

export function createServerPresence({state,esc,icon,openProfile,notify,socialFor=()=>''}){
  let people=[],error='',loaded=false,busy=false,pending=false,visibilityBusy=false,enabled=localStorage.getItem('voxora-presence-visible')==='1',session=null,lastInput=Date.now(),filter='online';
  try{session=JSON.parse(sessionStorage.getItem('voxora-presence-session')||'null');}catch{}
  const status={online:'В сети',away:'Нет на месте',offline:'Не в сети'};
  async function post(body){const response=await fetch('/api/presence',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(7000)});const data=await response.json();if(!response.ok){if(response.status===401){session=null;sessionStorage.removeItem('voxora-presence-session');}throw Error(data.error||'Не удалось обновить статус');}return data;}
  async function refresh(){
    if(busy){pending=true;return;}busy=true;
    document.querySelectorAll('[data-server-presence]').forEach(updateBusy);
    try{
      if(enabled&&state.name.trim()){
        if(!session){session=await post({action:'create',name:state.name});sessionStorage.setItem('voxora-presence-session',JSON.stringify(session));}
        if(!enabled){await post({...session,action:'hide'});session=null;sessionStorage.removeItem('voxora-presence-session');return;}
        await post({...session,name:state.name,away:state.phase!=='room'&&Date.now()-lastInput>300000&&!state.speaking,voice:state.selfId?{peerId:state.selfId,token:state.token}:null});
      }
      const response=await fetch('/api/presence',{cache:'no-store',signal:AbortSignal.timeout(7000)});if(!response.ok)throw Error('Список людей недоступен');
      const data=await response.json();people=Array.isArray(data.people)?data.people:[];error='';loaded=true;
    }catch(e){
      error=e.message==='Список заполнен'?'Список на сервере заполнен.':'Список обновится автоматически, когда связь восстановится.';
    }finally{busy=false;paint();if(pending){pending=false;void refresh();}}
  }
  async function toggle(){
    if(visibilityBusy)return;
    if(!enabled&&!state.name.trim()){notify('Укажи имя в профиле, затем включи видимость на сервере.','neutral');openProfile();return;}
    visibilityBusy=true;
    paint();
    try{if(enabled&&session){await post({...session,action:'hide'});session=null;sessionStorage.removeItem('voxora-presence-session');}enabled=!enabled;localStorage.setItem('voxora-presence-visible',enabled?'1':'0');paint();await refresh();}
    catch{notify('Не удалось изменить видимость. Повтори попытку.','warn');}
    finally{visibilityBusy=false;paint();}
  }
  // Contact-card fields (shown only by the «Зона» theme; other themes keep the one-line row).
  function pdaFields(p){
    const state=p.status==='offline'?'не в сети':p.status==='away'?'нет на месте':p.room?(p.speaking?'говорит':'в разговоре'):'в сети';
    const link=p.room?(p.deafened?'звук выкл':p.muted?'микрофон выкл':'на связи'):'—';
    const rows=[['группа',p.room?esc(p.room.title):'одиночка'],['статус',state],['связь',link],['занятие',p.activity?.enabled?esc(p.activity.name):'—']];
    return `<dl class="presence-fields">${rows.map(([k,v])=>`<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
  }
  function gameImage(activity){const value=String(activity?.icon||'');return value.length<=22050&&/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$/.test(value)?`<img class="game-icon" src="${value}" alt="">`:icon('game');}
  function listMarkup(list,online){
    const games=new Map();
    for(const p of online){
      if(p.activity?.enabled){
        const name=p.activity.name;
        games.set(name,(games.get(name)||0)+1);
      }
    }
    return `<div class="presence-list">${list.map(p=>`<article class="presence-person" data-status="${esc(p.status)}"><span class="presence-monogram" aria-hidden="true" style="--av-h:${[...String(p.name)].reduce((h,ch)=>(h*31+ch.codePointAt(0))%360,7)}">${esc(Array.from(p.name).slice(0,2).join("").toUpperCase())}<i></i></span><div><b title="${esc(p.name)}">${esc(p.name)}${socialFor(p)}</b><small>${p.status==='offline'?'Не в сети':p.room?`${p.deafened?'Звук выключен':p.muted?'Микрофон выключен':p.speaking?'Говорит':'В разговоре'} · ${esc(p.room.title)}`:status[p.status]||'В сети'}</small>${p.activity?.enabled?`<span class="presence-game">${gameImage(p.activity)} ${esc(p.activity.name)}${games.get(p.activity.name)>1?` <em>${games.get(p.activity.name)} играют</em>`:''}</span>`:''}${pdaFields(p)}</div></article>`).join('')}</div>`;
  }
  // Keep controls mounted across polling, filter changes and social updates.
  function setup(root){
    root.innerHTML=`<header class="presence-heading">
      <h2>Люди сервера</h2>
      <button type="button" data-presence-refresh aria-label="Обновить список людей" title="Обновить список">${icon('refresh')}</button>
    </header>
    <div class="presence-visibility">
      <label><span>Показывать меня в сети</span><input type="checkbox" data-presence-visible aria-describedby="presence-privacy"></label>
      <small id="presence-privacy"></small>
    </div>
    <div class="presence-tabs" role="group" aria-label="Фильтр статусов">
      <button type="button" data-presence-filter="online">В сети<span data-presence-count></span></button>
      <button type="button" data-presence-filter="all">Недавние</button>
    </div>
    <div class="presence-results">
      <div class="presence-message" role="status"></div>
      <button type="button" hidden data-presence-refresh>Повторить</button>
      <div data-presence-rows></div>
    </div>
    <details class="presence-footnote"><summary>Как работают статусы</summary>
      <p>Список обновляется каждые 15 секунд. После пяти минут без действий вне звонка статус меняется на «Нет на месте».</p>
      <p>В «Недавних» видны люди за последний час. При перезапуске сервера список очищается.</p>
    </details>`;
    const checkbox=root.querySelector('[data-presence-visible]');
    checkbox.onchange=()=>{checkbox.checked=enabled;void toggle();};
    for(const button of root.querySelectorAll('[data-presence-refresh]')){
      button.onclick=()=>{if(!busy)void refresh();};
    }
    for(const button of root.querySelectorAll('[data-presence-filter]')){
      button.onclick=()=>{filter=button.dataset.presenceFilter;paint();};
    }
  }
  function updateBusy(root){
    root.querySelector('.presence-results')?.setAttribute('aria-busy',String(busy));
    for(const button of root.querySelectorAll('[data-presence-refresh]')){
      button.setAttribute('aria-disabled',String(busy));
    }
  }
  function paint(){
    const online=people.filter(p=>p.status!=='offline');
    const list=filter==='all'?people:online;
    const message=error?`<b>Статусы недоступны</b><p>${esc(error)}</p>`
      :!loaded?'Получаем статусы…'
      :list.length?''
      :filter==='all'?'<b>Нет недавних статусов</b><p>Здесь сохраняются открытые статусы за последний час.</p>'
      :'<b>Пока нет статусов</b><p>Здесь видны только те, кто включил видимость на сервере.</p>';
    const markup=message?'':listMarkup(list,online);
    for(const root of document.querySelectorAll('[data-server-presence]')){
      if(!root.querySelector('.presence-results'))setup(root);
      const checkbox=root.querySelector('[data-presence-visible]');
      checkbox.checked=enabled;
      checkbox.setAttribute('aria-disabled',String(visibilityBusy));
      const hint=root.querySelector('#presence-privacy');
      const privacy=enabled?'Твоё имя видно всем на сервере даже вне звонка.':'Если включить, все на сервере увидят твоё имя даже вне звонка.';
      if(hint.textContent!==privacy)hint.textContent=privacy;
      const count=root.querySelector('[data-presence-count]');
      count.textContent=loaded&&!error&&online.length?' '+online.length:'';
      for(const button of root.querySelectorAll('[data-presence-filter]')){
        button.setAttribute('aria-pressed',String(filter===button.dataset.presenceFilter));
      }
      const retry=root.querySelector('.presence-results [data-presence-refresh]');
      if(!error&&document.activeElement===retry)root.querySelector('.presence-heading button').focus({preventScroll:true});
      retry.hidden=!error;
      if(root._presenceMessage!==message){
        root.querySelector('.presence-message').innerHTML=message;
        root._presenceMessage=message;
      }
      if(root._presenceMarkup!==markup){
        root.querySelector('[data-presence-rows]').innerHTML=markup;
        root._presenceMarkup=markup;
      }
      updateBusy(root);
    }
  }
  for(const type of ['pointerdown','keydown'])document.addEventListener(type,()=>{lastInput=Date.now();},{passive:true});
  window.addEventListener('pagehide',()=>{if(enabled&&session)navigator.sendBeacon('/api/presence',new Blob([JSON.stringify({...session,name:state.name,away:true})],{type:'application/json'}));});
  setInterval(refresh,15000);
  return {mount(){paint();void refresh();},refresh,repaint:()=>paint(),people:()=>people};
}

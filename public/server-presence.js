export function createServerPresence({state,esc,icon,openProfile,notify,socialFor=()=>''}){
  let people=[],error='',loaded=false,busy=false,pending=false,visibilityBusy=false,enabled=localStorage.getItem('voxora-presence-visible')==='1',session=null,lastInput=Date.now(),filter='online';
  try{session=JSON.parse(sessionStorage.getItem('voxora-presence-session')||'null');}catch{}
  const status={online:'В сети',away:'Нет на месте',offline:'Не в сети'};
  async function post(body){const response=await fetch('/api/presence',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(7000)});const data=await response.json();if(!response.ok){if(response.status===401){session=null;sessionStorage.removeItem('voxora-presence-session');}throw Error(data.error||'Не удалось обновить статус');}return data;}
  async function refresh(){
    if(busy){pending=true;return;}busy=true;
    try{
      if(enabled&&state.name.trim()){
        if(!session){session=await post({action:'create',name:state.name});sessionStorage.setItem('voxora-presence-session',JSON.stringify(session));}
        if(!enabled){await post({...session,action:'hide'});session=null;sessionStorage.removeItem('voxora-presence-session');return;}
        await post({...session,name:state.name,away:state.phase!=='room'&&Date.now()-lastInput>300000&&!state.speaking,voice:state.selfId?{peerId:state.selfId,token:state.token}:null});
      }
      const response=await fetch('/api/presence',{cache:'no-store',signal:AbortSignal.timeout(7000)});if(!response.ok)throw Error('Список людей недоступен');
      const data=await response.json();people=Array.isArray(data.people)?data.people:[];error='';loaded=true;
    }catch(e){error=e.message||'Сервер недоступен';}finally{busy=false;paint();if(pending){pending=false;void refresh();}}
  }
  async function toggle(){
    if(visibilityBusy)return;
    if(!enabled&&!state.name.trim()){notify('Укажи имя в профиле, затем включи видимость на сервере.','neutral');openProfile();return;}
    visibilityBusy=true;
    try{if(enabled&&session){await post({...session,action:'hide'});session=null;sessionStorage.removeItem('voxora-presence-session');}enabled=!enabled;localStorage.setItem('voxora-presence-visible',enabled?'1':'0');paint();await refresh();}catch(e){notify(e.message,'warn');}finally{visibilityBusy=false;paint();}
  }
  // Contact-card fields (shown only by the «Зона» theme; other themes keep the one-line row).
  function pdaFields(p){
    const state=p.status==='offline'?'не в сети':p.status==='away'?'нет на месте':p.room?(p.speaking?'говорит':'в разговоре'):'в сети';
    const link=p.room?(p.deafened?'звук выкл':p.muted?'микрофон выкл':'на связи'):'—';
    const rows=[['группа',p.room?esc(p.room.title):'одиночка'],['статус',state],['связь',link],['занятие',p.activity?.enabled?esc(p.activity.name):'—']];
    return `<dl class="presence-fields">${rows.map(([k,v])=>`<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
  }
  function gameImage(activity){const value=String(activity?.icon||'');return value.length<=22050&&/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$/.test(value)?`<img class="game-icon" src="${value}" alt="">`:icon('game');}
  function markup(){
    const online=people.filter(p=>p.status!=='offline'),list=filter==='all'?people:online;
    const games=new Map();for(const p of online){if(p.activity?.enabled){const name=p.activity.name;games.set(name,(games.get(name)||0)+1);}}
    return `<header class="presence-heading"><div><span class="desk-eyebrow">Люди сервера</span><h2>Участники <small>${loaded&&!error?online.length:'—'}</small></h2></div><button type="button" data-presence-refresh aria-label="Обновить список людей">${icon('refresh')}</button></header>
    <div class="presence-visibility"><label><input type="checkbox" data-presence-visible ${enabled?'checked':''}><span>Показывать меня в сети</span></label><small>Имя видно всем на этом сервере, даже вне звонка.</small></div>
    <div class="presence-tabs" role="group" aria-label="Фильтр участников"><button data-presence-filter="online" aria-pressed="${filter==='online'}">Сейчас</button><button data-presence-filter="all" aria-pressed="${filter==='all'}">Недавние</button></div>
    ${error?`<div class="presence-empty" role="status"><b>Не удалось обновить</b><p>${esc(error)}</p><button data-presence-refresh>Повторить</button></div>`:!loaded?'<p class="presence-empty" role="status">Получаем статусы…</p>':list.length?`<div class="presence-list">${list.map(p=>`<article class="presence-person" data-status="${esc(p.status)}"><span class="presence-monogram" aria-hidden="true" style="--av-h:${[...String(p.name)].reduce((h,ch)=>(h*31+ch.codePointAt(0))%360,7)}">${esc(p.name.slice(0,2).toUpperCase())}<i></i></span><div><b>${esc(p.name)}${socialFor(p)}</b><small>${p.status==='offline'?'Не в сети':p.room?`${p.deafened?'Звук выключен':p.muted?'Микрофон выключен':p.speaking?'Говорит':'В разговоре'} · ${esc(p.room.title)}`:status[p.status]||'В сети'}</small>${p.activity?.enabled?`<span class="presence-game">${gameImage(p.activity)} ${esc(p.activity.name)}${games.get(p.activity.name)>1?` <em>${games.get(p.activity.name)} играют</em>`:''}</span>`:''}${pdaFields(p)}</div></article>`).join('')}</div>`:`<div class="presence-empty"><span>${icon('users')}</span><b>Пока тихо</b><p>Здесь появятся участники публичных комнат и люди, включившие видимость.</p></div>`}
    <details class="presence-footnote"><summary>Как работают статусы</summary><p>Обновляются каждые 15 с. «Нет на месте» — нет действий в VEYNELO пять минут. Недавние — за последний час; после перезапуска сервера список очищается.</p></details>`;
  }
  function paint(){for(const root of document.querySelectorAll('[data-server-presence]')){
    const html=markup();if(root._presenceMarkup===html&&root._presenceBusy===visibilityBusy)continue;
    const active=root.contains(document.activeElement)?document.activeElement:null,focused=active?.dataset.presenceFilter,visibility=active?.hasAttribute('data-presence-visible'),expanded=root.querySelector('details')?.open;
    root._presenceMarkup=html;root._presenceBusy=visibilityBusy;root.innerHTML=html;root.querySelector('details').open=Boolean(expanded);
    const checkbox=root.querySelector('[data-presence-visible]');checkbox.onchange=()=>{checkbox.checked=enabled;void toggle();};checkbox.disabled=visibilityBusy;
    root.querySelectorAll('[data-presence-refresh]').forEach(b=>b.onclick=refresh);root.querySelectorAll('[data-presence-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.presenceFilter;paint();});
    if(focused)root.querySelector(`[data-presence-filter="${focused}"]`)?.focus({preventScroll:true});else if(visibility)checkbox.focus({preventScroll:true});
  }}
  for(const type of ['pointerdown','keydown'])document.addEventListener(type,()=>{lastInput=Date.now();},{passive:true});
  window.addEventListener('pagehide',()=>{if(enabled&&session)navigator.sendBeacon('/api/presence',new Blob([JSON.stringify({...session,name:state.name,away:true})],{type:'application/json'}));});
  setInterval(refresh,15000);
  return {mount(){paint();void refresh();},refresh,repaint:()=>paint(),people:()=>people};
}

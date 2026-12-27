import {callRoster} from './next/roster.js';
import {createPresenceClient} from './next/presence-client.js';
import {normalizeQuery,visibleRecords} from './next/roster-search.js';
import {portrait} from './next/portrait.js';
import {moveSelection} from './next/interactions.js';

export function createServerPresence({state,esc,icon,openProfile,openPerson,notify,socialFor,speaking}){
  let root=null,visible=false,lastInput=Date.now(),filter='online',lastMode='',limit=60,term='';
  const roster=callRoster({state,marks:socialFor,open:openPerson,speaking});
  const server=createPresenceClient({state,openProfile,
    // The in-panel live region is the durable notice. A transient copy
    // would cover the retry action and outlive a successful second attempt.
    notify:(message,tone)=>{if(!visible||!server.info().removing)notify(message,tone);},
    inputAge:()=>Date.now()-lastInput,
    render:paint,read:()=>visible&&!document.hidden&&filter!=='call'});
  const labels={online:'В сети',away:'Нет на месте',offline:'Не в сети'};
  const find=selector=>root.querySelector(selector);
  function pdaFields(p){
    const tag=p.status==='offline'?'не в сети':p.status==='away'?'нет на месте':p.room?(p.speaking?'говорит':'в разговоре'):'в сети';
    const link=p.room?(p.deafened?'звук выкл':p.muted?'микрофон выкл':'на связи'):'—';
    const rows=[['группа',p.room?esc(p.room.title):'одиночка'],['статус',tag],['связь',link],['занятие',p.activity?.enabled?esc(p.activity.name):'—']];
    return `<dl class="presence-fields">${rows.map(([k,v])=>`<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
  }
  function gameImage(activity){
    const value=String(activity?.icon||'');
    return value.length<=22050&&/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$/.test(value)?
      `<img class="game-icon" src="${value}" loading="lazy" alt="">`:icon('game');
  }
  function publicRows(list,online,self){
    const games=new Map();
    for(const p of online)if(p.activity?.enabled){
      const name=p.activity.name;
      games.set(name,(games.get(name)||0)+1);
    }
    return list.map(p=>{
      const own=!!self&&self===p.id;
      const status=Object.hasOwn(labels,p.status)?p.status:'offline';
      const activity=p.activity?.enabled?p.activity:null;
      const room=p.room?.title;
      const text=status==='offline'||!room?labels[status]:
        `${p.deafened?'Звук выключен':p.muted?'Микрофон выключен':p.speaking?'Говорит':'В разговоре'} · ${room}`;
      return `<article class="presence-person" data-status="${status}">
        ${portrait(p.name,own?state.avatarData:'',status,40)}
        <div><b dir="auto" title="${esc(p.name)}">${esc(p.name)}${own?' · ты':''}</b>
          <small title="${esc(text)}">${esc(text)}</small>
          ${activity?`<span class="presence-game">${gameImage(activity)} ${esc(activity.name)}${games.get(activity.name)>1?` <em>${games.get(activity.name)} играют</em>`:''}</span>`:''}
          ${pdaFields(p)}</div></article>`;
    }).join('');
  }
  function setup(inRoom){
    root.classList.add('vn-people');
    root.innerHTML=`<header class="presence-heading">
      <h2>Люди</h2>
      <button type="button" data-presence-refresh aria-label="Обновить список людей" title="Обновить список">${icon('refresh')}</button>
      <button type="button" data-presence-close aria-label="Закрыть список людей" title="Закрыть">${icon('close')}</button>
    </header>
    <label class="vn-people-search">${icon('search')}<input type="search" maxlength="64" placeholder="Найти человека" aria-label="Найти человека, комнату или игру"></label>
    <div class="presence-tabs" role="group" aria-label="Фильтр статусов">
      ${inRoom?'<button type="button" data-presence-filter="call">В звонке<span data-call-count></span></button>':''}
      <button type="button" data-presence-filter="online">В сети<span data-presence-count></span></button>
      <button type="button" data-presence-filter="all">Недавние</button>
    </div>
    <div class="presence-results" tabindex="0" aria-label="Список людей" role="region">
      <div class="presence-message" role="status"></div>
      <button type="button" hidden data-presence-refresh>Повторить</button>
      <div data-presence-rows></div>
      <button type="button" hidden data-presence-more>Показать ещё</button>
    </div>
    <div class="presence-visibility">
      <label><span>Показывать меня в сети</span><input type="checkbox" data-presence-visible aria-describedby="presence-privacy"></label>
      <small id="presence-privacy" role="status"></small>
      <button type="button" data-hide-again hidden>Повторить скрытие</button>
      <details class="presence-footnote"><summary>Как работают статусы</summary>
        <p>Открытые статусы обновляются каждые 15 секунд. После пяти минут без действий вне звонка твой статус меняется на «Нет на месте».</p>
        <p>В «Недавних» видны люди за последний час. При перезапуске сервера список очищается.</p>
        ${inRoom?'<p>Участники одного звонка всегда видят друг друга. Переключатель управляет видимостью на всём сервере.</p>':''}
      </details>
    </div>`;
    const checkbox=find('[data-presence-visible]');
    find('[data-hide-again]').onclick=()=>server.toggle();
    checkbox.onchange=()=>{checkbox.checked=server.info().enabled;void server.toggle();};
    for(const button of root.querySelectorAll('[data-presence-refresh]')){
      button.onclick=()=>{if(!server.info().busy)server.refresh(false);};
    }
    find('[data-presence-close]').onclick=()=>{
      const button=document.getElementById(inRoom?'roomPresenceToggle':'lobbyPresenceToggle');
      button?.click();button?.focus({preventScroll:true});
    };
    find('[data-presence-more]').onclick=()=>{limit+=60;paint();};
    const search=find('[type=search]');
    search.oninput=()=>{term=normalizeQuery(search.value);resetList();};
    search.onkeydown=e=>{
      if(e.key==='Escape'&&search.value){
        e.stopPropagation();e.preventDefault();search.value='';search.oninput();
      }
    };
    const tabs=find('.presence-tabs');
    const options=Array.from(tabs.querySelectorAll('button'));
    for(const button of options){
      button.onclick=()=>{
        if(button.dataset.presenceFilter===filter)return;
        filter=button.dataset.presenceFilter;
        moveSelection(tabs,resetList);
        if(filter!=='call')server.refresh(false);
      };
      button.onkeydown=e=>{
        const at=options.indexOf(button),n=options.length;
        const target={ArrowRight:(at+1)%n,ArrowLeft:(at+n-1)%n,Home:0,End:n-1}[e.key];
        if(!Number.isInteger(target))return;
        e.stopPropagation();e.preventDefault();
        options[target].focus({preventScroll:true});options[target].click();
      };
    }
  }
  function resetList(){
    limit=60;
    find('.presence-results').scrollTop=0;
    paint();
  }
  function set(node,text){if(node&&node.textContent!==text)node.textContent=text;}
  function paint(){
    if(!root?.isConnected)return;
    const {people,error,loaded,busy,enabled,change,removing,self}=server.info();
    const call=filter==='call';
    const online=people.filter(p=>p.status!=='offline');
    const checkbox=find('[data-presence-visible]');
    checkbox.checked=enabled;checkbox.indeterminate=removing;
    checkbox.setAttribute('aria-checked',removing?'mixed':String(enabled));
    const retryHide=find('[data-hide-again]');
    if(document.activeElement===retryHide&&(change||!removing||busy))checkbox.focus({preventScroll:true});
    retryHide.hidden=!removing||change||busy;
    root.classList.toggle('vn-hiding',removing);
    checkbox.setAttribute('aria-disabled',String(change));
    set(find('#presence-privacy'),removing?(busy||change?'Ждём подтверждение скрытия…':'Статус ещё может быть виден. Повторим скрытие автоматически.'):enabled?'Твоё имя видно всем на сервере даже вне звонка.':'Если включить, на всём сервере будет видно твоё имя, даже вне звонка.');
    set(find('[data-presence-count]'),!call&&loaded&&!error?' '+online.length:'');
    set(find('[data-call-count]'),call?' '+state.participants.size:'');
    for(const button of root.querySelectorAll('[data-presence-filter]')){
      const selected=filter===button.dataset.presenceFilter;
      button.setAttribute('aria-pressed',String(selected));button.tabIndex=selected?0:-1;
    }
    find('.presence-results').setAttribute('aria-busy',String(!call&&busy));
    for(const button of root.querySelectorAll('[data-presence-refresh]'))button.setAttribute('aria-disabled',String(busy));
    find('.presence-heading [data-presence-refresh]').hidden=call;
    const retry=find('.presence-results [data-presence-refresh]');
    if(!error&&document.activeElement===retry)find('.presence-heading [data-presence-refresh]').focus({preventScroll:true});
    retry.hidden=call||!error;
    const more=find('[data-presence-more]');
    const target=find('[data-presence-rows]');
    let total=0;
    if(call){
      if(target.dataset.list!=='call'){target.replaceChildren();target.dataset.list='call';delete target._prev;}
      if(visible)total=roster.render(target,term);
    }else{
      if(target.dataset.list==='call'){roster.clear();target.replaceChildren();target.dataset.list='public';}
      const list=error?[]:visibleRecords(people,filter,term);
      total=list.length;
      const markup=publicRows(list.slice(0,limit),online,self);
      if(target._prev!==markup){target.innerHTML=markup;target._prev=markup;}
    }
    more.hidden=call||limit>=total;
    const message=!call&&error?`<b>Статусы недоступны</b><p>${esc(error)}</p>`:
      !call&&!loaded?'Получаем статусы…':total||call&&!visible?'':
      term?'<b>Совпадений нет</b><p>Попробуй сократить запрос.</p>':
      filter==='all'?'<b>Нет недавних статусов</b><p>Здесь сохраняются открытые статусы за последний час.</p>':
      call?'<b>Участников пока нет</b>':'<b>Пока нет статусов</b><p>Здесь видны только те, кто включил видимость на сервере.</p>';
    if(root._message!==message){
      find('.presence-message').innerHTML=message;root._message=message;
    }
  }
  const observer=new IntersectionObserver(items=>{
    for(const item of items){
      if(item.target!==root)continue;
      visible=item.isIntersecting;
      if(visible){paint();if(filter!=='call')server.refresh(false);}
    }
  });
  function mount(){
    const target=document.querySelector('[data-server-presence]');
    const inRoom=!!target?.closest('.room-shell');
    const mode=inRoom?'room':'lobby';
    if(root!==target){
      observer.disconnect();roster.clear();
      visible=false;root=target;
      if(!root)return;
      if(mode!==lastMode)filter=inRoom?'call':'online';
      lastMode=mode;term='';limit=60;
      setup(inRoom);observer.observe(root);
    }
    paint();
    if(server.info().enabled)server.refresh();
  }
  for(const type of ['pointerdown','keydown'])document.addEventListener(type,()=>{lastInput=Date.now();},{passive:true});
  window.addEventListener('pagehide',server.departure);
  window.addEventListener('storage',server.onStorage);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&visible){paint();server.refresh(false);}});
  setInterval(server.refresh,15000);
  return {mount,refresh:server.refresh,repaint:paint,people:()=>server.info().people,
    refreshCall(){if(filter==='call'&&visible)paint();},
    update(p){if(filter==='call'&&visible)roster.update(p);}};
}

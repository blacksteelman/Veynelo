import {anchorSurface} from './anchor.js';
import {icon} from './icons.js';
import {portrait} from './portrait.js';

const names={watch:'Открыт плеер',preview:'Миниатюра',off:'Плеер закрыт',unknown:'Просмотр неизвестен'};
const order=Object.keys(names);
const put=(el,value)=>{if(el.textContent!==value)el.textContent=value;};

// The list describes player selection. It never infers presence from a
// running decoder, RTP counters, window focus or time spent on the page.
export function bindAudience(slot,{state,interest}){
  const button=document.createElement('button');
  button.type='button';
  button.dataset.screenAudience='';
  button.setAttribute('aria-haspopup','dialog');
  button.setAttribute('aria-expanded','false');
  button.hidden=true;
  button.innerHTML=icon('eye')+'<span></span>';
  slot.querySelector('.vn-video-stats').before(button);
  const count=button.lastElementChild;
  let open=null,rows=new Map();
  function close(focus=false){
    if(!open)return;
    open.events.abort();
    open.stop?.();
    open.panel.remove();
    rows.clear();open=null;
    button.setAttribute('aria-expanded','false');
    button.removeAttribute('aria-controls');
    if(focus&&button.isConnected&&!button.hidden)button.focus({preventScroll:true});
  }
  function update(mine=slot.dataset.owner===state.selfId){
    button.hidden=!mine;
    if(!mine){close();return;}
    const list=[];
    for(const p of state.participants.values()){
      if(p.id===state.selfId)continue;
      const ready=state.peers.get(p.id)?.pc?.connectionState==='connected'&&state.signalingOnline;
      list.push({p,status:ready?interest.status(p.id):'unknown'});
    }
    const n=list.filter(e=>e.status==='watch').length;
    const unknown=list.filter(e=>e.status==='unknown').length;
    const mini=list.filter(e=>e.status==='preview').length;
    put(count,unknown===list.length&&unknown?'—':String(n));
    button.title=`Открыли плеер · ${n}. Миниатюра · ${mini}. Статус неизвестен · ${unknown}`;
    button.setAttribute('aria-label','Зрители. '+button.title);
    if(!open)return;
    list.sort((a,b)=>order.indexOf(a.status)-order.indexOf(b.status));
    const {target,empty}=open;
    empty.hidden=list.length>0;
    for(const [id,entry] of rows)if(!state.participants.has(id)){
      entry.el.remove();rows.delete(id);
    }
    list.forEach(({p,status},i)=>{
      let row=rows.get(p.id);
      const name=p.name||'Участник',src=p.profile?.avatarData||'';
      if(!row||row.name!==name||row.src!==src){
        row?.el.remove();
        const el=document.createElement('li');
        el.innerHTML=portrait(name,src,'',32)+'<b dir="auto"></b><span></span>';
        const label=el.querySelector('b');
        label.title=label.textContent=name;
        row={el,name,src};
        rows.set(p.id,row);
      }
      const el=row.el;
      el.dataset.status=status;
      put(el.lastElementChild,names[status]);
      if(target.children[i]!==el)target.insertBefore(el,target.children[i]||null);
    });
  }
  function show(){
    if(open){close(true);return;}
    const panel=document.createElement('section');
    panel.id='vnAudience';
    panel.tabIndex=-1;
    panel.setAttribute('role','dialog');
    panel.setAttribute('aria-labelledby','vnAudienceTitle');
    panel.innerHTML=`<header><h3 id="vnAudienceTitle">Зрители</h3>
        <button type="button" aria-label="Закрыть список">${icon('close')}</button></header>
      <p>Показано, у кого открыт плеер. Старые версии не сообщают об этом.</p>
      <p data-empty>В комнате пока только ты.</p>
      <ul aria-label="Режимы просмотра"></ul>`;
    (document.fullscreenElement||document.body).append(panel);
    const events=new AbortController();
    const {signal}=events;
    open={panel,events,target:panel.querySelector('ul'),empty:panel.querySelector('[data-empty]')};
    button.setAttribute('aria-expanded','true');
    button.setAttribute('aria-controls',panel.id);
    const outside=e=>{if(!button.contains(e.target)&&!panel.contains(e.target))close();};
    document.addEventListener('pointerdown',outside,{signal,capture:true});
    document.addEventListener('focusin',outside,{signal,capture:true});
    document.addEventListener('keydown',e=>{
      if(e.key==='Escape'){
        e.preventDefault();e.stopImmediatePropagation();close(true);
      }
    },{capture:true,signal});
    document.addEventListener('fullscreenchange',()=>close(),{signal});
    panel.querySelector('button').onclick=()=>close(true);
    update();
    if(open)open.stop=anchorSurface(panel,button,{placement:'bottom-end',gap:8,
      ready:()=>panel.focus({preventScroll:true}),detached:()=>close()});
  }
  button.onclick=show;
  return {update,destroy(){close();button.remove();}};
}

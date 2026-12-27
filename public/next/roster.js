import {normalizeQuery} from './roster-search.js';
import {escapeText as esc} from './controls.js';
import {icon} from './icons.js';
import {portrait} from './portrait.js';

const status=(p,live)=>p.deafened?'Звук выключен':p.muted?'Микрофон выключен':live?'Говорит':'В разговоре';

// This list comes only from the authorized voice session. Public presence
// ids are unrelated, even when the server returns identical display names.
export function callRoster({state,speaking,open,marks}){
  const rows=new Map();
  let list=null;
  function update(p){
    const row=rows.get(p.id);
    if(!row)return;
    const live=!p.muted&&!p.deafened&&speaking(p);
    const label=status(p,live);
    if(row.label.textContent!==label){
      row.label.textContent=label;
      row.node.classList.toggle('speaking',live);
      row.device.innerHTML=icon(p.deafened?'volumeOff':p.muted?'micOff':live?'waves':'mic');
    }
  }
  function entry(peer){
    const node=document.createElement('button');
    node.className='vn-roster-peer';node.type='button';
    node.dataset.presencePeer=peer.id;
    node.innerHTML=`<span class="vn-roster-face"></span><span class="vn-roster-text"><b dir="auto"></b><small></small></span>
      <span class="vn-roster-device" aria-hidden="true"></span>${icon('arrow')}`;
    node.onclick=()=>{if(state.participants.has(peer.id))open(peer.id,node);};
    const row={
      node,face:node.firstElementChild,title:node.querySelector('b'),label:node.querySelector('small'),
      device:node.querySelector('.vn-roster-device')
    };
    rows.set(peer.id,row);
    return row;
  }
  function render(target,query){
    if(target!==list){clear();list=target;}
    const active=new Set();
    let index=0;
    for(const p of state.participants.values()){
      if(query&&!normalizeQuery(p.name).includes(query))continue;
      const self=p.id===state.selfId;
      const row=rows.get(p.id)||entry(p);
      const src=self?state.avatarData:p.profile?.avatarData||'';
      const social=marks(p);
      const owner=p.id===state.roomOwnerId;
      if(row.name!==p.name||row.src!==src){
        row.face.innerHTML=portrait(p.name,src,'',40);
        row.src=src;
      }
      if(row.name!==p.name||row.tags!==social||row.owner!==owner){
        row.title.innerHTML=esc(p.name)+(self?' · ты':'')+social+(owner?`<span class="vn-roster-owner" title="Хозяин комнаты" aria-label="Хозяин комнаты">${icon('crown')}</span>`:'');
        row.title.title=p.name;
        row.name=p.name;row.tags=social;row.owner=owner;
      }
      active.add(p.id);
      const at=target.children[index++]||null;
      if(row.node!==at)target.insertBefore(row.node,at);
      update(p);
    }
    for(const [id,row] of rows)if(!active.has(id)){row.node.remove();rows.delete(id);}
    return active.size;
  }
  function clear(){rows.clear();list=null;}
  return {render,clear,update};
}

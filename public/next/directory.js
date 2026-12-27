import {roomTile} from '../brand.js';
import {icon} from './icons.js';
import {escapeText as esc,menuKeys} from './controls.js';
import {portrait} from './portrait.js';
import {moveSelection} from './interactions.js';

const normalize=text=>String(text??'').normalize('NFKC').trim().toLocaleLowerCase('ru-RU').replaceAll('ё','е');
const peopleOf=room=>!room.protected&&Array.isArray(room.people)?room.people:[];
export function filterRoomDirectory(rooms,query='',filter='all',stars) {
  const words=normalize(query).split(/\s+/).filter(Boolean);
  return rooms.filter(room=>{
    if(filter==='active'&&!room.active || filter==='empty'&&room.active || filter==='saved'&&!stars?.has(room.id))return false;
    if(!words.length)return true;
    const fields=[room.title,room.topic,room.id,...peopleOf(room).flatMap(p=>[p.name,p.activity?.enabled?p.activity.name:''])];
    const haystack=normalize(fields.join(' '));
    return words.every(word=>haystack.includes(word));
  });
}

const filters={all:'Все',active:'Активные',empty:'Свободные',saved:'Избранные'};
export function catalogue(owner){
  return `<div class="vn-catalogue">
    <div class="vn-catalogue-find">
      <label>${icon('search')}<input class="vn-bare" data-directory-search type="search" placeholder="Поиск по комнатам" aria-label="Комната, тема, участник или игра" autocomplete="off" maxlength="120"></label>
      <button class="vn-catalogue-button" type="button" data-directory-refresh title="Обновить" aria-label="Обновить комнаты">${icon('refresh')}</button>
    </div>
    <div class="vn-catalogue-tabs" role="group" aria-label="Показать комнаты">
      ${Object.entries(filters).map(([key,value])=>`<button type="button" data-directory-filter="${key}" aria-pressed="false">${value}<span></span></button>`).join('')}
    </div>
    <div data-directory-list role="region" aria-label="Комнаты"></div>
    <footer><span data-directory-count role="status"></span>${owner?'<button type="button" data-delete-current-room>Удалить текущую комнату</button>':''}</footer>
  </div>`;
}
export function catalogueRow(room,{current,status,full,favourite,joining}) {
  const access=room.closed?'Вход закрыт':full?'Заполнена':room.protected?'По паролю':room.listenOnly?'Только слушать':'';
  const people=peopleOf(room);
  const id=esc(room.id),title=esc(room.title||room.id);
  const disabled=joining||!current&&(room.closed||full);
  const hint=current?'Вернуться к разговору':status;
  const flags=[room.sharing?`${icon('screen')} Экран`:'',access?esc(access):''].filter(Boolean);
  const person=p=>`<span class="vn-catalogue-person" data-speaking="${!!p.speaking}">
    ${portrait(p.name,p.avatar,'',20)}<span dir="auto">${esc(p.name)}${p.activity?.enabled&&p.activity.name?` <small>· ${esc(p.activity.name)}</small>`:''}</span>
    ${p.speaking?`${icon('waves')}<span class="vn-sr">говорит</span>`:''}</span>`;
  const description=[room.topic,room.id].filter(Boolean).join(' · ');
  const favouriteLabel=(favourite?'Убрать из избранного':'В избранное')+' · '+title;
  return `<article class="vn-catalogue-row" data-current="${current}" data-room-key="${id}">
    <button type="button" data-directory-room="${id}" title="${esc(hint)}" ${current?'aria-current="true"':''} ${disabled?'disabled':''}>
      ${roomTile(room,{size:'m',active:room.active,lock:room.protected})}
      <span class="vn-catalogue-title">
        <b dir="auto">${title}</b>
        <span title="${esc(description)}" dir="auto">${esc(description)}</span>
      </span>
      <span class="vn-catalogue-slots">${icon('users')}${esc(room.participants)}<small>/ ${esc(room.maxParticipants)}</small></span>
      <span class="vn-catalogue-join">${current?'Ты здесь':''}${!disabled&&!current?icon('arrow'):''}</span>
      ${flags.length||people.length?`<span class="vn-catalogue-details">${flags.map(f=>`<span class="vn-catalogue-flag">${f}</span>`).join('')}${people.map(person).join('')}</span>`:''}
    </button>
    <button type="button" class="vn-catalogue-button" data-directory-fav="${id}" aria-pressed="${favourite}" aria-label="${favouriteLabel}" title="${favouriteLabel}">${icon('star')}</button>
  </article>`;
}

// Leave focused controls, decoded portraits and the scroll anchor in place on
// periodic updates. Only rows with changed server data need fresh contents.
const cache=new WeakMap();
export function patchCatalogue(list,markup,bind){
  const previous=cache.get(list);
  if(previous?.markup===markup)return;
  const root=document.createElement('template');
  root.innerHTML=markup;
  const active=list.ownerDocument.activeElement;
  const focusId=active?.dataset.directoryRoom||active?.dataset.directoryFav;
  const focusAttr=active?.dataset.directoryFav?'directoryFav':'directoryRoom';
  const scroll=list.scrollTop;
  const rows=new Map();
  for(const item of root.content.querySelectorAll('[data-room-key]')){
    const key=item.dataset.roomKey;
    const html=item.outerHTML;
    const old=previous?.rows.get(key);
    if(old?.html===html&&old.el.isConnected){
      item.replaceWith(old.el);
      rows.set(key,old);
    }else rows.set(key,{el:item,html});
  }
  list.replaceChildren(root.content);
  cache.set(list,{markup,rows});
  bind();
  if(focusId){
    const row=rows.get(focusId)?.el;
    const match=row&&[...row.querySelectorAll('button')].find(b=>b.dataset[focusAttr]===focusId&&!b.disabled);
    (match||list.closest('.vn-catalogue')?.querySelector('input'))?.focus({preventScroll:true});
  }
  list.scrollTop=scroll;
}
export function bindCatalogue(wrap,{query,search,filter,refresh}){
  const field=wrap.querySelector('[data-directory-search]');
  const list=wrap.querySelector('[data-directory-list]');
  const tabs=wrap.querySelector('.vn-catalogue-tabs');
  const reset=()=>{list.scrollTop=0;};
  field.value=query;
  field.oninput=()=>{search(field.value);reset();};
  field.onkeydown=e=>{
    if(e.isComposing||e.altKey||e.ctrlKey||e.metaKey)return;
    const buttons=list.querySelectorAll('[data-directory-room]:not(:disabled)');
    if(e.key==='ArrowDown'&&buttons.length){e.preventDefault();buttons[0].focus();}
    if(e.key==='Enter'&&buttons.length===1&&field.value.trim()){e.preventDefault();buttons[0].click();}
  };
  list.onkeydown=e=>{
    const room=e.target.closest('[data-directory-room]');
    if(!room)return;
    if(e.key==='ArrowUp'&&list.querySelector('[data-directory-room]:not(:disabled)')===room){e.preventDefault();field.focus();return;}
    menuKeys(e,list,'[data-directory-room]:not(:disabled)');
  };
  for(const button of tabs.querySelectorAll('button'))button.onclick=()=>{
    moveSelection(tabs,()=>filter(button.dataset.directoryFilter));reset();
  };
  const repeat=wrap.querySelector('[data-directory-refresh]');
  repeat.onclick=async()=>{
    if(repeat.getAttribute('aria-busy')==='true')return;
    repeat.setAttribute('aria-busy','true');
    try{await refresh();}finally{repeat.removeAttribute('aria-busy');}
  };
  field.focus({preventScroll:true});
}

// Use the live participant map for the current call. The discovery list can
// lag behind SSE and an in-room lock must never look like a free room.
export function inlineEntry(room,state){
  const current=room.id===state.roomId&&state.phase==='room';
  const count=current?state.participants.size:Math.max(0,Math.trunc(Number(room.participants))||0);
  const cap=Math.max(0,Math.trunc(Number(room.maxParticipants))||0);
  const seats=cap?`${count} из ${cap}`:String(count);
  const full=cap>0&&count>=cap;
  const locked=current?state.roomClosed:room.closed;
  const note=locked?'Вход закрыт':full?'Мест нет':room.protected?'По паролю':current?'Ты здесь':'';
  const detail=`${room.title}, ${note?note+', ':''}участников ${seats}`;
  const showStatus=Boolean(note||count);
  const status=note&&note!=='Ты здесь'?note:(current?'В разговоре':'В комнате');
  return `<button type="button" data-directory-room="${esc(room.id)}" ${(locked||full)&&!current?'disabled':''}
      class="${current?'current':''}" aria-label="${esc(detail)}" title="${esc(detail)}"${current?' aria-current="location"':''}>
    <span class="inline-room-tile">${roomTile(room,{size:'s',active:count>0,lock:room.protected||locked})}</span>
    <span class="vn-inline-room-label"><b>${esc(room.title)}</b>${showStatus?`<small>${status} <span>${count}${cap?'/'+cap:''}</span></small>`:''}</span>
    ${!showStatus&&cap?`<span class="vn-room-seats">${count}/${cap}</span>`:''}
  </button>`;
}

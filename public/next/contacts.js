import {makeContacts,selectContact} from './contact-index.js';
import {escapeText as esc} from './controls.js';
import {segments,bindSegments,selectSegment} from './segments.js';
import {portrait} from './portrait.js';
import {identityHead} from './identity.js';
import {beforeMove,afterMove,reveal} from './move.js';
import {icon} from './icons.js';
import {copyText} from '../chat-rich.js';

const choices=[['all','Все'],['online','В сети'],['groups','Беседы'],['requests','Заявки']];
const empty={online:'Сейчас никого нет в сети',groups:'У тебя пока нет бесед',requests:'Нет активных заявок',all:'Добавь первого друга по имени аккаунта'};
const stamp=x=>x.dataset.contact;
const splitAt='(max-width:740px)';
const shortcut=(action,glyph,label,pressed='')=>`<button type="button" data-book-act="${action}" title="${esc(label)}"
    aria-label="${esc(label)}" ${pressed===''?'':`aria-pressed="${pressed}"`}>${icon(glyph)}</button>`;
const command=(action,glyph,name,main=false)=>`<button type="button" class="${main?'primary-button':'secondary-button'}"
    aria-label="${esc(name)}" title="${esc(name)}" data-book-act="${action}">${icon(glyph)}<span>${esc(name)}</span></button>`;
const face=entry=>portrait(entry.name,entry.avatar,entry.online||entry.room?'online':'offline',40);
const peopleFor=(group,friends)=>group.members.map(m=>friends.get(m.id)||m);

function rowMarkup({key,type,entry,line,pin,watch,newItem},selected) {
  const group=type==='group';
  return `<button type="button" role="option" data-contact="${esc(key)}" aria-selected="${selected}" tabindex="${selected?0:-1}">
    ${group?`<i class="vn-book-group">${icon('usersRound')}</i>`:type==='person'?face(entry):portrait(entry.name,entry.avatar,'',40)}
    <span class="vn-book-text"><b dir="auto">${esc(entry.name)}</b><small dir="auto">${esc(line)}</small></span>
    ${pin?`<span class="vn-book-pin" aria-label="В избранном">${icon('star')}</span>`:''}
    ${watch?`<span data-watch-mark aria-label="Оповещения включены">${icon('bell')}</span>`:''}
    ${newItem?'<i class="vn-book-new" aria-label="Новые события"></i>':''}
  </button>`;
}
function description(item,{view,localTime}) {
  if(!item){
    const me=view.account;
    return `${identityHead(me.name,me.card,true,null,me.profile?.avatarData)}
      <div class="vn-book-info">
        <h3>Твой профиль</h3>
        <p>Чтобы тебя нашли на этом сервере, отправь друзьям имя аккаунта.</p>
        ${command('copy','copy','Скопировать имя',true)}
        ${command('me','profile','Изменить профиль')}
      </div>`;
  }
  const {type,entry:x,pin,watch}=item;
  if(type==='person'){
    const mutual=view.groups.filter(group=>group.members.some(m=>m.id===x.id));
    const time=localTime(x.card?.tz);
    const presence=x.activity?.name;
    const status=x.card?.status?.text;
    return `${identityHead(x.name,x.card,x.online,x.room,x.avatar)}
      <div class="vn-book-info">
        <div class="vn-book-person">
          ${command('write','chat','Написать',true)}
          ${shortcut('pin','star',pin?'Убрать из избранного':'В избранное',pin)}
          ${shortcut('watch',watch?'bell':'bellOff',watch?'Не сообщать о появлении':'Сообщать о появлении',watch)}
        </div>
        ${status?`<p class="vn-book-status" dir="auto">${esc(status)}</p>`:''}
        ${x.card?.about?`<p dir="auto">${esc(x.card.about)}</p>`:''}
        ${x.room?`<button type="button" class="vn-book-room" data-book-act="join">
          ${icon('headphones')}<span><small>Войти в комнату</small><b dir="auto">${esc(x.room.title)}</b></span>${icon('arrow')}</button>`:''}
        ${time?`<span class="vn-book-fact">${icon('clock')}${esc(time)}</span>`:''}
        ${presence?`<span class="vn-book-fact">${icon('gamepad')}${esc(presence)}</span>`:''}
        ${command('profile','contact','Профиль и заметка')}
        ${mutual.length?`<section class="vn-in-common"><h4>Общие беседы</h4>${mutual.map(g=>`<button type="button" data-shared-chat="${esc(g.id)}">${icon('usersRound')}<span dir="auto">${esc(g.name)}</span>${icon('chevronRight')}</button>`).join('')}</section>`:''}
      </div>`;
  }
  if(type==='group'){
    const friends=new Map(view.friends.map(f=>[f.id,f]));
    const members=peopleFor(x,friends);
    return `<div class="vn-book-info vn-book-party">
      <span class="vn-book-fact">${icon('usersRound')}Беседа · ${members.length}</span>
      <h3 dir="auto">${esc(x.name)}</h3>
      ${command('group','chat','Открыть беседу',true)}
      <ul>${members.map(m=>`<li>${portrait(m.name,m.avatar||m.profile?.avatarData,'',32)}
        <b dir="auto">${esc(m.name)}</b>${m.id===view.account.id?'<small>Ты</small>':''}</li>`).join('')}</ul>
      ${command('manage','settings','Участники и название')}
    </div>`;
  }
  return `<div class="vn-book-info vn-book-invite">
    ${portrait(x.name,x.avatar,'',56)}
    <h3 dir="auto">${esc(x.name)}</h3>
    <p>${type==='accept'?'Хочет добавить тебя в друзья':'Заявка отправлена. Ждём ответа.'}</p>
    ${type==='accept'?command('accept','check','Принять',true)+command('decline','close','Отклонить'):''}
  </div>`;
}

// One column in a small window, a master/detail pair on desktop. All commands
// delegate to existing account controllers. No polling or duplicate event stream.
export function contactsDesk({snapshot,bindDialog,actions,done}) {
  const small=matchMedia(splitAt);
  const previous=document.activeElement;
  const wrap=document.createElement('div');
  wrap.className='modal-bg conv-dialog-bg vn-book-bg';
  wrap.innerHTML=`<section class="modal vn-book" role="dialog" aria-modal="true" aria-labelledby="vnBookTitle">
    <header>
      <h2 id="vnBookTitle">Друзья</h2><span class="vn-online-copy"></span>
      <div class="vn-book-buttons">
        ${command('newGroup','usersRound','Беседа')}
        ${command('add','userPlus','Добавить',true)}
        ${shortcut('close','close','Закрыть')}
      </div>
    </header>
    <form class="vn-book-add" hidden>
      <input maxlength="28" required autocomplete="off" aria-label="Имя аккаунта" placeholder="Имя аккаунта друга">
      <button type="submit" class="primary-button">Отправить заявку</button>
      ${shortcut('cancel','close','Отменить')}
    </form>
    <div class="vn-book-stale" role="status" hidden>
      <span>Не удалось обновить список. Сведения о комнатах могли измениться.</span>
      ${command('retry','refresh','Обновить')}
    </div>
    <div class="vn-book-warning" role="alert" hidden></div>
    <div class="vn-book-split">
      <section class="vn-book-index" aria-label="Контакты">
        <div class="vn-book-search"><label>${icon('search')}
          <input type="search" placeholder="Имя, комната или статус" aria-label="Поиск в списке" autocomplete="off" maxlength="120">
        </label>${shortcut('fresh','newMail','Только новые',false)}</div>
        ${segments('vnBookFilter','Показывать контакты',choices,'all')}
        <div class="vn-book-rows" role="listbox" aria-label="Друзья и беседы"></div>
        <div class="vn-book-fallback" hidden role="status"></div>
      </section>
      <div class="vn-book-detail">
        <button type="button" data-book-act="back">${icon('chevron')}К списку</button>
        <div class="vn-book-content"></div>
      </div>
    </div>
    <span class="vn-book-sr" role="status"></span>
  </section>`;
  const $=s=>wrap.querySelector(s),book=$('.vn-book'),list=$('.vn-book-rows'),filter=$('#vnBookFilter');
  const page=$('.vn-book-content'),input=$('.vn-book-search input'),request=$('.vn-book-add');
  const info=$('.vn-book-sr'),warning=$('.vn-book-warning'),fallback=$('.vn-book-fallback');
  const addButton=$('[data-book-act=add]'),freshButton=$('[data-book-act=fresh]');
  const buttons=()=>Array.from(list.querySelectorAll('[data-contact]'));
  const current=()=>list.querySelector('[aria-selected=true]');
  let selected='',scope='all',fresh=false,visible=[],detailKey='',layoutKey='',busy=false,reading=false;
  const chosen=()=>visible.find(item=>item.key===selected);
  const active=()=>wrap.isConnected;
  function close(){
    if(!active())return;
    small.removeEventListener('change',layout);
    wrap.remove();
    done();
    (previous?.isConnected&&previous!==document.body?previous:document.querySelector('[data-contacts]'))?.focus({preventScroll:true});
  }
  function focusRow() {
    const row=current();
    (row||input).focus({preventScroll:true});
    row?.scrollIntoView({block:'nearest',behavior:'instant'});
  }
  function layout(){
    const detail=Boolean(chosen());
    book.dataset.detail=String(detail);
    book.dataset.reading=String(detail&&reading&&small.matches);
    if(small.matches&&page.contains(document.activeElement)&&!reading)focusRow();
  }
  function showDetail(focus=false) {
    const item=chosen(),source=snapshot();
    const activeAct=page.contains(document.activeElement)?document.activeElement.dataset.bookAct:'';
    const key=item?JSON.stringify([item.key,item.entry,item.pin,item.watch,item.type==='person'?
      [source.localTime(item.entry.card?.tz),source.view.groups.map(g=>[g.id,g.name,g.members.some(m=>m.id===item.entry.id)])]:'']):
      JSON.stringify(source.view.account);
    const changed=key!==detailKey;
    if(changed){
      detailKey=key;
      const top=page.scrollTop;
      page.innerHTML=description(item,source);
      page.scrollTop=activeAct?top:0;
    }
    const join=page.querySelector('[data-book-act=join]');
    if(join)join.disabled=source.stale;
    if(focus)reading=true;
    layout();
    if(changed&&item&&(!small.matches||reading)&&!activeAct)reveal(page,'menu','right');
    if(focus||activeAct){
      const to=Array.from(page.querySelectorAll('[data-book-act]')).find(el=>el.dataset.bookAct===activeAct);
      const first=to||page.querySelector('button')||$('[data-book-act=back]');
      (first?.offsetWidth?first:input).focus({preventScroll:true});
    }
  }
  function choose(key,focus=false) {
    if(key!==selected){
      selected=key;
      for(const button of buttons()){
        const on=stamp(button)===key;
        button.setAttribute('aria-selected',String(on));button.tabIndex=on?0:-1;
      }
    }
    showDetail(focus);
  }
  function update(reset=false) {
    const state=snapshot(),v=state.view;
    if(!v.account)return close();
    $('.vn-book-stale').hidden=!state.stale;
    const online=v.friends.filter(x=>x.online||x.room).length;
    const onlineText=state.stale?'Нет связи':`В сети · ${online} из ${v.friends.length}`;
    const count=$('.vn-online-copy');if(count.textContent!==onlineText)count.textContent=onlineText;
    const prompt=$('[data-book-act=newGroup]');
    count.dataset.online=String(!state.stale&&online>0);
    prompt.disabled=v.friends.length<2;
    prompt.title=prompt.disabled?'Для беседы нужны хотя бы два друга':'Создать беседу';
    const groups=makeContacts(state,scope,input.value,fresh);
    visible=[...groups.values()].flat();
    if(!chosen()){
      selected=visible[0]?.key||'';
      reading=false;
    }
    const html=Array.from(groups,([label,items])=>`<div role="group" aria-label="${esc(label)}">
      <h4>${esc(label)}<span>${items.length}</span></h4>
      ${items.map(item=>rowMarkup(item,item.key===selected)).join('')}</div>`).join('');
    if(html!==layoutKey){
      const was=list.contains(document.activeElement);
      const before=visible.length<=80?beforeMove(buttons(),stamp):null;
      layoutKey=html;
      const top=list.scrollTop;
      list.innerHTML=html;
      list.scrollTop=reset?0:top;
      afterMove(before,buttons(),stamp);
      if(was)focusRow();
    }
    list.hidden=visible.length===0;fallback.hidden=!list.hidden;
    if(list.hidden)fallback.textContent=input.value?'Ничего не найдено':fresh?'Новых событий нет':empty[scope];
    info.textContent='В списке · '+visible.length;
    showDetail();
  }
  function expandAdd(open) {
    request.hidden=!open;
    warning.hidden=true;
    addButton.setAttribute('aria-expanded',String(open));
    if(open){
      reading=false;layout();
      request.querySelector('input').focus();
    }else addButton.focus({preventScroll:true});
  }
  async function perform(run) {
    if(busy)return;
    busy=true;
    warning.hidden=true;book.setAttribute('aria-busy','true');
    try {await run();}
    catch(e) {
      if(active()){warning.hidden=false;warning.textContent=e.message||'Сервер не подтвердил изменение. Попробуй снова.';}
    }finally{
      busy=false;book.removeAttribute('aria-busy');
    }
  }
  function clearQuery(){
    input.value='';fresh=false;reading=false;
    freshButton.setAttribute('aria-pressed','false');
    scope='all';selectSegment(filter,scope);
  }
  request.onsubmit=e=>{
    e.preventDefault();
    const name=request.querySelector('input').value.trim();if(!name)return;
    perform(async()=>{
      await actions.request(name);
      if(!active())return;
      request.reset();expandAdd(false);clearQuery();
      const state=snapshot(),friend=state.view.friends.find(x=>x.name.toLocaleLowerCase('ru')===name.toLocaleLowerCase('ru'));
      if(!friend){scope='requests';selectSegment(filter,scope);}
      selected=friend?'person-'+friend.id:'';
      update(true);focusRow();
    });
  };
  bindSegments(filter,value=>{scope=value;selected='';reading=false;update(true);});
  input.oninput=()=>{reading=false;selected='';update(true);};
  function toList(){reading=false;layout();focusRow();}
  function invoke(action){
    if(action==='close')return close();
    if(busy)return;
    if(action==='retry')return perform(actions.retry);
    if(action==='back')return toList();
    if(action==='add'||action==='cancel')return expandAdd(action==='add'&&request.hidden);
    if(action==='newGroup'){close();return actions.newGroup();}
    if(action==='me'){close();return actions.me();}
    if(action==='copy'){
      return perform(async()=>{
        if(!await copyText(snapshot().view.account.name))throw new Error('Не удалось скопировать имя');
        const button=page.querySelector('[data-book-act=copy] span');
        if(button)button.textContent='Имя скопировано';
        info.textContent='Имя скопировано';
      });
    }
    if(action==='fresh'){
      fresh=!fresh;freshButton.setAttribute('aria-pressed',String(fresh));reading=false;return update(true);
    }
    const item=chosen();if(!item)return;
    const id=item.entry.id;
    if(['write','join','profile','group','manage'].includes(action)){
      close();return actions[action](id);
    }
    if(['pin','watch'].includes(action)){
      perform(async()=>{
        const applied=actions[action](id,!item[action]);
        update();
        if(action==='pin'){
          current()?.scrollIntoView({block:'nearest',behavior:'instant'});
          info.textContent=applied?'Контакт в избранном':'Убрано из избранного';
        }else info.textContent=applied?'Сообщим о появлении в сети':'Оповещения выключены';
      });
    }
    if(action==='accept'||action==='decline'){
      perform(async()=>{
        await actions.respond(id,action==='accept');
        if(!active())return;
        if(action==='accept'){clearQuery();selected='person-'+id;}
        update();toList();
        info.textContent=action==='accept'?'Заявка принята':'Заявка отклонена';
      });
    }
  }
  wrap.addEventListener('click',e=>{
    const row=e.target.closest('[data-contact]');
    if(row)return choose(stamp(row),small.matches);
    const shared=e.target.closest('[data-shared-chat]');
    if(shared){close();return actions.group(shared.dataset.sharedChat);}
    const act=e.target.closest('[data-book-act]');
    if(act)invoke(act.dataset.bookAct);
  });
  wrap.addEventListener('keydown',e=>{
    if(e.key==='Escape'){
      if(!request.hidden)expandAdd(false);
      else if(reading&&small.matches)toList();
      else if(input.value){input.value='';input.oninput();input.focus();}
      else return;
      e.preventDefault();e.stopImmediatePropagation();return;
    }
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='f'){
      e.preventDefault();e.stopImmediatePropagation();reading=false;layout();input.focus();input.select();return;
    }
    if(!list.contains(e.target)&&e.target!==input)return;
    if(e.key==='Enter'){
      e.preventDefault();
      const item=chosen();
      if(item&&!small.matches&&['person','group'].includes(item.type))invoke(item.type==='person'?'write':'group');
      else if(item)showDetail(true);
      return;
    }
    if(e.target===input&&['Home','End'].includes(e.key))return;
    if(!['ArrowUp','ArrowDown','End','Home'].includes(e.key))return;
    e.preventDefault();e.stopPropagation();
    const move=e.key==='ArrowDown'?1:e.key==='ArrowUp'?-1:e.key;
    const key=e.target===input&&visible.length?visible[move===-1?visible.length-1:0].key:selectContact(visible,selected,move);
    choose(key);focusRow();
  });
  small.addEventListener('change',layout);
  document.body.append(wrap);
  update(true);
  bindDialog(wrap,close,input);
  return {close,update:()=>update(),active};
}

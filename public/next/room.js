import {disclosure,isExpanded,escapeText,meter} from './controls.js';
import {portrait} from './portrait.js';
import {segments,bindSegments} from './segments.js';
import {icon} from './icons.js';

export function callSummary(ptt) {
  return `<div class="vn-sound-line">
    <button id="vnPTT" type="button" aria-pressed="${ptt}" title="Говорить по нажатию" aria-label="Говорить по нажатию">PTT</button>
    <span id="vnInputState"></span>${meter('Сигнал с микрофона','vnDockMeter')}
  </div>`;
}
export function callAccess(state,keyHint) {
  const key=document.getElementById('vnPTT');
  if(!key)return;
  const title=state.ptt?'Говорить по нажатию · '+keyHint():'Включить PTT · '+keyHint();
  key.title=title;
  key.setAttribute('aria-label',title);
  key.setAttribute('aria-pressed',String(state.ptt));
  const status=document.getElementById('vnInputState');
  const text=state.deafened?'Звук выключен':state.ptt?(state.muted?'Удерживай '+keyHint():'Говоришь'):state.muted?'Без микрофона':'Микрофон';
  if(text!==status.textContent)status.textContent=text;
  key.parentElement.dataset.input=state.deafened||state.muted?'muted':'on';
}

function foldBlock(key,title) {
  const block=document.createElement('section');
  block.className='vn-room-block';
  const open=isExpanded(key);
  block.innerHTML=`<div class="channels-head">${disclosure(key,title)}</div>
    <div class="vn-folding${open?'':' is-folded'}" id="vn-block-${key}" ${open?'':'inert'}><div></div></div>`;
  return {block,body:block.querySelector('.vn-folding>div'),head:block.firstElementChild};
}
export const roomChoices=[
  ['field','Поле','orbit','Поле · ближе к центру — громче'],
  ['grid','Плитки','tiles','Плитки с отдельной громкостью'],
  ['stage','Сцена','stage','Крупнее тот, кто говорит'],
  ['compact','Список','list','Компактный список участников']
];
export const viewSwitch=current=>segments('vnViews','Вид комнаты',roomChoices,current);
export function groupRoomNav(root,{openCommands,openPerson,ptt,view}) {
  const get=id=>root.querySelector('#'+id);
  bindSegments(get('vnViews'),view);
  const rooms=foldBlock('rooms','Комнаты');
  const scroller=root.querySelector('.andu-channel-scroll');
  const current=get('mainVoiceChannel');
  const list=get('inlineServerRooms');
  const browse=get('roomDirectory');
  const chat=get('chatRail');
  const nav=scroller.querySelector('[data-channels-nav]');
  // Keep native action nodes, keyboard bindings, drag targets and update hooks.
  if(list&&browse){
    browse.className='vn-inline-button';
    browse.setAttribute('aria-label','Каталог комнат');
    browse.title='Каталог комнат';
    browse.innerHTML=icon('search');
    rooms.head.append(browse);
    rooms.body.append(list);
    nav.before(rooms.block);
  }
  const details=root.querySelector('.room-more-tools');
  for(const id of ['appearanceRail','gameActivity'])if(get(id))details.append(get(id));
  const access=get('roomAccess');
  if(access)details.before(access);
  const find=document.createElement('button');
  find.id='vnCommands';
  find.type='button';
  find.className='andu-channel vn-nav-command';
  find.innerHTML=`<span>${icon('search')}</span><b>Найти</b><kbd>Ctrl K</kbd>`;
  find.title='Поиск и команды';
  find.onclick=openCommands;
  current.before(find);
  current.setAttribute('aria-label','Голосовой канал');
  chat.setAttribute('aria-label','Чат комнаты');
  scroller.querySelector('.rail-divider')?.remove();
  get('anduVoiceList').addEventListener('click',e=>{
    const el=e.target.closest('[data-voice-person]');
    if(el)openPerson(el.dataset.voicePerson,el);
  });
  get('vnPTT').onclick=ptt;
  const tools=get('vnRoomMore');
  const actions=get('vnActionMenu');
  function close(restore=false) {
    actions.classList.remove('vn-pop-visible');
    tools.setAttribute('aria-expanded','false');
    if(restore)tools.focus();
  }
  tools.onclick=()=>{
    if(actions.classList.contains('vn-pop-visible'))return close();
    tools.setAttribute('aria-expanded','true');
    actions.classList.add('vn-pop-visible');
    actions.querySelector('button').focus({preventScroll:true});
  };
  actions.addEventListener('click',e=>{if(e.target.closest('button'))close();});
  root.addEventListener('pointerdown',e=>{if(!e.target.closest('#vnActionMenu,#vnRoomMore'))close();},true);
  root.addEventListener('focusout',e=>{if(e.relatedTarget&&!e.relatedTarget.closest('#vnActionMenu,#vnRoomMore'))close();});
  root.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&actions.classList.contains('vn-pop-visible')){e.preventDefault();e.stopPropagation();close(true);}
  },true);
}

export function roomOptions() {
  return `<button id="vnRoomMore" type="button" aria-label="Другие действия" aria-expanded="false" aria-controls="vnActionMenu">${icon('more')}</button>
    <div id="vnActionMenu">
      <button id="roomMusic" type="button" title="Музыкальная активность" aria-label="Музыка">${icon('music')}<span>Музыка</span></button>
      <button id="watchTogetherButton" class="room-watch-button" type="button" aria-label="Смотреть вместе" title="Смотреть вместе (W)">${icon('tv')}<span>Смотреть вместе</span></button>
    </div>`;
}

export function voiceRows(people,selfId,isTalking) {
  return people.map(p=>{
    const live=isTalking(p)&&!p.muted&&!p.deafened;
    const who=p.name+(p.id===selfId?' · ты':'');
    const state=p.deafened?'Без звука':p.muted?'Без микрофона':live?'Говорит':'В разговоре';
    return `<button type="button" data-voice-person="${escapeText(p.id)}" title="${escapeText(who+' · '+state)}" class="vn-voice-person${live?' speaking':''}">
      ${portrait(p.name,p.profile?.avatarData,'',24)}
      <b>${escapeText(who)}</b><span aria-label="${state}">${p.deafened?icon('volumeOff'):p.muted?icon('micOff'):live?icon('waves'):''}</span>
    </button>`;
  }).join('');
}

export function updateVoiceRow(row,p,talking) {
  const active=!p.deafened&&!p.muted&&talking;
  const label=p.deafened?'Без звука':p.muted?'Без микрофона':active?'Говорит':'В разговоре';
  const badge=row.querySelector(':scope>span:last-child');
  if (!badge || badge.getAttribute('aria-label')===label) return;
  row.classList.toggle('speaking',active);
  row.title=row.querySelector('b').textContent+' · '+label;
  badge.setAttribute('aria-label',label);
  badge.innerHTML=p.deafened?icon('volumeOff'):p.muted?icon('micOff'):active?icon('waves'):'';
}

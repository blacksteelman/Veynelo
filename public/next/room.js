import {disclosure,isExpanded,escapeText,meter} from './controls.js';
import {portrait} from './portrait.js';
import {segments,bindSegments} from './segments.js';
import {icon} from './icons.js';
import {milliseconds,reveal} from './move.js';

export function callSummary(ptt) {
  return `<div class="vn-sound-line">
    <button id="vnPTT" type="button" aria-pressed="${ptt}" title="Говорить по нажатию" aria-label="Говорить по нажатию">PTT</button>
    <span id="vnInputState"></span>${meter('Сигнал с микрофона','vnDockMeter')}
  </div>`;
}
// A muted online participant does not tell us whether their device is
// connected. Only the local client can distinguish PTT from no capture.
export function localVoiceStatus(state,talking=state.speaking){
  if(state.deafened)return 'Без звука';
  if(!state.localTrack)return 'Слушатель';
  if(state.localTrack.readyState==='ended')return 'Нет сигнала';
  if(state.muted)return state.ptt?'PTT · ожидание':'Микрофон выкл.';
  return talking?'Говоришь':state.ptt?'PTT · передача':'На связи';
}
export function callAccess(state,keyHint) {
  const key=document.getElementById('vnPTT');
  if(!key)return;
  const binding=keyHint();
  const title=(state.ptt?'Говорить по нажатию':'Включить PTT')+' · '+(binding||'Кнопка микрофона');
  key.title=title;
  key.setAttribute('aria-label',title);
  key.setAttribute('aria-pressed',String(state.ptt));
  const status=document.getElementById('vnInputState');
  const text=state.deafened?'Звук выключен':!state.localTrack?'Слушатель':
    state.localTrack.readyState==='ended'?'Нет сигнала':state.ptt?(state.muted?'Удерживай '+(binding||'кнопку'):'Говоришь'):state.muted?'Микрофон выкл.':'Микрофон';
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
  ['field','Круг','orbit','Круг · ближе к центру — громче'],
  ['grid','Плитки','tiles','Плитки с отдельной громкостью'],
  ['stage','Сцена','stage','Крупнее тот, кто говорит'],
  ['compact','Список','list','Компактный список участников']
];
export const viewSwitch=current=>segments('vnViews','Вид комнаты',roomChoices,current);
const ROOM_FOCUSABLE='a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
function roomFocusables(scope) {
  return [...scope.querySelectorAll(ROOM_FOCUSABLE)].filter(el=>el.tabIndex>=0&&!el.closest('[inert],[hidden]')&&el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden');
}
function overlayScope(root) {
  if(root.classList.contains('chat-panel-open')&&matchMedia('(max-width:1050px)').matches)return root.querySelector('#workspaceChat');
  if(root.classList.contains('mobile-members-open')&&matchMedia('(max-width:980px)').matches)return root.querySelector('#serverMembers');
  if(root.classList.contains('mobile-channels-open')&&matchMedia('(max-width:900px)').matches)return root.querySelector('#workspaceChannels');
  return null;
}
function installRoomKeys(root) {
  if(!root.querySelector('.vn-skip')) {
    const skip=document.createElement('a');
    skip.className='vn-skip';
    skip.href='#mute';
    skip.textContent='К управлению разговором';
    skip.addEventListener('click',event=>{
      event.preventDefault();
      root.querySelector('#mute')?.focus({preventScroll:true});
    });
    root.prepend(skip);
  }
  if(root.dataset.vnRoomKeys)return;
  root.dataset.vnRoomKeys='1';
  root.addEventListener('keydown',event=>{
    if(event.key!=='Tab'||document.querySelector('.modal-bg'))return;
    const scope=overlayScope(root);
    if(!scope)return;
    const list=roomFocusables(scope);
    if(!list.length)return;
    const first=list[0],last=list[list.length-1],at=document.activeElement;
    if(!scope.contains(at)){event.preventDefault();(event.shiftKey?last:first).focus();}
    else if(event.shiftKey&&at===first){event.preventDefault();last.focus();}
    else if(!event.shiftKey&&at===last){event.preventDefault();first.focus();}
  });
}
export function groupRoomNav(root,{openCommands,openPerson,ptt,view}) {
  const get=id=>root.querySelector('#'+id);
  bindSegments(get('vnViews'),view);
  installRoomKeys(root);
  watchDrawers(root);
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
  const more=details.querySelector('summary');
  more.innerHTML=`<span>${icon('more')}</span>Инструменты${icon('arrow')}`;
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
  const channels=document.createElement('div');
  channels.className='vn-call-sections';
  channels.setAttribute('role','group');
  channels.setAttribute('aria-label','Общение в комнате');
  current.before(channels);
  channels.append(current,chat);
  current.querySelector('b').textContent='Голос';
  chat.querySelector('b').textContent='Чат';
  current.setAttribute('aria-pressed',String(current.classList.contains('active')));
  chat.setAttribute('aria-pressed',String(chat.classList.contains('active')));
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
    reveal(actions,'menu','top');
    actions.querySelector('button').focus({preventScroll:true});
  };
  actions.addEventListener('click',e=>{if(e.target.closest('button'))close();});
  root.addEventListener('pointerdown',e=>{if(!e.target.closest('#vnActionMenu,#vnRoomMore'))close();},true);
  root.addEventListener('focusout',e=>{if(e.relatedTarget&&!e.relatedTarget.closest('#vnActionMenu,#vnRoomMore'))close();});
  root.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&actions.classList.contains('vn-pop-visible')){e.preventDefault();e.stopPropagation();close(true);}
  },true);
  return dockRoomTools(root,close);
}

// Preserve the mounted controls and native event handlers across width changes.
// The right edge is a work area, no navigation split across hidden duplicates.
function dockRoomTools(root,close){
  const media=matchMedia('(min-width:1340px)');
  const rail=document.createElement('nav');
  rail.className='vn-tool-bay';rail.hidden=true;
  rail.setAttribute('aria-label','Инструменты комнаты');
  root.append(rail);
  const stations=[
    ['vnMixButton','Пульт'],['chatToggle','Чат'],['roomPresenceToggle','Люди'],
    ['roomMusic','Музыка'],['watchTogetherButton','Вместе']
  ].flatMap(([id,label])=>{
    const button=root.querySelector('#'+id);
    if(!button)return [];
    const slot=document.createComment(id);
    button.before(slot);button.dataset.station=label;
    return [{button,slot}];
  });
  function adapt(){
    const enabled=media.matches&&document.documentElement.dataset.density!=='dense';
    if(enabled===!rail.hidden)return;
    const focus=document.activeElement;
    close();
    rail.hidden=!enabled;
    // At intermediate container widths the compact menu would otherwise
    // remain reachable even after all its items moved to the right.
    root.querySelector('#vnRoomMore').hidden=enabled;
    root.classList.toggle('vn-tools-docked',enabled);
    for(const {button,slot} of stations){
      if(enabled)rail.append(button);
      else slot.after(button);
    }
    const more=root.querySelector('#vnRoomMore');
    if(stations.some(x=>x.button===focus)){
      (focus.getClientRects().length?focus:more).focus({preventScroll:true});
    }else if(enabled&&focus===more)stations[0]?.button.focus({preventScroll:true});
  }
  rail.addEventListener('keydown',e=>{
    if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
    const items=stations.map(s=>s.button).filter(b=>!b.disabled&&!b.hidden);
    if(!items.length)return;
    const index=items.indexOf(e.target);
    const next=e.key==='Home'?0:e.key==='End'?items.length-1:(index+items.length+(e.key==='ArrowUp'?-1:1))%items.length;
    e.stopPropagation();e.preventDefault();items[next].focus();
  });
  media.addEventListener('change',adapt);
  const observer=new MutationObserver(adapt);
  observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-density']});
  adapt();
  return ()=>{observer.disconnect();media.removeEventListener('change',adapt);};
}

const DRAWERS=[
  ['chat-panel-open','chat-leaving','(max-width:1050px)'],
  ['mobile-members-open','members-leaving','(max-width:980px)'],
  ['mobile-channels-open','channels-leaving','(max-width:900px)']
];
function watchDrawers(root){
  if(root.dataset.vnDrawers)return;
  root.dataset.vnDrawers='1';
  let previous=DRAWERS.map(([open])=>root.classList.contains(open));
  const timers=new Map();
  const observer=new MutationObserver(()=>{
    DRAWERS.forEach(([open,leaving,query],index)=>{
      const now=root.classList.contains(open);
      const was=previous[index];
      previous[index]=now;
      if(now){
        if(root.classList.contains(leaving))root.classList.remove(leaving);
        clearTimeout(timers.get(leaving));
        return;
      }
      if(!was||!matchMedia(query).matches)return;
      const duration=milliseconds('panel');
      if(!duration)return;
      if(!root.classList.contains(leaving))root.classList.add(leaving);
      clearTimeout(timers.get(leaving));
      timers.set(leaving,setTimeout(()=>{if(root.classList.contains(leaving))root.classList.remove(leaving);},duration));
    });
  });
  observer.observe(root,{attributes:true,attributeFilter:['class']});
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
    const state=p.deafened?'Без звука':p.muted?'Микрофон выключен':live?'Говорит':'В разговоре';
    return `<button type="button" data-voice-person="${escapeText(p.id)}" title="${escapeText(who+' · '+state)}" class="vn-voice-person${live?' speaking':''}">
      ${portrait(p.name,p.profile?.avatarData,'',24)}
      <b>${escapeText(who)}</b><span aria-label="${state}">${p.deafened?icon('volumeOff'):p.muted?icon('micOff'):live?icon('waves'):''}</span>
    </button>`;
  }).join('');
}

export function updateVoiceRow(row,p,talking) {
  const active=!p.deafened&&!p.muted&&talking;
  const label=p.deafened?'Без звука':p.muted?'Микрофон выключен':active?'Говорит':'В разговоре';
  const badge=row.querySelector(':scope>span:last-child');
  if (!badge || badge.getAttribute('aria-label')===label) return;
  row.classList.toggle('speaking',active);
  row.title=row.querySelector('b').textContent+' · '+label;
  badge.setAttribute('aria-label',label);
  badge.innerHTML=p.deafened?icon('volumeOff'):p.muted?icon('micOff'):active?icon('waves'):'';
}

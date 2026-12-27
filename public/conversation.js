import {icon as symbol} from './next/icons.js';
import {move,reveal,modeFor,beforeMove,afterMove,easing} from './next/move.js';
import {paintSlider} from './next/controls.js';
// Local-only search of the server-provided, bounded chat history.
const literalPattern = value => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function searchMessages(messages, query) {
  const needle = String(query || '').trim().slice(0, 120);
  if (!needle) return [];
  const pattern = new RegExp(literalPattern(needle), 'iu');
  return messages.filter(message => pattern.test(message.text) || pattern.test(message.name)).map(message => message.id);
}
export function highlightText(text, query, escape) {
  const value = String(text || ''), needle = String(query || '').trim().slice(0,120);
  if (!needle) return escape(value).replace(/\n/g, '<br>');
  const pattern = new RegExp(literalPattern(needle), 'giu');
  let result = '', offset = 0;
  for (const match of value.matchAll(pattern)) {
    result += escape(value.slice(offset, match.index)) + '<mark>' + escape(match[0]) + '</mark>';
    offset = match.index + match[0].length;
  }
  return (result + escape(value.slice(offset))).replace(/\n/g, '<br>');
}

const renderedMessages = new WeakMap();
export function rememberMessages(list, messages, render) {
  const nodes = new Map(Array.from(list.children, node => [node.dataset.chatMessage,node]));
  messages.forEach((message,index) => {
    const node = nodes.get(String(message.id));
    if (node) renderedMessages.set(node,render(message,index));
  });
}
export function reconcileMessages(list, messages, render, bind) {
  const ids = new Set(messages.map(message => String(message.id)));
  const nodes = new Map();
  for (const element of [...list.children]) {
    const id = element.dataset.chatMessage;
    if (!id || !ids.has(id) || nodes.has(id)) element.remove();
    else nodes.set(id,element);
  }
  const template = list.ownerDocument.createElement('template');
  messages.forEach((message, index) => {
    let element = nodes.get(String(message.id));
    const html = render(message,index);
    if (!element || renderedMessages.get(element) !== html) {
      template.innerHTML = html;
      const next = template.content.firstElementChild;
      const focused = element?.contains(list.ownerDocument.activeElement) ? list.ownerDocument.activeElement : null;
      const action = focused ? ['chatReply','chatCopy','chatEdit','chatDelete','chatJumpMessage'].find(key => focused.dataset[key]) : '';
      if (element) element.replaceWith(next);else list.append(next);
      renderedMessages.set(next, html);bind(next);element = next;
      if (action) [...element.querySelectorAll('button')].find(button => button.dataset[action])?.focus({preventScroll:true});
    }
    if (list.children[index] !== element) list.insertBefore(element, list.children[index] || null);
  });
}

export function chatScrollAnchor(list) {
  if (!list?.clientHeight) return null;
  const top = list.getBoundingClientRect().top;
  const message = [...list.children].find(node => node.hasAttribute('data-chat-message') && node.getBoundingClientRect().bottom > top);
  return {
    id: message?.dataset.chatMessage,
    offset: message ? (message.querySelector('.vox-chat-bubble') || message).getBoundingClientRect().top - top : 0,
    top: list.scrollTop,
    atEnd: list.scrollHeight - list.scrollTop - list.clientHeight < 55
  };
}

export function restoreChatScroll(list, anchor) {
  if (!list) return;
  const message = anchor?.id ? list.querySelector(`[data-chat-message="${CSS.escape(anchor.id)}"]`) : null;
  if (!anchor || anchor.atEnd) list.scrollTop = list.scrollHeight;
  else if (message) {
    const bubble = message.querySelector('.vox-chat-bubble') || message;
    list.scrollTop += bubble.getBoundingClientRect().top - list.getBoundingClientRect().top - anchor.offset;
  }
  else list.scrollTop = anchor.top;
}

export function createChatSearch({state, esc, icon, refreshMessages, openChat, motionAllowed}) {
  let opened = false, query = '', selected = '', savedTop = 0;
  const matches = () => searchMessages(state.chatMessages, query);
  const markup = () => `<section id="chatSearchBar" class="chat-search" ${opened?'':'hidden'} aria-label="Поиск по истории комнаты"><div class="chat-search-field">${icon('search')}<input id="chatSearchInput" type="search" maxlength="120" value="${esc(query)}" placeholder="Текст или имя участника" aria-label="Поиск сообщений" autocomplete="off"><button id="chatSearchClose" type="button" aria-label="Закрыть поиск"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button></div><div class="chat-search-navigation"><span id="chatSearchCount" role="status"></span><div><button id="chatSearchPrevious" type="button" aria-label="Предыдущее совпадение"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M4,10l4,-4l4,4></path></svg></button><button id="chatSearchNext" type="button" aria-label="Следующее совпадение"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M4,6l4,4l4,-4></path></svg></button></div></div><small>В текущей истории · до 150 сообщений</small></section>`;
  function refresh(jump = false) {
    const ids = matches();
    if (!ids.includes(selected)) selected = ids.at(-1) || '';
    const count = document.getElementById('chatSearchCount');
    if (count) count.textContent = !query.trim() ? 'Поиск по тексту и имени' : ids.length ? `${ids.indexOf(selected)+1} / ${ids.length} сообщений` : 'Совпадений нет';
    for (const id of ['chatSearchPrevious','chatSearchNext']) {const button=document.getElementById(id);if(button)button.disabled=!ids.length;}
    document.querySelectorAll('#voxChatList [data-chat-message]').forEach(element => {
      element.classList.toggle('search-match', opened && ids.includes(element.dataset.chatMessage));
      element.classList.toggle('search-current', opened && element.dataset.chatMessage === selected);
    });
    if (jump && selected) document.querySelector(`#voxChatList [data-chat-message="${CSS.escape(selected)}"]`)?.scrollIntoView({block:'center',behavior:motionAllowed()?'smooth':'auto'});
    document.getElementById('chatSearchToggle')?.setAttribute('aria-expanded',String(opened));
  }
  function show() {
    if(!state.chatOpen) openChat();
    if(!opened) savedTop = document.getElementById('voxChatList')?.scrollTop || 0;
    opened = true;
    const bar=document.getElementById('chatSearchBar');if(bar)bar.hidden=false;
    refresh();document.getElementById('chatSearchInput')?.focus();
  }
  function close() {
    opened=false;query='';selected='';
    const bar=document.getElementById('chatSearchBar');if(bar)bar.hidden=true;
    const input=document.getElementById('chatSearchInput');if(input)input.value='';
    refreshMessages(false);
    const list=document.getElementById('voxChatList');if(list)list.scrollTop=savedTop;
    document.getElementById('chatSearchToggle')?.focus();refresh();
  }
  function navigate(delta) {const ids=matches();if(!ids.length)return;selected=ids[(ids.indexOf(selected)+delta+ids.length)%ids.length];refresh(true);}
  function bind() {
    document.getElementById('chatSearchToggle')?.addEventListener('click',()=>opened?close():show());
    document.getElementById('chatSearchClose')?.addEventListener('click',close);
    document.getElementById('chatSearchPrevious')?.addEventListener('click',()=>navigate(-1));
    document.getElementById('chatSearchNext')?.addEventListener('click',()=>navigate(1));
    const input=document.getElementById('chatSearchInput');
    input?.addEventListener('input',()=>{query=input.value;selected='';refreshMessages(false);refresh(true);});
    input?.addEventListener('keydown',event=>{
      if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();}
      if(event.key==='Enter'){event.preventDefault();event.stopPropagation();navigate(event.shiftKey?-1:1);}
    });
    refresh();
  }
  return {markup,bind,show,close,refresh,get query(){return opened?query:'';},get opened(){return opened;},reset(){opened=false;query='';selected='';savedTop=0;}};
}

export function createToastCenter({document, setTimer=setTimeout, clearTimer=clearTimeout}) {
  const entries = new Map();
  const remove = key => {
    const item=entries.get(key);if(!item)return;
    entries.delete(key);clearTimer(item.timer);
    const el=item.element,mode=modeFor(document.documentElement);
    if(!el.animate||!['balanced','full'].includes(mode)){el.remove();return;}
    const rest=Array.from(entries.values(),entry=>entry.element);
    const before=beforeMove(rest);
    const rect=el.getBoundingClientRect();
    el.setAttribute('aria-hidden','true');el.inert=true;
    el.classList.add('is-leaving');
    el.style.left=rect.left+'px';el.style.top=rect.top+'px';el.style.width=rect.width+'px';
    move(el,'toast-out',[{opacity:1,translate:'0px'},{opacity:0,translate:'12px'}],
      {kind:'leave',curve:easing.close,done:()=>el.remove()});
    afterMove(before,rest);
  };
  function show(message, tone='neutral', options={}) {
    const text=String(message||'').slice(0,400), key=options.key || `${tone}:${text}`;
    let host=document.getElementById('voxoraToasts');
    if(!host){host=document.createElement('div');host.id='voxoraToasts';host.className='toast-host';host.setAttribute('aria-label','Уведомления');document.body.append(host);}
    let item=entries.get(key);
    if(!item){
      while(entries.size>=3)remove(entries.keys().next().value);
      const element=document.createElement('div');element.className='voxora-toast visible';
      element.innerHTML=`<i aria-hidden="true"></i><span role="status" aria-live="polite"></span><button type="button" aria-label="Закрыть уведомление">${symbol('close')}</button><b class="toast-timer" aria-hidden="true"></b>`;
      item={element,timer:null,paused:false};
      const rest=Array.from(entries.values(),entry=>entry.element);
      const before=beforeMove(rest);
      entries.set(key,item);host.append(element);item.rest=rest;item.before=before;
      reveal(element,'panel','right');
      element.querySelector('button').onclick=()=>remove(key);
      element.addEventListener('mouseenter',()=>{item.paused=true;clearTimer(item.timer);});
      element.addEventListener('mouseleave',()=>{item.paused=false;schedule();});
      element.addEventListener('focusin',()=>clearTimer(item.timer));
      element.addEventListener('focusout',()=>schedule());
    }
    clearTimer(item.timer);item.tone=tone;item.duration=Math.max(2000,Math.min(10000,Number(options.duration)|| (tone==='warn'?6000:3200)));item.element.dataset.tone=['good','warn','neutral'].includes(tone)?tone:'neutral';
    item.element.querySelector('span').textContent=text;
    item.element.querySelector('i').innerHTML=symbol(tone==='warn'?'warning':tone==='good'?'check':'info');
    if(item.before)afterMove(item.before,item.rest);
    item.before=item.rest=null;
    function schedule(){
      clearTimer(item.timer);
      if(entries.get(key)!==item||item.paused||item.element.contains(document.activeElement))return;
      item.timer=setTimer(()=>{if(!item.paused&&!item.element.contains(document.activeElement))remove(key);},item.duration);
      // The thin bar at the bottom runs out exactly when the toast leaves.
      const bar=item.element.querySelector('.toast-timer');if(bar){bar.style.animation='none';void bar.offsetWidth;bar.style.animation=`toast-timer ${item.duration}ms linear forwards`;}
    }
    schedule();return item.element;
  }
  return {show,clear(){for(const key of [...entries.keys()])remove(key);}};
}

// Focus stays inside these short dialogs; detached triggers are never focused.
export function bindDialog(wrap, close, initial) {
  wrap.addEventListener('keydown', event => {
    if (event.key === 'Escape') {event.preventDefault();event.stopPropagation();close();return;}
    if (event.key !== 'Tab') return;
    const controls=[...wrap.querySelectorAll('button,input,select,textarea,a[href],summary,[tabindex="0"]')].filter(el=>!el.disabled&&!el.hidden&&el.getClientRects().length);
    const first=controls[0],last=controls.at(-1);
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
  });
  wrap.addEventListener('mousedown', event=>{if(event.target===wrap)close();});
  initial?.focus({preventScroll:true});
}

export function createParticipantInspector({state,esc,icon,avatarMarkup,activityMarkup,setVolume,toggleMute,toggleSolo,kick}) {
  let wrap=null,peerId='',trigger=null;
  function close(restore=true){wrap?.remove();wrap=null;peerId='';if(restore&&trigger?.isConnected)trigger.focus({preventScroll:true});trigger=null;}
  function refresh(){
    if(!wrap)return;
    const peer=state.participants.get(peerId);
    if(!peer||state.phase!=='room'){close(false);return;}
    wrap.querySelector('[data-inspector-name]').textContent=peer.name;
    const avatar=wrap.querySelector('[data-inspector-avatar]'),markup=avatarMarkup(peer);
    if(avatar.dataset.markup!==markup){avatar.innerHTML=markup;avatar.dataset.markup=markup;}
    wrap.querySelector('[data-inspector-activity]').innerHTML=activityMarkup(peer);
    const range=wrap.querySelector('input');range.value=String(peer.volume??100);paintSlider(range);
    range.setAttribute('aria-label',`Громкость ${peer.name}`);
    wrap.querySelector('output').textContent=`${peer.volume??100}%`;
    const mute=wrap.querySelector('[data-inspector-mute]');
    mute.textContent=(peer.volume??100)===0?'Вернуть звук':'Заглушить у себя';mute.setAttribute('aria-pressed',String((peer.volume??100)===0));
    const solo=wrap.querySelector('[data-inspector-solo]');
    const listening=state.voiceSoloId===peerId;
    solo.textContent=listening?'Слушать всех':'Слушать только';
    solo.setAttribute('aria-pressed',String(listening));
    wrap.querySelector('[data-inspector-kick]').hidden=state.selfId!==state.roomOwnerId;
    wrap.querySelector('[data-inspector-status]').textContent=peer.deafened?'Звук выключен':peer.muted?'Микрофон выключен':peer.speaking?'Говорит сейчас':'В голосовой комнате';
  }
  function open(id,button){
    if(!state.participants.has(id)||id===state.selfId)return;
    close(false);peerId=id;trigger=button;
    wrap=document.createElement('div');wrap.className='modal-bg participant-inspector-bg';
    wrap.innerHTML=`<section class="modal participant-inspector" role="dialog" aria-modal="true" aria-labelledby="participantInspectorName"><button class="inspector-close" type="button" aria-label="Закрыть карточку участника"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button><div class="inspector-identity"><div data-inspector-avatar></div><span>УЧАСТНИК КОМНАТЫ</span><h3 id="participantInspectorName" data-inspector-name></h3><p data-inspector-status></p><div data-inspector-activity></div></div><div class="inspector-audio"><label for="participantVolume">Громкость для тебя <output for="participantVolume"></output></label><input id="participantVolume" type="range" min="0" max="200"><p>До 200% только у тебя. Усиление может сделать шум громче; начни со 100%.</p><button data-inspector-mute type="button"></button></div><button data-inspector-kick type="button">${icon('userx')} Убрать из комнаты</button></section>`;
    document.body.append(wrap);
    wrap.querySelector('.inspector-close').onclick=()=>close();
    wrap.querySelector('input').oninput=event=>{setVolume(peerId,Number(event.target.value));refresh();};
    wrap.querySelector('input').ondblclick=()=>{setVolume(peerId,100);refresh();};
    const reset=document.createElement('button');reset.type='button';reset.textContent='Сбросить на 100%';reset.dataset.inspectorReset='';reset.onclick=()=>{setVolume(peerId,100);refresh();};const mute=wrap.querySelector('[data-inspector-mute]'),row=document.createElement('div');row.className='inspector-buttons';mute.before(row);row.append(mute,reset);
    const solo=document.createElement('button');solo.type='button';solo.dataset.inspectorSolo='';
    solo.onclick=()=>toggleSolo(peerId);
    row.append(solo);refresh();
    wrap.querySelector('[data-inspector-mute]').onclick=()=>{toggleMute(peerId);refresh();};
    wrap.querySelector('[data-inspector-kick]').onclick=()=>{const id=peerId;close();kick(id);};
    bindDialog(wrap,()=>close(),wrap.querySelector('.inspector-close'));
  }
  return {open,close,refresh};
}

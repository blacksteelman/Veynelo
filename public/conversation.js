import {reachedLatest} from './next/reading.js';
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
    atEnd: reachedLatest(list)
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
    item.element.toggleAttribute('data-private-notice',Boolean(options.privateNotice));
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
  function hidePrivate(){
    // Screen capture must not include a departing notification, even for the
    // duration of its normal exit animation.
    for(const [key,item] of entries){
      if(!item.element.hasAttribute('data-private-notice'))continue;
      clearTimer(item.timer);entries.delete(key);
    }
    for(const el of document.querySelectorAll('#voxoraToasts [data-private-notice]'))el.remove();
  }
  return {show,hidePrivate,clear(){for(const key of [...entries.keys()])remove(key);}};
}

// Focus stays inside these short dialogs; detached triggers are never focused.
export function bindDialog(wrap, close, initial) {
  // An async action can disable the focused button. In that case Escape is
  // dispatched to body, but the owner still has to release media/listeners.
  wrap.addEventListener('veynelo-dismiss',event=>{
    event.preventDefault();
    close();
  });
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

export function createParticipantInspector({
  state,avatarMarkup,activityMarkup,setVolume,toggleMute,toggleSolo,kick,grant,openProfile,syncLevels
}) {
  let wrap=null,peerId='',trigger=null,view=null,previous=null;
  function close(restore=true) {
    wrap?.remove();wrap=null;peerId='';view=previous=null;
    if(restore&&trigger?.isConnected)trigger.focus({preventScroll:true});
    trigger=null;
  }
  const text=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
  function flag(node,active,label) {
    if(node.getAttribute('aria-pressed')!==String(active))node.setAttribute('aria-pressed',String(active));
    text(node.querySelector('span'),label);
  }
  function unit(n,suffix=' мс'){
    if(!Number.isFinite(n)||n<0)return '—';
    const v=n===0&&suffix===' мс'?'<1':Number(n.toFixed(n<1?1:0));
    return v+suffix;
  }
  // Receives updates from the existing shared stats pass. Opening the inspector
  // creates neither a timer nor a second peer connection or getStats request.
  function update(id) {
    if(!view||id!==peerId)return;
    const peer=state.participants.get(id);
    if (!peer)return close(false);
    const link=state.peers.get(id);
    const cs=link?.pc?.connectionState;
    const live=cs==='connected';
    const route=live?(link.route==='turn'?'Ретранслятор':link.route==='direct'?'Напрямую':'Соединение установлено'):
        cs==='failed'||cs==='disconnected'?'Восстановление связи':'Подключение';
    text(view.route,route);
    const status=peer.deafened?'Звук выключен':peer.muted?'Микрофон выключен':
      peer.speaking||peer.meterSpeaking?'Говорит сейчас':live?'Микрофон включён':'Ожидание звука';
    text(view.status,status);
    text(view.rtt,unit(live?link.rttMs:null));
    text(view.jitter,unit(live?link.jitterMs:null));
    text(view.loss,unit(live?link.lossPct:null,'%'));
    const quality=live?link.quality||'checking':'checking';
    if (wrap.dataset.quality!==quality)wrap.dataset.quality=quality;
  }
  function refresh() {
    if(!view)return;
    const peer=state.participants.get(peerId);
    if(!peer||state.phase!=='room')return close(false);
    text(view.name,peer.name);
    text(view.role,peer.id===state.roomOwnerId?'Владелец комнаты':peer.canSpeak===false?'Слушатель':'Участник');
    // Avatar data may be megabytes. Compare immutable profile references, never
    // voice samples, volume or serialized DOM in a data attribute.
    if(previous?.profile!==peer.profile||previous?.name!==peer.name||!view.photo.firstChild){
      view.photo.innerHTML=avatarMarkup(peer,'vn-inspected');
      syncLevels?.(peerId);
    }
    if(!previous||previous.activity!==peer.activity||previous.music!==peer.music){
      const activity=activityMarkup(peer);
      if(view.activity.innerHTML!==activity)view.activity.innerHTML=activity;
    }
    previous={profile:peer.profile,name:peer.name,activity:peer.activity,music:peer.music};
    const v=peer.volume??100;
    if(view.gain!==v) {
      view.gain=v;
      view.range.value=String(v);paintSlider(view.range);
      text(view.value,v+'%');
      view.range.setAttribute('aria-valuetext',v+'%');
      view.reset.disabled=v===100;
    }
    view.range.setAttribute('aria-label',`Громкость ${peer.name}`);
    flag(view.mute,v===0,v===0?'Вернуть звук':'Заглушить');
    const solo=state.voiceSoloId===peerId;
    flag(view.solo,solo,solo?'Слушать всех':'Только этот голос');
    view.kick.hidden=state.selfId!==state.roomOwnerId;
    view.grant.hidden=view.kick.hidden||!grant||!state.roomListenOnly;
    if(!view.grant.hidden)text(view.grant.querySelector('span'),peer.canSpeak===false?'Дать слово':'Вернуть в слушатели');
    view.profile.hidden=!peer.member||!openProfile;
    update(peerId);
  }
  function open(id,button) {
    if(!state.participants.has(id)||id===state.selfId)return;
    close(false);peerId=id;trigger=button;
    wrap=document.createElement('div');wrap.className='modal-bg participant-inspector-bg';
    wrap.innerHTML=`<section class="modal participant-inspector" role="dialog" aria-modal="true" aria-labelledby="participantInspectorName">
      <header><span data-role></span><button class="inspector-close" type="button" data-close aria-label="Закрыть карточку участника">${symbol('close')}</button></header>
      <div class="inspector-identity">
        <div data-inspector-avatar></div>
        <div><h3 id="participantInspectorName" dir="auto" data-inspector-name></h3><p data-inspector-status></p>
          <button type="button" data-inspector-profile>Открыть профиль ${symbol('chevronRight')}</button></div>
      </div>
      <div data-inspector-activity></div>
      <div class="inspector-audio">
        <div class="vn-level-head"><label for="participantVolume">Громкость у тебя</label>
          <output for="participantVolume"></output>
          <button type="button" data-inspector-reset title="Сбросить на 100%" aria-label="Сбросить на 100%">${symbol('rotate')}</button>
        </div>
        <input id="participantVolume" type="range" min="0" max="200" aria-describedby="vnGainNote">
        <p id="vnGainNote">Усиление выше 100% может сделать шум громче.</p>
        <div class="inspector-buttons">
          <button data-inspector-mute type="button">${symbol('volumeOff')}<span></span></button>
          <button data-inspector-solo type="button">${symbol('headphones')}<span></span></button>
        </div>
      </div>
      <section class="vn-participant-link" aria-label="Голосовая связь">
        <b>${symbol('signal')}<span data-route></span></b>
        <dl>
          <div><dt title="Время до собеседника и обратно">RTT</dt><dd data-rtt></dd></div>
          <div><dt>Джиттер</dt><dd data-jitter></dd></div>
          <div><dt>Потери</dt><dd data-loss></dd></div>
        </dl>
      </section>
      <button data-inspector-grant type="button" hidden>${symbol('mic')}<span></span></button>
      <button data-inspector-kick type="button" hidden>${symbol('userx')}Убрать из комнаты</button>
    </section>`;
    const $=s=>wrap.querySelector(s),part=s=>$('[data-inspector-'+s+']');
    view={
      role:$('[data-role]'),photo:part('avatar'),name:part('name'),activity:part('activity'),profile:part('profile'),
      status:part('status'),range:$('#participantVolume'),value:$('output'),mute:part('mute'),reset:part('reset'),
      solo:part('solo'),kick:part('kick'),grant:part('grant'),route:$('[data-route]'),rtt:$('[data-rtt]'),jitter:$('[data-jitter]'),loss:$('[data-loss]')
    };
    document.body.append(wrap);
    $('.inspector-close').onclick=()=>close();
    view.range.oninput=e=>setVolume(peerId,Number(e.target.value));
    view.range.ondblclick=view.reset.onclick=()=>setVolume(peerId,100);
    view.solo.onclick=()=>toggleSolo(peerId);
    view.mute.onclick=()=>toggleMute(peerId);
    view.grant.onclick=async event=>{
      const el=event.currentTarget;el.disabled=true;
      try{await grant(peerId,state.participants.get(peerId)?.canSpeak===false);}
      finally{el.disabled=false;}
    };
    view.kick.onclick=()=>{const id=peerId;close();kick(id);};
    view.profile.onclick=()=>{
      const member=state.participants.get(peerId)?.member;
      if(member){close();openProfile(member);}
    };
    refresh();
    bindDialog(wrap,()=>close(),$('.inspector-close'));
  }
  return {open,close,refresh,update};
}

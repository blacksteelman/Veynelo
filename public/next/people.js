import {beforeMove,afterMove} from './move.js';
import {icon} from './icons.js';
import {escapeText as esc,meter} from './controls.js';
import {inkStyle} from './portrait.js';

// Empty last rows are centred. A row height is bounded even for a 12-person
// room on a tiny screen: the parent can then scroll, keeping controls reachable.
export function seatPlan(count,width,height) {
  const n=Math.max(1,Math.round(count));
  const max=Math.min(n,6,Math.max(1,Math.floor((width+12)/222)));
  let result={columns:1,rows:n,score:Infinity};
  for(let columns=1;columns<=max;columns++){
    const rows=Math.ceil(n/columns);
    const w=(width+12)/columns-12,h=(height+12)/rows-12;
    const shape=Math.abs(Math.log(Math.max(.01,w/Math.max(200,h))/1.18));
    const scroll=Math.max(0,200-h)/100;
    const unused=(columns*rows-n)/n;
    const score=shape+scroll+unused*1.16+(columns===1&&n>1&&max>1?.85:0);
    if(score<result.score)result={columns,rows,score};
  }
  const rest=n%result.columns;
  return {...result,offset:rest?result.columns-rest:0};
}
// The same DOM represents all four modes and docks below an active video.
// Absolute viewport breakpoints are not useful here. The actual centre can be
// much narrower when someone has the chat, a channel or a mixer open.
export function stagePlan(n,w,h,view,watching=false) {
  const count=Math.max(1,n);
  if(watching)return {layout:'monitor',columns:count,rows:1,offset:0};
  if(view==='field')return {layout:'orbit',columns:1,rows:1,offset:0};
  if(view==='compact')return {layout:'list',columns:1,rows:count,offset:0};
  if(view==='stage'&&count>1){
    const columns=Math.max(1,Math.min(4,count-1,Math.floor((w-18)/218)));
    return {layout:w>=530?'focus':'stack',columns,rows:1+Math.ceil((count-1)/columns),offset:0};
  }
  if(count<=3&&w>=Math.min(count*192+18,612)){
    return {layout:'panorama',columns:count,rows:1,offset:0};
  }
  const plan=seatPlan(count,Math.max(160,w-28),Math.max(100,h-38));
  return {layout:'mosaic',columns:plan.columns,rows:plan.rows,offset:plan.offset};
}
let watch,screenWatch,tracked,update;
export function resetSeats(){
  watch?.disconnect();screenWatch?.disconnect();
  watch=screenWatch=tracked=update=undefined;
}
export function arrangeSeats(grid=document.querySelector('.people-grid')) {
  if(grid&&tracked===grid){update(true);return;}
  resetSeats();
  if(!grid)return;
  const host=grid.parentElement;
  const screen=host.querySelector('#screenStage');
  tracked=grid;
  let key='';
  update=(force=false)=>{
    if(!grid.isConnected)return;
    const watching=screen?.matches(':not([hidden]):not(.screen-mini):not(.screen-collapsed)');
    const view=document.documentElement.dataset.roomView;
    const count=grid.children.length;
    const {layout,columns,rows,offset}=stagePlan(count,host.clientWidth,host.clientHeight-56,view,watching);
    const next=`${layout}/${columns}/${rows}/${count}`;
    if(!force&&next===key)return;
    key=next;
    grid.dataset.seats=layout;
    grid.style.setProperty('--vn-cols',columns);
    grid.style.setProperty('--vn-rows',rows);
    for(const [idx,tile] of [...grid.children].entries()){
      const start=offset&&idx===(rows-1)*columns ? offset+1:'auto';
      tile.style.setProperty('--vn-col-start',start);
    }
  };
  update();
  watch=new ResizeObserver(()=>update?.());
  watch.observe(host);
  if(screen){
    screenWatch=new MutationObserver(()=>update?.());
    screenWatch.observe(screen,{attributes:true,attributeFilter:['class','hidden']});
  }
}

export function activityScale(){
  // The live stroke is driven exclusively by the analyser / peer-state value.
  return `<svg class="vn-vu" viewBox="0 0 120 120" fill="none" aria-hidden="true">
    <circle cx="60" cy="60" r="57" pathLength="100" class="vn-vu-track"/>
    <circle cx="60" cy="60" r="57" pathLength="100" class="vn-vu-level"/>
  </svg>`;
}
export function participantTile({peer,self,owner,quality,subtitle,avatar,badges,route,activity,speaking}) {
  const id=esc(peer.id),name=esc(peer.name);
  const volume=Math.round(Math.min(200,Math.max(0,Number(peer.volume??100)||0)));
  const quiet=!self&&volume===0;
  const inspect=self?'data-edit-profile':`data-peer-inspect="${id}"`;
  const openLabel=self?'Мой профиль':'Карточка · '+name;
  const role=owner?'Хозяин':peer.canSpeak===false?'Слушатель':self?'Ты':'';
  const mic=peer.deafened?'volumeOff':peer.muted?'micOff':'mic';
  return `<article style="${inkStyle(peer.name)}" data-peer-card="${id}" data-quality="${esc(quality)}"
      data-local="${self}" data-mic="${mic}" aria-label="${name}"
      class="person-card ${peer.social?.hand?'hand-raised':''} ${speaking?'speaking':''} ${peer.muted?'muted':''} ${owner?'owner':''} ${quiet?'local-silenced':''}">
    <div class="vn-seat-info">
      ${role?`<span class="vn-role">${icon(owner?'crown':peer.canSpeak===false?'headphones':'profile')}${role}</span>`:''}
      ${route}
      <button type="button" class="vn-pin-seat" aria-label="Закрепить на сцене · ${name}" aria-pressed="false" title="Закрепить на сцене">${icon('pin')}</button>
      <button class="peer-inspect vn-seat-more" ${inspect} type="button" aria-label="${openLabel}" aria-haspopup="dialog" title="${openLabel}">${icon(self?'settings':'more')}</button>
    </div>
    <div class="person-top">
      <div class="avatar-wrap">${avatar}
        <button class="vn-user-hit" type="button" ${inspect} aria-label="${openLabel}" aria-haspopup="dialog"></button>
        <span class="mic-state${peer.muted?' off':''}" data-glyph="${mic}" aria-hidden="true">${icon(mic)}</span>
      </div>
      <div class="person-copy">
        <div class="person-name"><b class="vn-user-title" title="${name}" dir="auto">${name}</b>
          ${self&&owner?'<small class="vn-self-label">ты</small>':''}
          ${badges}${quiet?'<small class="quiet-tag">Без звука у тебя</small>':''}
        </div>
        <div class="person-state" title="${esc(subtitle)}" data-peer-state="${id}">${esc(subtitle)}</div>
        <span data-person-game>${activity}</span>
        <veynelo-profile-music compact peer="${id}"></veynelo-profile-music>
      </div>
    </div>
    ${self?`<div class="vn-my-sound">
      <button class="vn-card-profile" type="button" data-edit-profile title="Изменить профиль">${icon('profile')}<span>Мой профиль</span></button>
      ${meter('Микрофон в комнате','vnSelfMeter')}
    </div>`:`<div class="volume-row vn-range">
      <button type="button" data-peer-mute="${id}" aria-label="Заглушить у себя · ${name}" aria-pressed="${quiet}" title="${quiet?'Вернуть звук':'Заглушить у себя'}">${icon(quiet?'volumeOff':'headphones')}</button>
      <input data-volume="${id}" type="range" min="0" max="200" value="${volume}" aria-label="Громкость · ${name}" aria-valuetext="${volume}%">
      <b>${volume}%</b></div>`}
  </article>`;
}

// A stage cut needs sustained evidence. A short interjection, a held slider
// or a keyboard user working in a tile must never move the focused control.
export function stageWait({now,leadSince,candidateSince,lockedUntil=0}) {
  return Math.max(0,leadSince+1550-now,candidateSince+280-now,lockedUntil-now);
}
export function stageFocus(state) {
  let host,abort,ticket=0,leadSince=0,candidateSince=0,challenger='',lockedUntil=0;
  const held=new Set();
  function defer(event) {
    if(event.type==='pointerdown')held.add(event.pointerId);
    else if(!['focusout','wheel'].includes(event.type))held.delete(event.pointerId);
    lockedUntil=performance.now()+480;
    arm(505);
  }
  function reset(){
    clearTimeout(ticket);ticket=0;
    abort?.abort();abort=null;
    held.clear();host=null;
    challenger='';leadSince=candidateSince=lockedUntil=0;
  }
  function arm(ms){clearTimeout(ticket);ticket=setTimeout(update,Math.ceil(ms));}
  function update(manual=false){
    clearTimeout(ticket);ticket=0;
    const grid=state.phase==='room'&&document.querySelector('.people-grid');
    if (!grid||state.roomView!=='stage'){
      if(grid)grid.querySelector('.stage-lead')?.classList.remove('stage-lead');
      return reset();
    }
    if(host!==grid) {
      reset();host=grid;abort=new AbortController();
      for(const ev of ['pointerdown','pointerup','pointercancel','lostpointercapture','focusout','wheel']){
        grid.addEventListener(ev,defer,{signal:abort.signal,passive:true,capture:true});
      }
      grid.addEventListener('click',e=>{
        const pin=e.target.closest('.vn-pin-seat');
        if(!pin)return;
        const card=pin.closest('[data-peer-card]');
        const id=card.dataset.peerCard;
        state.stagePinnedId=state.stagePinnedId===id?'':id;
        update(true);
        card.scrollIntoView({behavior:'instant',block:'nearest',inline:'nearest'});
      },{signal:abort.signal});
      // A pointer can be released outside a card (e.g. a button drag).
      const release=event=>{if(held.has(event.pointerId))defer(event);};
      for (const ev of ['pointerup','pointercancel'])window.addEventListener(ev,release,{signal:abort.signal,passive:true});
      window.addEventListener('blur',()=>held.clear(),{signal:abort.signal});
    }
    const cards=[...grid.children];
    const current=grid.querySelector('.stage-lead');
    const find=id=>id?cards.find(c=>c.dataset.peerCard===id):null;
    const now=performance.now();
    const pinned=find(state.stagePinnedId);
    if(!pinned)state.stagePinnedId='';
    const was=grid.querySelector('.vn-pin-seat[aria-pressed=true]');
    const active=pinned?.querySelector('.vn-pin-seat');
    if((was||null)!==(active||null)){
      if(was){was.title='Закрепить на сцене';was.setAttribute('aria-pressed','false');}
      if(active){active.title='Автоматически выбирать говорящего';active.setAttribute('aria-pressed','true');}
    }
    const target=pinned||find(state.activeSpeakerId)||current||find(state.stageLeadId)||cards.find(c=>c.dataset.peerCard!==state.selfId)||cards[0];
    if(!target || current===target){challenger='';return;}
    if (current&&!manual&&!pinned) {
      if(challenger!==target.dataset.peerCard){
        challenger=target.dataset.peerCard;candidateSince=now;
      }
      if(held.size||grid.querySelector(':focus-visible'))return;
      const ms=stageWait({now,leadSince,candidateSince,lockedUntil});
      if (ms>0)return arm(ms);
    }
    leadSince=now;challenger='';
    const from=current?beforeMove(cards):null;
    state.stageLeadId=target.dataset.peerCard;
    current?.classList.remove('stage-lead');
    target.classList.add('stage-lead');
    afterMove(from,cards);
  }
  return {update,reset};
}

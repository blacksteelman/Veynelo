import {bindMini} from './mini-player.js';
import {icon} from './icons.js';
import {beforeMove,afterMove,move,modeFor,reveal} from './move.js';
import {displayPlan,contactSize,nextMode} from './views-plan.js';
import {bindInspection} from './view-scale.js';

const KEY='voxora-screen-layout';
const label=(element,value)=>{if(element.textContent!==value)element.textContent=value;};
const change=(node,attr,value)=>{if(node.getAttribute(attr)!==String(value))node.setAttribute(attr,value);};
const roomMode=()=>{try{return nextMode(localStorage.getItem(KEY));}catch{return 'focus';}};
const layouts=[
  ['focus','Один экран','stageFocus','focus'],
  ['rail','Рядом','stageRail','side'],
  ['grid','Сетка','stageGrid','grid']
];
const connected=()=>!document.hidden&&document.documentElement.dataset.background!=='1';
const release=video=>{
  if(!video.srcObject)return;
  video.pause();
  video.srcObject=null;
};
const sync=(video,stream,paused)=>{
  // A preview must never be a second route to the speakers. Share the
  // existing MediaStream, don't acquire, clone, stop or re-negotiate tracks.
  video.muted=true;
  if(!stream){release(video);return;}
  if(video.srcObject!==stream)video.srcObject=stream;
  if(paused){if(!video.paused)video.pause();return;}
  if(video.paused)void video.play().catch(()=>{});
};
const placeKey=node=>node.dataset.share;
const allCells=box=>[...box.querySelectorAll('[data-share]')];

export function createMultiview(slot,{streamFor,activate,selfName=()=>'Твой экран',onLayout}){
  const tabs=slot.querySelector('[data-screen-tabs]');
  const stage=slot.querySelector('.screen-video-wrap');
  const side=slot.querySelector('[data-screen-side-list]');
  const controls=slot.querySelector('.screen-view-controls');
  const audio=slot.querySelector('.screen-audio-controls');
  const forOwner=new Map(),sideCells=new Map();
  let mode=roomMode(),active='',mine='',cache='',current='',reflow='',hold='';
  let owners=[];
  const frame=document.createElement('div');
  frame.className='vn-vision';
  stage.before(frame);
  frame.append(stage,side);
  const badge=document.createElement('span');
  badge.className='vn-camera-title';
  stage.append(badge);
  const dock=document.createElement('div');
  dock.className='vn-deck';
  controls.before(dock);
  dock.append(audio,controls);
  const inspect=bindInspection(slot);
  const mini=bindMini(slot);
  const report=slot.querySelector('.vn-video-stats');
  report.insertAdjacentHTML('beforeend','<b data-sent-to hidden></b>');
  const volume=audio.querySelector('label');
  for(const child of volume.childNodes)if(child.nodeType===3)child.textContent='';
  volume.insertAdjacentHTML('beforeend','<output aria-hidden="true"></output>');
  const screenSound=audio.querySelector('[data-screen-sound]');
  tabs.innerHTML=`<div class="vn-stations" role="group" aria-label="Кто в эфире"></div>
    <div class="vn-arrangement" role="group" aria-label="Расположение экранов">
    ${layouts.map(([value,title,glyph,attribute])=>`<button type="button" data-view="${value}" data-screen-${attribute}
      aria-label="${title}" title="${title}">${icon(glyph)}<span>${title}</span></button>`).join('')}
    </div>`;
  const stations=tabs.querySelector('.vn-stations');
  const arrangement=tabs.querySelector('.vn-arrangement');
  const choices=[...arrangement.children];
  const live=slot.querySelector('.screen-live'),waiting=stage.querySelector('.screen-waiting');
  const picture=stage.querySelector('video');
  const events=new AbortController();
  let playingFor='',ownerPaused=false,watching=false;
  live.setAttribute('role','status');
  function stateOfPlayer(){
    const track=picture.srcObject?.getVideoTracks()[0];
    const hasFrame=Boolean(track&&track.readyState==='live'&&!track.muted&&picture.readyState>=2&&
      picture.videoWidth>0&&!picture.paused&&!picture.error);
    if(hasFrame)playingFor=active;
    const slow=watching&&!ownerPaused&&!hasFrame;
    const state=ownerPaused?'paused':!watching?'hidden':hasFrame?'live':playingFor===active?'interrupted':'opening';
    if(slot.dataset.playback!==state)slot.dataset.playback=state;
    slot.classList.toggle('screen-ready',!slow);
    const title=state==='interrupted'?'Сигнал потерян':state==='opening'?'Ожидаем видео':ownerPaused?'Пауза':
         mine===active?'В эфире':watching?'Прямой эфир':'Эфир';
    if(slow&&!waiting.dataset.unconfirmed)label(waiting,picture.error?'Видео недоступно. Попробуй открыть его ещё раз.':
        state==='interrupted'?'Ждём восстановления видео…':'Ожидаем видеопоток…');
    if(hold!==title){hold=title;label(live,title);reveal(live,'menu');}
  }
  for(const type of ['waiting','emptied','playing','loadeddata','pause','error'])
    picture.addEventListener(type,stateOfPlayer,{signal:events.signal});
  const name=p=>p.id===mine?selfName():p.name;
  const show=id=>{
    if(!owners.some(p=>p.id===id))return;
    activate(id);
    // The clicked preview may have become the main tile.
    if(!document.activeElement||document.activeElement===document.body)forOwner.get(id)?.focus({preventScroll:true});
  };
  function choose(next){
    if(next==='rail'&&mode===next)next='focus'; // preserve old side-by-side shortcut
    mode=nextMode(next);
    try{localStorage.setItem(KEY,mode);}catch{}
    place();
  }
  for(const button of choices)button.onclick=()=>choose(button.dataset.view);
  tabs.onkeydown=event=>{
    const target=event.target.closest('button');
    if(!target)return;
    const order=[...target.parentNode.children];
    const count=order.length,index=order.indexOf(target);
    const next={ArrowRight:(index+1)%count,ArrowLeft:(index+count-1)%count,Home:0,End:count-1}[event.key];
    if(!Number.isInteger(next))return;
    event.preventDefault();event.stopPropagation();
    order[next]?.focus();
  };
  function place(){
    const compact=slot.matches('.screen-mini,.screen-collapsed,.screen-pip');
    const multiple=owners.length>1&&!compact;
    const view=multiple?mode:'focus';
    const next=view+'|'+owners.map(p=>p.id).join('|')+'|'+active+'|'+compact;
    const changed=next!==cache;
    const previous=changed&&cache&&connected()?beforeMove(allCells(frame),placeKey):null;
    cache=next;
    tabs.hidden=owners.length<2||slot.classList.contains('screen-mini');
    arrangement.hidden=!multiple;
    for(const b of choices)change(b,'aria-pressed',view===b.dataset.view);
    if(slot.dataset.stageView!==view)slot.dataset.stageView=view;
    slot.classList.toggle('screen-has-side',view!=='focus');
    side.hidden=view==='focus';
    if(changed){
      stage.dataset.share=active;
      const visible=new Set(view==='focus'?[]:owners.filter(p=>p.id!==active).map(p=>p.id));
      for(const [id,cell] of sideCells){
        if(visible.has(id))continue;
        exposure?.unobserve(cell.button);
        release(cell.video);cell.button.remove();sideCells.delete(id);
      }
      for(const [pos,p] of owners.entries()){
        if(p.id===active){stage.style.order=String(pos);continue;}
        if(!visible.has(p.id))continue;
        let cell=sideCells.get(p.id);
        if(!cell){
          const button=document.createElement('button');
          button.type='button';
          button.className='screen-side-item';
          button.dataset.screenSideOwner=p.id;
          button.dataset.share=p.id;
          button.innerHTML=`<video muted playsinline disablepictureinpicture aria-hidden="true"></video>
            <span class="vn-camera-title"></span><i aria-hidden="true">${icon('pause')}</i>`;
          const id=p.id;
          button.onclick=()=>show(id);
          side.append(button);
          cell={button,video:button.querySelector('video'),title:button.querySelector('span'),inView:!exposure};
          sideCells.set(id,cell);
          exposure?.observe(button);
        }
        cell.button.style.order=String(pos);
      }
      measure();
      if(previous)afterMove(previous,allCells(frame),placeKey);
    }
    onLayout?.(owners,active,watching,view,mine);
    for(const p of owners){
      const cell=sideCells.get(p.id);
      if(!cell)continue;
      label(cell.title,name(p));
      const title='Перейти к экрану · '+name(p)+(p.screenPaused?' · на паузе':'');
      change(cell.button,'aria-label',title);cell.button.title=title;
      cell.button.classList.toggle('is-still',Boolean(p.screenPaused));
      cell.paused=Boolean(p.screenPaused);
      syncOne(p.id,cell);
    }
  }
  const syncOne=(id,cell)=>{
    const stream=cell.inView&&connected()&&!side.hidden?streamFor(id):null;
    sync(cell.video,stream,cell.paused);
  };
  const exposure=globalThis.IntersectionObserver?new IntersectionObserver(entries=>{
    for(const entry of entries){
      const id=entry.target.dataset.share;
      const cell=sideCells.get(id);
      if(cell?.button!==entry.target)continue;
      cell.inView=entry.isIntersecting&&entry.intersectionRatio>.05;
      syncOne(id,cell);
    }
  },{threshold:[0,.05]}):null;
  const visibility=()=>{
    for(const [id,cell] of sideCells)syncOne(id,cell);
  };
  function measure(){
    const view=slot.dataset.stageView;
    const w=frame.clientWidth,h=frame.clientHeight;
    if(!w||!h)return;
    const plan=displayPlan(owners.length,w,h);
    const grid=view==='grid'?contactSize(w,h,plan.columns,plan.rows,[...frame.querySelectorAll('video')].map(v=>v.videoWidth/v.videoHeight)):null;
    const next=[plan.columns,plan.rows,plan.strip,view,w<470,grid?.width,grid?.height].join('.');
    if(next===reflow)return;
    reflow=next;
    frame.dataset.strip=plan.strip;
    if(grid){
      frame.style.setProperty('--cell-w',grid.width+'px');
      frame.style.setProperty('--cell-h',grid.height+'px');
    }
    frame.classList.toggle('is-slim',w<470);
  }
  frame.addEventListener('resize',e=>{
    if(e.target.tagName==='VIDEO'&&slot.dataset.stageView==='grid')measure();
  },{capture:true,signal:events.signal});
  const geometry=new ResizeObserver(measure);
  geometry.observe(frame);
  window.addEventListener('veynelo-background',visibility);
  function update({items,owner,self,view,drawing,volumePercent}){
    mine=self;active=owner.id;owners=items;
    watching=Boolean(view.watching);ownerPaused=Boolean(owner.screenPaused);
    const switched=current!==active;
    if(switched){
      current=active;playingFor='';
      inspect.reset();
      if(view.watching&&modeFor()!=='disabled')move(stage,'cut',[{opacity:.68},{opacity:1}],{kind:'menu'});
    }
    const contacts=new Set(items.map(p=>p.id));
    for(const [key,button] of forOwner)if(!contacts.has(key)){button.remove();forOwner.delete(key);}
    for(const p of owners){
      let button=forOwner.get(p.id);
      if(!button){
        button=document.createElement('button');
        button.type='button';
        button.dataset.screenTab=p.id;
        button.innerHTML=icon('monitorPlay')+'<span></span>';
        const id=p.id;
        button.onclick=()=>show(id);
        forOwner.set(id,button);stations.append(button);
      }
      change(button,'aria-pressed',p.id===active);
      label(button.querySelector('span'),name(p));
      button.title=name(p)+(p.screenPaused?' · на паузе':'');
      button.classList.toggle('is-still',Boolean(p.screenPaused));
    }
    place();
    if(switched&&!tabs.hidden){
      const b=forOwner.get(active);
      stations.scrollLeft=Math.max(0,b.offsetLeft-(stations.clientWidth-b.offsetWidth)/2);
    }
    label(badge,name(owner));
    stateOfPlayer();
    const speaker=screenSound.getAttribute('aria-pressed')==='true';
    const text=screenSound.textContent;
    if(text&&!screenSound.querySelector('svg')){
      screenSound.title=text;
      change(screenSound,'aria-label',text);
      screenSound.innerHTML=icon(speaker?'speakerOn':'speakerOff')+'<span></span>';
      screenSound.querySelector('span').textContent=text;
    }
    setVolume(volumePercent);
    inspect.update(view.watching,drawing);
    mini.update();
  }
  function setVolume(n){
    label(volume.querySelector('output'),n+'%');
    const level=volume.querySelector('input');
    if(level.value!==String(n))level.value=n;
    level.style.setProperty('--vn-fill',n+'%');
    change(level,'aria-valuetext',n+'%');
  }
  function revealMore(menu){reveal(menu,'menu','bottom');}
  function destroy(){
    events.abort();
    geometry.disconnect();
    exposure?.disconnect();
    inspect.destroy();
    mini.destroy();
    window.removeEventListener('veynelo-background',visibility);
    for(const cell of sideCells.values())release(cell.video);
    forOwner.clear();sideCells.clear();
    tabs.onkeydown=null;
  }
  return {update,destroy,volume:setVolume,revealMore};
}

import {NAV_KEY,NAV_MIN,NAV_FOLDED,NAV_MAX,navLimit,savedNavigation,setNavigation,clampNav} from './nav-width.js';

export const DEFAULT_CHAT_WIDTH=340;
const WORKSPACE_KEY='voxora-workspace-v1';
const clamp=(n,min,max)=>Math.max(min,Math.min(max,Math.round(n)));
const width=(n,min,max,fallback=null)=>Number.isFinite(n)&&n>0?clamp(n,min,max):fallback;
export function normalizeWorkspace(value={}) {
  return {
    collapsed:value?.collapsed===true,
    chatWidth:width(Number(value?.chatWidth),280,630,DEFAULT_CHAT_WIDTH),
    channelWidth:width(Number(value?.channelWidth),304,680),
    mixWidth:width(value?.mixWidth,260,450),
    presenceWidth:width(value?.presenceWidth,242,450),
    navWidth:width(value?.navWidth,NAV_FOLDED,NAV_MAX)
  };
}
export function chatWidthLimit(viewport,navWidth=224){
  return Math.max(280,Math.min(630,Math.floor(viewport-navWidth-432)));
}
export function dimensions(settings,view,room,dense){
  // These match the automatic grid tracks in home.css. Keep the saved sizes
  // untouched when a smaller display or a different DPI constrains the view.
  const navFallback=dense?222:clamp(view*.178,240,310);
  const folded=settings.navWidth===NAV_FOLDED;
  const nav=settings.navWidth==null?navFallback:clampNav(settings.navWidth,view);
  const usedNav=view<=900||room&&settings.collapsed?0:nav;
  const tools=room&&view>=1340&&!dense?64:0;
  // The two panels are alternatives on the same grid track. An untouched
  // call must keep the listener and every voice at the same position when
  // chat opens. Custom sizes remain independent and the lobby still flexes.
  const mixer=room&&view>=1340?DEFAULT_CHAT_WIDTH:clamp(view*.21,278,356);
  const maxSide=Math.floor(view-tools-usedNav-(room?432:480));
  const side=(s,min,max,flex)=>[min,Math.max(min,Math.min(max,maxSide)),clamp(s??flex,min,Math.max(min,Math.min(max,maxSide)))];
  return {
    navWidth:[NAV_FOLDED,navLimit(view),folded?NAV_FOLDED:nav],
    chatWidth:[280,chatWidthLimit(view-tools,usedNav),Math.min(settings.chatWidth,chatWidthLimit(view-tools,usedNav))],
    channelWidth:side(settings.channelWidth,304,680,clamp(view*.3,372,630)),
    mixWidth:side(settings.mixWidth,260,450,mixer),
    presenceWidth:side(settings.presenceWidth,242,450,clamp(view*.20,252,340))
  };
}
export function stepWidth(key,value,dir,min,max,step=12){
  if(key==='Home')return min;
  if(key==='End')return max;
  const proposed=value+(key==='ArrowLeft'?-1:1)*dir*step;
  if(min===NAV_FOLDED&&(proposed<NAV_MIN||value===NAV_FOLDED))
    return proposed>value?NAV_MIN:NAV_FOLDED;
  return clamp(proposed,min,max);
}
function load(storage){
  let pref={};
  try{
    const saved=JSON.parse(storage.getItem(WORKSPACE_KEY)||'{}');
    if(saved&&typeof saved==='object'&&!Array.isArray(saved))pref=saved;
    if(pref.collapsed===undefined)pref.collapsed=storage.getItem('voxora-nav-collapsed')==='1';
    const old=savedNavigation(storage);
    if(old!=null)pref.navWidth=old;
  }catch{}
  const normalized=normalizeWorkspace(pref);
  if(normalized.navWidth!=null)normalized.navWidth=clampNav(normalized.navWidth);
  return normalized;
}
const defs=[
  ['navWidth','navResizeHandle','#workspaceChannels,#vnLobbyNav','Навигация',1,900],
  ['chatWidth','chatResizeHandle','#workspaceChat','Чат комнаты',-1,1050],
  ['mixWidth','mixResizeHandle','#vnMix','Пульт звука',-1,1339],
  ['presenceWidth','presenceResizeHandle','#serverMembers,aside[data-server-presence]','Люди сервера',-1,980]
];
// Channel sheets live outside the voice UI and survive re-rendering it.
// Keep one owner of dimensions and one grip per mounted sheet.
const readers=new WeakMap();
export function connectSheet(root,sheet){
  return readers.get(root)?.(sheet);
}
function separator(panel,id,label,axis){
  const grip=panel.querySelector('#'+id)||document.createElement('div');
  grip.id=id;
  grip.classList.add('vn-splitter');
  grip.dataset.side=axis===1?'left':'right';
  grip.tabIndex=0;
  if(!panel.id)panel.id='lobbyPresence';
  grip.setAttribute('role','separator');
  grip.setAttribute('aria-label',label+' · ширина');
  grip.setAttribute('aria-controls',panel.id);
  grip.setAttribute('aria-orientation','vertical');
  grip.setAttribute('aria-description','Стрелки меняют ширину, Shift ускоряет, Ctrl задаёт шаг в один пиксель. Двойной щелчок или Delete восстанавливает автоматический размер.');
  grip.title=label+' · потяни за край. Двойной щелчок — вернуть ширину';
  if(!grip.parentElement)panel.append(grip);
  return grip;
}

// Attach directly to the separators, never inspect bounding boxes on global
// pointermove. No media nodes or list items are replaced during a resize.
export function mountWorkspaceLayout(root,{storage=localStorage,onSaveError=()=>{}}={}){
  if(!root)return ()=>{};
  const toggle=root.querySelector('#workspaceNavigation');
  const room=!!toggle,html=document.documentElement,settings=load(storage);
  const events=new AbortController(),{signal}=events;
  const tracks=[];
  let drag=null,frame=0,limits={};
  const save=()=>{
    try{
      storage.setItem(WORKSPACE_KEY,JSON.stringify(settings));
      storage.setItem('voxora-nav-collapsed',settings.collapsed?'1':'0');
      if(settings.navWidth==null)storage.removeItem(NAV_KEY);
      else storage.setItem(NAV_KEY,String(settings.navWidth));
    }catch{onSaveError();}
  };
  const write=(node,key,value)=>{
    const s=String(value);
    if(node.getAttribute(key)!==s)node.setAttribute(key,s);
  };
  function render(){
    cancelAnimationFrame(frame);frame=0;
    if(!root.isConnected)return;
    const view=window.innerWidth;
    limits=dimensions(settings,view,room,html.dataset.density==='dense');
    if(drag&&drag.next!=null){
      const [min,max]=limits[drag.track.key];
      settings[drag.track.key]=drag.track.dir===1?clampNav(drag.next,view):clamp(drag.next,min,max);
      limits=dimensions(settings,view,room,html.dataset.density==='dense');
    }
    setNavigation(html,settings.navWidth,view);
    if(toggle){
      const expanded=view>900&&!settings.collapsed;
      root.classList.toggle('navigation-collapsed',view>900&&settings.collapsed);
      write(toggle,'aria-expanded',expanded);
      write(toggle,'aria-label',expanded?'Свернуть боковую панель':'Развернуть боковую панель');
      write(toggle,'title',toggle.getAttribute('aria-label')+' · Ctrl + \\');
      write(toggle,'aria-keyshortcuts','Control+\\');
    }
    for(const [key,prop] of [['presenceWidth','--vn-presence'],['mixWidth','--vn-mix-width'],['chatWidth','--workspace-chat-width']]){
      const value=limits[key][2]+'px';
      if(root.style.getPropertyValue(prop)!==value)root.style.setProperty(prop,value);
    }
    for(const t of tracks){
      const [min,max,current]=limits[t.key];
      const disabled=view<=t.breakpoint;
      if(t.key==='channelWidth'){
        for(const el of [root,t.grip.parentElement]){
          const prop='--vn-reading-width';
          if(!el)continue;
          if(disabled)el.style.removeProperty(prop);
          else if(el.style.getPropertyValue(prop)!==current+'px')el.style.setProperty(prop,current+'px');
        }
      }
      if(t.grip.hidden!==disabled)t.grip.hidden=disabled;
      write(t.grip,'aria-valuemin',min);
      write(t.grip,'aria-valuemax',max);
      write(t.grip,'aria-valuenow',current);
      write(t.grip,'aria-valuetext',current===NAV_FOLDED?'Только значки':current+' пикселей');
    }
  }
  const queue=()=>{if(!frame)frame=requestAnimationFrame(render);};
  function end(commit){
    if(!drag)return;
    const {track,id,before}=drag;
    if(commit)render();
    else settings[track.key]=before;
    drag=null;
    root.classList.remove('workspace-resizing');
    delete track.grip.dataset.active;
    try{if(track.grip.hasPointerCapture(id))track.grip.releasePointerCapture(id);}catch{}
    if(commit)save();
    else render();
  }
  function reset(track){
    settings[track.key]=track.key==='chatWidth'?DEFAULT_CHAT_WIDTH:null;
    render();save();
  }
  function installGrip(panel,key,id,label,dir,bp,signal){
    if(!panel)return;
    const grip=separator(panel,id,label,dir);
    const breakpoint=key==='presenceWidth'&&!room?1120:bp;
    const track={key,dir,grip,breakpoint};
    tracks.push(track);
    grip.addEventListener('pointerdown',event=>{
      if(drag||event.button!==0||!event.isPrimary||innerWidth<=breakpoint)return;
      event.preventDefault();
      grip.focus({preventScroll:true});
      try{grip.setPointerCapture(event.pointerId);}catch{return;}
      drag={track,id:event.pointerId,before:settings[key],initial:limits[key][2],x:event.clientX};
      root.classList.add('workspace-resizing');
      grip.dataset.active='1';
    },{signal});
    grip.addEventListener('pointermove',event=>{
      if(drag?.id!==event.pointerId||drag.track!==track)return;
      drag.next=drag.initial+dir*(event.clientX-drag.x);
      queue();
    },{signal,passive:true});
    for(const type of ['pointerup','pointercancel','lostpointercapture']){
      grip.addEventListener(type,event=>{
        if(event.pointerId===drag?.id&&drag.track===track)end(type==='pointerup');
      },{signal});
    }
    grip.addEventListener('dblclick',e=>{e.preventDefault();reset(track);},{signal});
    grip.addEventListener('keydown',e=>{
      if(drag)return;
      if(e.key==='Delete'||e.key==='Backspace'){
        e.preventDefault();e.stopPropagation();reset(track);return;
      }
      const [min,max,current]=limits[key];
      if(e.key==='Enter'&&dir===1)settings.navWidth=current===NAV_FOLDED?null:NAV_FOLDED;
      else if(['Home','End','ArrowLeft','ArrowRight'].includes(e.key))
        settings[key]=stepWidth(e.key,current,dir,min,max,e.ctrlKey?1:e.shiftKey?36:12);
      else return;
      e.preventDefault();e.stopPropagation();render();save();
    },{signal});
    return track;
  }
  for(const [key,id,selector,label,dir,bp] of defs){
    installGrip(root.querySelector(selector),key,id,label,dir,bp,signal);
  }
  if(room)readers.set(root,sheet=>{
    sheet.id=sheet.id||'vnVoiceConversation';
    root.classList.add('vn-has-reader');
    const life=new AbortController();
    const track=installGrip(sheet,'channelWidth','channelResizeHandle','Каналы и переписка',-1,1059,life.signal);
    render();
    const detach=()=>{
      if(life.signal.aborted)return;
      if(drag?.track===track)end(false);
      life.abort();
      tracks.splice(tracks.indexOf(track),1);
      track.grip.remove();
      root.classList.remove('vn-has-reader');
      signal.removeEventListener('abort',detach);
      for(const el of [root,sheet])el.style.removeProperty('--vn-reading-width');
    };
    signal.addEventListener('abort',detach,{once:true});
    return detach;
  });
  toggle?.addEventListener('click',()=>{end(false);settings.collapsed=!settings.collapsed;render();save();},{signal});
  root.addEventListener('click',e=>{
    const expand=e.target.closest('[data-vn-unfold-nav]'),fold=e.target.closest('[data-vn-fold-nav]');
    if(!expand&&!fold)return;
    settings.navWidth=expand?null:NAV_FOLDED;
    render();save();
    root.querySelector(expand?'#vnGoHome,#mainVoiceChannel':'[data-vn-unfold-nav]')?.focus({preventScroll:true});
  },{signal});
  window.addEventListener('keydown',e=>{
    if(drag&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();end(false);return;}
    if(room&&e.code==='Backslash'&&e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.shiftKey&&!e.repeat&&innerWidth>900&&
      !e.target.closest?.('input,textarea,[contenteditable],select')&&!document.querySelector('.modal-bg,[role=dialog]:not([hidden]).field-pop')){
      e.preventDefault();e.stopImmediatePropagation();toggle.click();toggle.focus({preventScroll:true});
    }
  },{capture:true,signal});
  window.addEventListener('blur',()=>end(false),{signal});
  window.addEventListener('resize',()=>{end(false);queue();},{signal});
  const observer=new MutationObserver(queue);
  observer.observe(html,{attributes:true,attributeFilter:['data-density']});
  render();
  return ()=>{end(false);readers.delete(root);events.abort();observer.disconnect();cancelAnimationFrame(frame);};
}

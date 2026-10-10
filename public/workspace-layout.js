export const DEFAULT_CHAT_WIDTH=340;
export function normalizeWorkspace(value={}) {
  return {collapsed:value?.collapsed===true,chatWidth:Math.round(Math.max(280,Math.min(480,Number(value?.chatWidth)||DEFAULT_CHAT_WIDTH)))};
}
export function chatWidthLimit(viewport,navWidth=224) {return Math.max(280,Math.min(480,Math.floor(viewport-navWidth-400)));}

// Local layout only. No media, focus, chat DOM or server state is replaced.
export function mountWorkspaceLayout(root,{storage=localStorage,onSaveError=()=>{}}={}) {
  const key='voxora-workspace-v1',toggle=root.querySelector('#workspaceNavigation'),handle=root.querySelector('#chatResizeHandle');
  let settings;try{settings=normalizeWorkspace(JSON.parse(storage.getItem(key)||'{}'));}catch{settings=normalizeWorkspace();}
  const events=new AbortController();let drag=null;
  const save=()=>{try{storage.setItem(key,JSON.stringify(settings));}catch{onSaveError();}};
  function sync(){
    const expanded=innerWidth>760&&!settings.collapsed;
    root.classList.toggle('navigation-collapsed',innerWidth>760&&settings.collapsed);
    toggle.setAttribute('aria-expanded',String(expanded));
    toggle.setAttribute('aria-label',expanded?'Свернуть боковую панель':'Развернуть боковую панель');toggle.title=toggle.getAttribute('aria-label');
    const navWidth=innerWidth>760&&!settings.collapsed?(innerWidth>=1500?240:innerWidth>1050?224:200):0;
    const max=chatWidthLimit(innerWidth,navWidth),width=Math.min(settings.chatWidth,max);
    root.style.setProperty('--workspace-chat-width',width+'px');
    handle.setAttribute('aria-valuenow',String(width));handle.setAttribute('aria-valuemin','280');handle.setAttribute('aria-valuemax',String(max));
    handle.setAttribute('aria-valuetext',`${width} пикселей`);
  }
  function stop(commit=false){
    if(!drag)return;const active=drag;drag=null;
    if(!commit)settings.chatWidth=active.before;
    root.classList.remove('workspace-resizing');
    try{if(handle.hasPointerCapture(active.id))handle.releasePointerCapture(active.id);}catch{}
    sync();if(commit)save();
  }
  toggle.addEventListener('click',()=>{settings.collapsed=!settings.collapsed;sync();save();},{signal:events.signal});
  handle.addEventListener('pointerdown',event=>{
    if(event.button!==0||innerWidth<=1050)return;
    event.preventDefault();handle.focus();drag={id:event.pointerId,x:event.clientX,width:Number(handle.getAttribute('aria-valuenow')),before:settings.chatWidth};
    try{handle.setPointerCapture(event.pointerId);}catch{drag=null;return;}
    root.classList.add('workspace-resizing');
  },{signal:events.signal});
  handle.addEventListener('pointermove',event=>{
    if(!drag||event.pointerId!==drag.id)return;
    settings.chatWidth=Math.round(Math.max(280,Math.min(Number(handle.getAttribute('aria-valuemax')),drag.width+drag.x-event.clientX)));sync();
  },{signal:events.signal});
  handle.addEventListener('pointerup',()=>stop(true),{signal:events.signal});
  handle.addEventListener('pointercancel',()=>stop(),{signal:events.signal});
  handle.addEventListener('lostpointercapture',()=>stop(),{signal:events.signal});
  handle.addEventListener('dblclick',()=>{settings.chatWidth=DEFAULT_CHAT_WIDTH;sync();save();},{signal:events.signal});
  handle.addEventListener('keydown',event=>{
    if(drag||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
    event.preventDefault();event.stopPropagation();
    const current=Number(handle.getAttribute('aria-valuenow')),max=Number(handle.getAttribute('aria-valuemax'));
    settings.chatWidth=event.key==='Home'?280:event.key==='End'?max:Math.max(280,Math.min(max,current+(event.key==='ArrowLeft'?1:-1)*(event.shiftKey?40:20)));
    sync();save();
  },{signal:events.signal});
  window.addEventListener('keydown',event=>{if(drag&&event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();stop();}},{capture:true,signal:events.signal});
  window.addEventListener('blur',()=>stop(),{signal:events.signal});
  window.addEventListener('resize',()=>{stop();sync();},{signal:events.signal});
  sync();
  return ()=>{stop();events.abort();};
}

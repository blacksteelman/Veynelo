// One owner for presentation state: DOM fullscreen, Desktop fullscreen, or window fallback.
export function createScreenPresentation({onChange=()=>{},notify=()=>{},desktop=globalThis.window?.voxoraDesktop}={}) {
  let stage=null,anchor=null,events=null,timer=null,mode='',generation=0,focus=null,offDesktop=null;
  const active=()=>Boolean(stage);
  function reveal(){
    if(!stage)return;stage.classList.remove('screen-idle');clearTimeout(timer);
    timer=setTimeout(()=>{if(stage&&!stage.querySelector(':focus-visible'))stage.classList.add('screen-idle');},2200);
  }
  function restore(){
    ++generation;clearTimeout(timer);events?.abort();events=null;offDesktop?.();offDesktop=null;
    const old=stage;stage=null;mode='';if(!old)return;
    old.classList.remove('screen-expanded','screen-idle');old.removeAttribute('data-presentation');
    if(anchor?.isConnected)anchor.replaceWith(old);else old.remove();anchor=null;
    if(focus?.isConnected)focus.focus({preventScroll:true});focus=null;onChange();
  }
  async function exit(){
    const previous=stage,previousMode=mode;restore();
    if(previous&&document.fullscreenElement===previous)await document.exitFullscreen().catch(()=>{});
    if(previousMode==='desktop')await desktop?.setScreenFullscreen?.(false).catch(()=>{});
  }
  async function enter(element){
    if(stage)return exit();if(!element?.isConnected)return;
    const current=++generation;stage=element;focus=document.activeElement;mode='pending';
    anchor=document.createComment('voxora-player-home');element.before(anchor);document.body.append(element);
    element.classList.add('screen-expanded');element.classList.remove('screen-mini');
    events=new AbortController();const signal=events.signal;
    element.addEventListener('pointermove',reveal,{signal});element.addEventListener('pointerdown',reveal,{signal});element.addEventListener('focusin',reveal,{signal});
    document.addEventListener('keydown',event=>{if(event.key==='Escape'){
      // Let the active child surface handle Escape and restore its own focus.
      if(event.target?.closest?.('#vnInspection,[data-screen-more],#vnVideoReport'))return;
      event.preventDefault();event.stopImmediatePropagation();void exit();
    }else reveal();},{capture:true,signal});
    document.addEventListener('fullscreenchange',()=>{if(stage&&mode==='native'&&document.fullscreenElement!==stage)restore();},{signal});
    try{if(!element.requestFullscreen)throw Error('Fullscreen API unavailable');await element.requestFullscreen({navigationUI:'hide'});if(current!==generation){if(document.fullscreenElement===element)await document.exitFullscreen();return;}mode='native';}
    catch(error){
      if(current!==generation)return;
      console.info('Fullscreen API fallback:',error.name||error.message);
      const enabled=await desktop?.setScreenFullscreen?.(true).catch(()=>false);
      if(current!==generation){if(enabled)await desktop?.setScreenFullscreen?.(false);return;}
      mode=enabled?'desktop':'window';
      if(mode==='window')notify('Развёрнуто внутри окна. Браузер не разрешил системный полный экран.');
      if(mode==='desktop')offDesktop=desktop.onScreenFullscreen?.(value=>{if(!value&&stage)restore();});
    }
    if(stage){stage.dataset.presentation=mode;reveal();onChange();}
  }
  return {active,enter,exit,reveal};
}

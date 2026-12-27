// Browser adapters. Licences live in public/vendor/notices.
import {curves} from './curves.js';

const still=()=>document.hidden||document.documentElement.dataset.motion==='off'||
  ['minimal','disabled'].includes(document.documentElement.dataset.motionMode)||
  matchMedia('(prefers-reduced-motion: reduce)').matches;

// SmoothUI · use-active-tab-indicator.ts. Offsets relative to a positioned
// tablist work while its parent translates. Each underline remains attached
// to the selected tab during a resize, with no observer on the document.
function selectedBox(list,selector) {
  const tab=list.querySelector(selector);
  return tab?{left:tab.offsetLeft,top:tab.offsetTop,width:tab.offsetWidth,height:tab.offsetHeight,tab}:null;
}
const markers=new WeakMap();
export function moveSelection(list,change,selector='[aria-pressed="true"]') {
  if(!list||still()){change();return;}
  const old=selectedBox(list,selector);
  change();
  const next=selectedBox(list,selector);
  if(!old||!next||!next.width||old.tab===next.tab)return;
  const pending=markers.get(list);
  // On rapid input start from the actual visible location, not the last target.
  const rect=pending?.element?.getBoundingClientRect();
  const target=next.tab.getBoundingClientRect();
  const x=rect?.width?rect.left-target.left:old.left-next.left;
  const w=rect?.width||old.width;
  pending?.animation?.cancel();
  pending?.element?.remove();
  const element=document.createElement('i');
  element.className='vn-running-line';
  element.setAttribute('aria-hidden','true');
  next.tab.append(element);
  const animation=element.animate([{transform:`translateX(${x}px) scaleX(${w/next.width})`},{transform:'none'}],
    {duration:190,easing:CSS.supports('animation-timing-function',curves.settle)?curves.settle:'ease-out'});
  markers.set(list,{element,animation});
  const clear=()=>{element.remove();if(markers.get(list)?.element===element)markers.delete(list);};
  animation.onfinish=animation.oncancel=clear;
}

// SmoothUI · dock/index.tsx. Limit affected neighbours and keep hit areas fixed.
export function falloffAt(delta,distance) {
  const spread=Math.abs(delta);
  return spread>=distance?0:(Math.cos(Math.PI*spread/distance)+1)*.5;
}
export function dockInfluence(dock) {
  if(!dock)return;
  let boxes,frame=0,x;
  function clear() {
    cancelAnimationFrame(frame);frame=0;
    for(const {item} of boxes||[])item.style.removeProperty('--vn-lift');
    boxes=null;
  }
  function project(){
    frame=0;
    if(!dock.isConnected||still()||document.documentElement.dataset.fx==='eco')return clear();
    if(!boxes)boxes=[...dock.querySelectorAll('.round-control:enabled')].map(item=>{
      const rect=item.getBoundingClientRect();return {item,mid:rect.left+rect.width/2};
    });
    for(const {item,mid} of boxes){
      const strength=falloffAt(x-mid,125);
      const value=String(Math.round(strength*32)/32);
      if(item.style.getPropertyValue('--vn-lift')!==value)item.style.setProperty('--vn-lift',value);
    }
  }
  dock.addEventListener('pointermove',event=>{
    if(event.pointerType!=='mouse'||event.buttons)return;
    x=event.clientX;
    if(!frame)frame=requestAnimationFrame(project);
  },{passive:true});
  for(const type of ['pointerleave','pointercancel','pointerdown'])dock.addEventListener(type,clear);
}

// UI Layouts · animated-beam.tsx. Coordinates already come from the volume
// field geometry, so a peer never needs a getBoundingClientRect per frame.
export function beamPath(startX,startY,endX,endY,curvature=0) {
  const controlY=(startY+endY)*.5-curvature;
  return `M ${startX},${startY} Q ${(startX+endX)/2},${controlY} ${endX},${endY}`;
}

// Browser adapters. Licences live in public/vendor/notices.
import {move,easing,modeFor,milliseconds} from './move.js';

const still=()=>!milliseconds('layout');

// SmoothUI · use-active-tab-indicator.ts. An underline is attached to its
// target and follows it through a resize. For a segmented radio group keep
// one moving surface behind the labels, including in a wrapped second row.
const markers=new WeakMap();
export function moveSelection(list,change,selector='[aria-pressed="true"]') {
  if(!list){change();return;}
  const pending=markers.get(list);
  const old=list.querySelector(selector);
  const enabled=!still()&&old;
  const live=enabled&&pending?.element.getBoundingClientRect();
  const from=enabled&&(live?.width?live:old.getBoundingClientRect());
  pending?.animation.cancel();
  pending?.element.remove();
  markers.delete(list);
  change();
  if(!from?.width||!list.isConnected)return;
  const next=list.querySelector(selector);
  if(!next||next===old)return;
  const segment=list.classList.contains('vn-segments');
  const element=document.createElement('i');
  element.className='vn-running-line';
  element.setAttribute('aria-hidden','true');
  next.append(element);
  const clear=()=>{element.remove();if(markers.get(list)?.element===element)markers.delete(list);};
  const tab=next.getBoundingClientRect();
  const box=element.getBoundingClientRect();
  if(!tab.width||!tab.height||!box.width||!box.height){clear();return;}
  // Both DOMRects are screen-space. WebView zoom and a modal's entry
  // transform apply to the line too, so undo that scale for CSS distances.
  const style=getComputedStyle(next);
  const width=style.boxSizing==='border-box'?parseFloat(style.width):next.offsetWidth;
  const height=style.boxSizing==='border-box'?parseFloat(style.height):next.offsetHeight;
  const sx=(width||tab.width)/tab.width,sy=(height||tab.height)/tab.height;
  const x=(from.left-box.left)*sx;
  const y=(live?.width||segment
    ?from.top+from.height*.5-box.top-box.height*.5
    :from.bottom-tab.bottom)*sy;
  const start=`translate(${x}px,${y}px) scale(${from.width/box.width},${segment?from.height/box.height:1})`;
  const animation=move(element,'selection',[{transform:start},{transform:'none'}],
    {kind:'panel',curve:easing.select,done:clear});
  if(animation)markers.set(list,{element,animation});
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
    if(!dock.isConnected||modeFor()!=='full')return clear();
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
    if(event.pointerType!=='mouse'||event.buttons||modeFor()!=='full')return;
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

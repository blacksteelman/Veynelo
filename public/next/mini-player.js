import {icon} from './icons.js';
const KEY='voxora-screen-position';
const norm=(n,backup)=>Number.isFinite(n)?Math.max(0,Math.min(1,n)):backup;
export const sanitizePosition=value=>({x:norm(value?.x,1),y:norm(value?.y,0)});
function read(){try{return sanitizePosition(JSON.parse(localStorage.getItem(KEY)));}catch{return sanitizePosition();}}
function save(pos){try{localStorage.setItem(KEY,JSON.stringify(pos));}catch{}}
export function miniFrame(outerW,outerH,innerW,innerH){
  const maxX=Math.max(0,outerW-innerW),maxY=Math.max(0,outerH-innerH);
  const left=Math.min(12,maxX/2),top=Math.min(10,maxY/2);
  return {left,top,dx:maxX-2*left,dy:maxY-2*top};
}
// Prefer the closest clear position to the requested point. Keep free
// placement during a drag. If the stage has no room for an unobstructed
// mini-player, preserve the user's preference and keep the grip accessible.
export function clearPlacement(x,y,w,h,frame,obstacles){
  const {left,top,dx,dy}=frame,ex=left+dx,ey=top+dy;
  const xs=new Set([x,left,ex]),ys=new Set([y,top,ey]);
  const free=(a,b)=>obstacles.every(o=>a+w<=o.left||a>=o.right||b+h<=o.top||b>=o.bottom);
  if(free(x,y))return {x,y};
  for(const o of obstacles){
    xs.add(Math.floor(o.left)-w);xs.add(Math.ceil(o.right));
    ys.add(Math.floor(o.top)-h);ys.add(Math.ceil(o.bottom));
  }
  let distance=Infinity,chosen={x,y};
  for(const a of xs)for(const b of ys){
    if(a<left||a>ex||b<top||b>ey)continue;
    const cost=(x-a)**2+(y-b)**2;
    if(cost>=distance||!free(a,b))continue;
    distance=cost;chosen={x:a,y:b};
  }
  return chosen;
}

export function bindMini(slot){
  const header=slot.querySelector('.screen-heading');
  const grip=document.createElement('button');
  grip.type='button';grip.hidden=true;
  grip.dataset.miniMove='';
  grip.setAttribute('aria-label','Переместить мини-плеер. Стрелки двигают, Home возвращает в угол.');
  grip.setAttribute('aria-keyshortcuts','ArrowLeft ArrowRight ArrowDown ArrowUp Home');
  grip.title='Переместить мини-плеер · стрелки';
  grip.innerHTML=icon('move');
  header.prepend(grip);
  let drag=null,pending=0,pos=read(),displayed=pos,parent=null,settling=0;
  const events=new AbortController(),signal=events.signal;
  const bounds=()=>miniFrame(parent.clientWidth,parent.clientHeight,slot.offsetWidth,slot.offsetHeight);
  function paint(){
    pending=0;
    if(!parent||!slot.isConnected)return;
    const space=bounds();
    const {left,top,dx,dy}=space;
    let x=left+pos.x*dx,y=top+pos.y*dy;
    if(!drag){
      const root=parent.getBoundingClientRect();
      const avoid=[];
      for(const el of parent.querySelectorAll('.live-field .field-avatar,.live-field .field-caption,.v6-stage-heading')){
        const box=el.getBoundingClientRect();
        if(!box.width||!box.height)continue;
        const offX=root.left-parent.scrollLeft,offY=root.top-parent.scrollTop;
        avoid.push({left:box.left-offX-7,right:box.right-offX+7,top:box.top-offY-6,bottom:box.bottom-offY+6});
      }
      ({x,y}=clearPlacement(x,y,slot.offsetWidth,slot.offsetHeight,space,avoid));
    }
    displayed={x:dx?(x-left)/dx:pos.x,y:dy?(y-top)/dy:pos.y};
    slot.style.setProperty('--vn-mini-left',Math.round(x)+'px');
    slot.style.setProperty('--vn-mini-top',Math.round(y)+'px');
  }
  const frame=()=>{if(!pending)pending=requestAnimationFrame(paint);};
  const size=new ResizeObserver(frame);
  function finish(cancel=false){
    if(!drag)return;
    const start=drag;drag=null;
    if(header.hasPointerCapture(start.id))header.releasePointerCapture(start.id);
    slot.classList.remove('is-moving');
    if(cancel)pos=start.previous;else save(pos);
    frame();
  }
  function update(){
    const next=slot.matches('.screen-mini:not([hidden],.screen-expanded,.screen-collapsed)')?slot.offsetParent:null;
    if(next===parent)return;
    finish();
    size.disconnect();
    clearTimeout(settling);
    grip.hidden=!next;
    parent=next;
    if(parent){paint();size.observe(parent);size.observe(slot);settling=setTimeout(frame,270);}
  }
  header.addEventListener('pointerdown',e=>{
    if(!parent||!e.isPrimary||e.button!==0||e.target.closest('button:not([data-mini-move])'))return;
    if(e.pointerType==='mouse')e.preventDefault();
    grip.focus({preventScroll:true});
    header.setPointerCapture(e.pointerId);
    const {dx,dy}=bounds();
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,dx,dy,pos:displayed,previous:pos};
    slot.classList.add('is-moving');
  },{signal});
  header.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    pos=sanitizePosition({x:drag.dx?drag.pos.x+(e.clientX-drag.x)/drag.dx:drag.pos.x,
      y:drag.dy?drag.pos.y+(e.clientY-drag.y)/drag.dy:drag.pos.y});
    frame();
  },{signal});
  for(const type of ['pointerup','pointercancel','lostpointercapture'])
    header.addEventListener(type,()=>finish(type==='pointercancel'),{signal});
  grip.addEventListener('keydown',e=>{
    if(!parent)return;
    if(e.key==='Escape'&&drag){e.stopPropagation();finish(true);return;}
    const {dx,dy}=bounds();
    const d=e.shiftKey?60:18;
    if(e.key.startsWith('Arrow')&&!pending)pos={...displayed};
    if(e.key==='Home')pos=sanitizePosition();
    else if(e.key==='ArrowRight')pos.x=norm(pos.x+d/(dx||1),1);
    else if(e.key==='ArrowLeft')pos.x=norm(pos.x-d/(dx||1),0);
    else if(e.key==='ArrowUp')pos.y=norm(pos.y-d/(dy||1),0);
    else if(e.key==='ArrowDown')pos.y=norm(pos.y+d/(dy||1),1);
    else return;
    e.preventDefault();e.stopPropagation();frame();save(pos);
  },{signal});
  function destroy(){
    finish();
    cancelAnimationFrame(pending);pending=0;
    size.disconnect();
    clearTimeout(settling);events.abort();
  }
  return {update,destroy};
}

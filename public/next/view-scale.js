import {icon} from './icons.js';
import {reveal} from './move.js';
import {panLimits} from './views-plan.js';

const clamp=(value,max)=>Math.max(-max,Math.min(max,value));
export function bindInspection(slot){
  let pending=0,previous=0,level=1,x=0,y=0,drag=null,draw=false,shown=false;
  const focus=slot.querySelector('.screen-video-wrap');
  const picture=focus.querySelector('video');
  const deck=slot.querySelector('.vn-deck');
  const ui=document.createElement('div');
  ui.className='vn-inspect';
  ui.innerHTML=`<button type="button" data-screen-zoom aria-label="Масштаб" aria-expanded="false" aria-controls="vnInspection"
      title="Масштаб · Alt + колесо">${icon('zoomIn')}<span>100%</span></button>
    <section id="vnInspection" role="group" aria-label="Масштаб изображения" hidden>
      <div><b>Масштаб</b><output>100%</output></div>
      <div><button type="button" title="Уменьшить" aria-label="Уменьшить">${icon('minus')}</button>
        <input type="range" min="100" max="300" step="10" aria-label="Увеличение" value="100">
        <button type="button" title="Увеличить" aria-label="Увеличить">${icon('plus')}</button></div>
      <div><small>Перетаскивай кадр или используй стрелки.</small>
        <button type="button" data-reset aria-label="Исходный масштаб" title="Исходный масштаб">${icon('rotate')}</button>
      </div>
    </section>`;
  deck.insertBefore(ui,deck.querySelector('.screen-view-controls'));
  const [open,minus,plus,initial]=ui.querySelectorAll('button');
  const menu=ui.querySelector('section'),range=ui.querySelector('input');
  const events=new AbortController(),signal=events.signal;
  function frame(){
    if(!pending)pending=requestAnimationFrame(()=>{pending=0;paint();});
  }
  function paint(){
    if(pending){cancelAnimationFrame(pending);pending=0;}
    const bounds=panLimits(focus.clientWidth,focus.clientHeight,picture.videoWidth,picture.videoHeight,slot.dataset.fit==='cover',level);
    x=clamp(x,bounds.x);y=clamp(y,bounds.y);
    focus.classList.toggle('is-zoomed',level>1);
    focus.style.setProperty('--vn-inspect-scale',String(level));
    focus.style.setProperty('--vn-pan-x',Math.round(x)+'px');
    focus.style.setProperty('--vn-pan-y',Math.round(y)+'px');
    if(previous===level)return;
    previous=level;
    const pct=Math.round(level*100);
    open.classList.toggle('is-active',level!==1);
    open.querySelector('span').textContent=menu.querySelector('output').textContent=pct+'%';
    range.value=pct;
    range.style.setProperty('--vn-fill',(pct-100)/2+'%');
    range.setAttribute('aria-valuetext',pct+'%');
    minus.disabled=initial.disabled=level<=1;plus.disabled=level>=3;
    if(level>1){
      focus.tabIndex=0;
      focus.setAttribute('aria-label','Увеличенный кадр. Стрелки для перемещения, ноль для сброса.');
    }else{
      focus.removeAttribute('tabindex');focus.removeAttribute('aria-label');
    }
  }
  function change(to,ox=0,oy=0){
    const next=Math.min(3,Math.max(1,Math.round(to*10)/10));
    if(next===level)return;
    x=ox-(ox-x)*next/level;y=oy-(oy-y)*next/level;level=next;
    paint();
  }
  function close(restore=false){
    if(menu.hidden)return;
    open.setAttribute('aria-expanded','false');
    menu.hidden=true;
    document.removeEventListener('pointerdown',away,true);
    if(restore)open.focus({preventScroll:true});
  }
  function away(e){if(!ui.contains(e.target))close();}
  function up(){
    if(drag&&focus.hasPointerCapture(drag.id))focus.releasePointerCapture(drag.id);
    if(pending)paint();
    drag=null;focus.classList.remove('is-panning');
  }
  const reset=()=>{up();close();change(1);};
  open.onclick=()=>{
    if(!menu.hidden){close();return;}
    menu.hidden=false;open.setAttribute('aria-expanded','true');
    document.addEventListener('pointerdown',away,true);
    reveal(menu,'menu','bottom');
    range.focus({preventScroll:true});
  };
  ui.onkeydown=e=>{
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close(true);}
  };
  ui.onfocusout=e=>{if(e.relatedTarget&&!ui.contains(e.relatedTarget))close();};
  minus.onclick=()=>change(level-.1);plus.onclick=()=>change(level+.1);
  range.oninput=()=>change(Number(range.value)/100);
  initial.onclick=()=>{change(1);range.focus();};
  focus.addEventListener('wheel',e=>{
    if(!e.altKey||!shown||draw||!e.deltaY)return;
    e.preventDefault();
    const r=focus.getBoundingClientRect();
    change(level-.1*Math.sign(e.deltaY),e.clientX-r.x-r.width/2,e.clientY-r.y-r.height/2);
  },{signal,passive:false});
  focus.addEventListener('keydown',e=>{
    if(draw||level<=1||e.target!==focus)return;
    const step=e.shiftKey?88:32;
    if(e.key==='ArrowRight')x-=step;
    else if(e.key==='ArrowLeft')x+=step;
    else if(e.key==='ArrowDown')y-=step;
    else if(e.key==='ArrowUp')y+=step;
    else if(e.key==='0')reset();
    else return;
    e.preventDefault();e.stopPropagation();
    paint();
  },{signal});
  focus.addEventListener('pointerdown',e=>{
    if(draw||level<=1||e.button!==0||!e.isPrimary||e.target!==picture)return;
    e.preventDefault();
    focus.setPointerCapture(e.pointerId);
    focus.focus({preventScroll:true});
    focus.classList.add('is-panning');
    drag={id:e.pointerId,x:x-e.clientX,y:y-e.clientY};
  },{signal});
  focus.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    x=e.clientX+drag.x;y=e.clientY+drag.y;frame();
  },{signal});
  for(const event of ['pointerup','pointercancel','lostpointercapture'])focus.addEventListener(event,up,{signal});
  const geometry=new ResizeObserver(()=>{if(level>1)paint();});
  geometry.observe(focus);
  function update(watching,drawing){
    const enabled=watching&&!slot.classList.contains('screen-pip');
    draw=drawing;
    shown=enabled;
    ui.hidden=!shown;
    open.disabled=draw;
    open.title=draw?'Заверши рисование или выбор области':'Масштаб · Alt + колесо';
    if(!enabled||drawing)reset();
    else if(level>1)paint();
  }
  function destroy(){reset();geometry.disconnect();events.abort();}
  return {update,destroy,reset};
}

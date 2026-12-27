// Studio Dial: educlopez/smoothui packages/smoothui/components/studio-dial (MIT).
// Independent DOM implementation. The native range is authoritative. Its fraction drives a 270° scale, 31
// ticks and an engraved pointer. Detented pointer motion is optional. A
// native linear slider remains available when space or motor precision requires it.
import {icon} from './icons.js';
import {escapeText as esc} from './controls.js';

const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
export const dialFraction=(n,min=1,max=100)=>Number.isFinite(+n)&&max>min?clamp((+n-min)/(max-min),0,1):0;
export const unwrapDelta=(now,old)=>Math.atan2(Math.sin(now-old),Math.cos(now-old));
const extent=Math.PI*1.5;
const tickMarkup=(()=>{
  let minor='',major='';
  for(let i=0;i<=30;++i){
    const a=(-135+i*9)*Math.PI/180;
    const at=r=>[60+Math.sin(a)*r,60-Math.cos(a)*r].map(v=>v.toFixed(2)).join(' ');
    const mark=`M${at(56)}L${at(i%5?52:49)}`;
    if(i%5)minor+=mark;else major+=mark;
  }
  return `<svg class="vn-scale" viewBox="0 0 120 120" fill="none">
    <path d="${minor}" stroke="currentColor" stroke-width="1.2"/>
    <path d="${major}" stroke="currentColor" stroke-width="2"/>
    <circle class="vn-scale-track" cx="60" cy="60" r="46" pathLength="100"/>
    <circle class="vn-scale-fill" cx="60" cy="60" r="46" pathLength="100"/>
  </svg>`;
})();
export function dialControl(id,title,glyph,hint=title){
  return `<label class="vn-fader vn-knob vn-range" for="${id}">
    <span class="vn-knob-title">${icon(glyph)}${esc(title)}</span>
    <span class="vn-knob-body">
      <span class="vn-scale-wrap" aria-hidden="true">${tickMarkup}
        <span class="vn-knob-edge"><span class="vn-knob-grip"></span></span>
        <span class="vn-pointer"></span>
      </span>
      <input type="range" id="${id}" aria-label="${esc(hint)} · громкость" min="1" max="100" step="1" value="100" aria-valuetext="100%" aria-description="Стрелки для изменения, двойной щелчок для сброса">
      <output for="${id}" aria-hidden="true">100%</output>
    </span>
  </label>`;
}
export function reflectDial(input){
  const fraction=dialFraction(input.valueAsNumber,+input.min,+input.max);
  const face=input.parentElement;
  const value=String(+fraction.toFixed(5));
  if(face.style.getPropertyValue('--turn')!==value)face.style.setProperty('--turn',value);
}
export function connectDials(panel){
  const section=panel.querySelector('.vn-console-levels');
  const swap=section.querySelector('[data-dial-mode]');
  const storage='veynelo-mix-linear';
  let linear=false,hold;
  try{linear=localStorage.getItem(storage)==='1';}catch{}
  function sync(){
    section.dataset.linear=String(linear);
    swap.setAttribute('aria-pressed',String(linear));
    const label=linear?'Круглые регуляторы':'Ползунки громкости';
    swap.setAttribute('aria-label','Линейные регуляторы');swap.title=label;
    for(const input of section.querySelectorAll('input[type=range]')){
      input.title=linear?'Двойной щелчок для сброса':'Потяни вверх или по кругу · Shift для точности · двойной щелчок для сброса';
    }
    swap.innerHTML=icon(linear?'orbit':'sliders');
  }
  sync();
  swap.onclick=()=>{
    if(hold)return;
    linear=!linear;
    try{localStorage.setItem(storage,linear?'1':'0');}catch{}
    sync();
  };
  function emit(input,position) {
    const n=Math.round(+input.min+clamp(position,0,1)*(+input.max-input.min));
    if(n===input.valueAsNumber||!Number.isFinite(n))return;
    input.value=String(n);reflectDial(input);
    input.dispatchEvent(new Event('input',{bubbles:true}));
  }
  for(const input of section.querySelectorAll('input[type=range]')){
    reflectDial(input);
    input.addEventListener('input',()=>reflectDial(input));
    const angle=e=>Math.atan2(e.clientX-hold.cx,hold.cy-e.clientY);
    input.addEventListener('pointerdown',event=>{
      if(!event.isPrimary||event.button!==0||input.disabled||hold||linear||!input.parentElement.querySelector('.vn-scale-wrap').getClientRects().length)return;
      event.preventDefault();
      const {x,y,width,height}=input.getBoundingClientRect();
      if(!width||!height)return;
      const cx=x+width/2,cy=y+height/2;
      hold={input,pointer:event.pointerId,cx,cy,x:event.clientX,y:event.clientY,
        position:dialFraction(input.valueAsNumber,+input.min,+input.max),
        circular:Math.hypot(event.clientX-cx,event.clientY-cy)>width*.285};
      input.focus({preventScroll:true});
      input.setPointerCapture(hold.pointer);
      input.parentElement.classList.add('vn-gripped');
      hold.angle=angle(event);
      if(event.shiftKey)hold.circular=false;
      if(hold.circular&&Math.abs(hold.angle)<=extent/2){
        hold.position=hold.angle/extent+.5;
        emit(input,hold.position);
      }
    });
    input.addEventListener('pointermove',event=>{
      if(hold?.input!==input||hold.pointer!==event.pointerId)return;
      if(hold.circular){
        if(Math.hypot(event.clientX-hold.cx,event.clientY-hold.cy)<10)return;
        const next=angle(event);
        hold.position=clamp(hold.position+unwrapDelta(next,hold.angle)/extent,0,1);hold.angle=next;
      }else{
        const scale=event.shiftKey?460:140;
        hold.position=clamp(hold.position+(event.clientX-hold.x+hold.y-event.clientY)/scale,0,1);
      }
      hold.x=event.clientX;hold.y=event.clientY;
      emit(input,hold.position);
    });
    function finish(event){
      if(hold?.input!==input||hold.pointer!==event.pointerId)return;
      if(input.hasPointerCapture(hold.pointer))input.releasePointerCapture(hold.pointer);
      hold=null;
      input.parentElement.classList.remove('vn-gripped');
      input.dispatchEvent(new Event('change',{bubbles:true}));
    }
    for(const name of ['pointerup','pointercancel','lostpointercapture'])input.addEventListener(name,finish);
    input.addEventListener('dblclick',e=>{
      if(input.disabled)return;
      e.preventDefault();
      emit(input,1);
      input.dispatchEvent(new Event('change',{bubbles:true}));
    });
  }
}

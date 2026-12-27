// AffectUI, segmented-control-clean.tsx · radiogroup, roving focus and
// pointer scrubbing, adapted to the host DOM. Expensive switches are committed
// only on pointer-up, so dragging a selector never restarts a live audio field.
import {icon} from './icons.js';
import {escapeText as esc} from './controls.js';
import {moveSelection} from './interactions.js';

export function segments(id,title,choices,value) {
  const buttons=choices.map(([key,text,glyph,tip])=>{
    const active=value===key;
    return `<button role="radio" type="button" data-option="${esc(key)}" aria-checked="${active}" tabindex="${active?0:-1}"
      title="${esc(tip||text)}" aria-label="${esc(text)}">${glyph?icon(glyph):''}<span>${esc(text)}</span></button>`;
  });
  return `<div id="${esc(id)}" class="vn-segments" role="radiogroup" aria-label="${esc(title)}">${buttons.join('')}</div>`;
}
export function selectSegment(root,value,animate=true) {
  if(!root||root.querySelector('[aria-checked=true]')?.dataset.option===value)return;
  const apply=()=>root.querySelectorAll('[data-option]').forEach(item=>{
    const on=item.dataset.option===value;
    item.setAttribute('aria-checked',String(on));item.tabIndex=on?0:-1;
  });
  if(animate)moveSelection(root,apply,'[aria-checked=true]');
  else apply();
}
export function bindSegments(root,onChange) {
  if(!root)return;
  let drag=null;
  function confirm(option,focus=false) {
    if(!option||option.disabled)return;
    if(focus)option.focus({preventScroll:true});
    if(option.getAttribute('aria-checked')==='true')return;
    selectSegment(root,option.dataset.option);
    onChange(option.dataset.option);
  }
  root.addEventListener('keydown',event=>{
    const {key}=event;
    if(!['ArrowLeft','ArrowRight','Home','End','ArrowUp','ArrowDown'].includes(key))return;
    const items=[...root.querySelectorAll('[data-option]:enabled')];
    if(!items.length)return;
    event.stopPropagation();event.preventDefault();
    const at=items.indexOf(event.target);
    const delta=key==='ArrowLeft'||key==='ArrowUp'?-1:1;
    const next=key==='Home'?0:key==='End'?items.length-1:(at+delta+items.length)%items.length;
    confirm(items[next],true);
  });
  root.addEventListener('click',e=>confirm(e.target.closest('[data-option]')));
  root.addEventListener('pointerdown',e=>{
    const first=e.target.closest('[data-option]');
    if(!first||e.button||!e.isPrimary)return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,first};
  });
  root.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    if(!drag.moved&&Math.max(Math.abs(e.clientX-drag.x),e.pointerType==='touch'?0:Math.abs(e.clientY-drag.y))<6)return;
    if(!drag.moved){drag.moved=true;try{root.setPointerCapture(e.pointerId);}catch{return cancel();}}
    e.preventDefault();
    const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-option]');
    const over=hit&&root.contains(hit)&&!hit.disabled?hit:null;
    if(over!==drag.item){
      drag.item?.removeAttribute('data-over');drag.item=over;over?.setAttribute('data-over','');
    }
  });
  function cancel(){
    drag?.item?.removeAttribute('data-over');drag=null;
  }
  root.addEventListener('pointerup',e=>{
    if(!drag||e.pointerId!==drag.id)return;
    const item=drag.item;cancel();
    if(item)confirm(item,true);
  });
  for(const type of ['lostpointercapture','pointercancel'])root.addEventListener(type,cancel);
  root.addEventListener('pointerleave',()=>{if(!drag?.moved)cancel();});
}

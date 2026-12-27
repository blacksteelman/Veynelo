import {icon} from './icons.js';

export function escapeText(s) {
  return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
export function action(id,label,glyph,{compact=false,tone='quiet',hint='',disabled=false}={}) {
  return `<button type="button" id="${escapeText(id)}" class="vn-button${compact?' vn-icon':''}" data-tone="${tone}"${disabled?' disabled':''} aria-label="${escapeText(label)}"${hint||compact?' data-vn-hint="'+escapeText(hint||label)+'"':''}>${glyph?icon(glyph):''}${compact?'':'<span>'+escapeText(label)+'</span>'}</button>`;
}
export function status(text,tone='idle') {
  return `<span class="vn-status" data-tone="${tone}"><i aria-hidden="true"></i>${escapeText(text)}</span>`;
}
export function meter(label,id) {
  return `<span class="vn-meter" role="meter" aria-label="${escapeText(label)}" id="${escapeText(id)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></span>`;
}
export function setMeter(el,fraction) {
  if (!el) return;
  const value=Math.max(0,Math.min(100,Math.round((Number(fraction)||0)*100)));
  if (el.getAttribute('aria-valuenow')===String(value)) return;
  el.setAttribute('aria-valuenow',value);
  el.firstElementChild.style.transform='scaleX('+(value/100)+')';
}
export function paintSlider(input) {
  if(input?.type!=='range')return;
  const min=Number(input.min||0),max=Number(input.max||100);
  const pos=max>min?(Number(input.value)-min)*100/(max-min):0;
  input.style.setProperty('--vn-fill',Math.max(0,Math.min(100,pos)).toFixed(1)+'%');
}
export function attachSliders(scope) {
  scope.querySelectorAll('input[type=range]').forEach(paintSlider);
}
export function menuKeys(event,scope,query='button:not(:disabled)') {
  const {key}=event;
  if(!['Home','End','ArrowUp','ArrowDown'].includes(key)||event.target.closest('input,select,textarea'))return;
  const items=[...scope.querySelectorAll(query)].filter(el=>el.getClientRects().length);
  if(!items.length)return;
  let index=items.indexOf(scope.ownerDocument.activeElement);
  if(key==='Home')index=0;
  else if(key==='End')index=items.length-1;
  else if(key==='ArrowUp')index=index<=0?items.length-1:index-1;
  else index=(index+1)%items.length;
  event.preventDefault();
  event.stopPropagation();
  items[index].focus();
}
// The owner is a stable ancestor. Child updates (unread, presence) never
// replace the disclosure or steal its focus.
export function disclosure(key,title,open=true) {
  const expanded=isExpanded(key,open);
  return `<button type="button" class="vn-disclosure" data-vn-fold="${key}" aria-expanded="${expanded}" aria-controls="vn-block-${key}">${icon('chevron')}<span>${escapeText(title)}</span></button>`;
}
export function isExpanded(key,fallback=true) {
  try {
    const value=localStorage.getItem('veynelo-fold-'+key);
    return value===null?fallback:value!=='closed';
  } catch {return fallback;}
}
export function installControls(doc=document) {
  doc.addEventListener('input',e=>paintSlider(e.target),true);
  doc.addEventListener('keydown',event=>{
    const menu=event.target.closest?.('[role="menu"],.field-pop,.vn-popover');
    if (menu&&!event.defaultPrevented)menuKeys(event,menu);
  });
  doc.addEventListener('click',e=>{
    const button=e.target.closest?.('[data-vn-fold]');
    if(!button)return;
    const section=doc.getElementById(button.getAttribute('aria-controls'));
    if (!section)return;
    const open=button.getAttribute('aria-expanded')!=='true';
    button.setAttribute('aria-expanded',String(open));
    try{localStorage.setItem('veynelo-fold-'+button.dataset.vnFold,open?'open':'closed');}catch{}
    section.inert=!open;
    section.classList.toggle('is-folded',!open);
  });
}

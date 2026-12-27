import {bindSegments,segments} from './segments.js';
import {anchorSurface} from './anchor.js';
import {beforeMove,afterMove,reveal} from './move.js';
import {escapeText as esc} from './controls.js';
import {icon} from './icons.js';

const kinds=new Map([
  ['dm',['chat','Личное сообщение']],['message',['hash','Сообщение в канале']],
  ['mention',['at','Упоминание']],['room',['chat','Сообщение в комнате']],
  ['friend',['users','Друзья']],['event',['calendar','Встреча']],['join',['login','Вход в комнату']]
]);
const kindFor=value=>kinds.get(value)||['bell','Уведомление'];
const localTime=new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit'});

export function maskedWhile(policy,sending) {
  return policy==='always'||(policy!=='never'&&sending);
}
export function safeNotice(payload,masked) {
  if(!masked||!payload||payload.test)return payload;
  return {...payload,title:'VEYNELO',body:kindFor(payload.kind)[1]};
}
export function filterNotices(items,filter) {
  if(filter==='new')return items.filter(x=>!x.read);
  if(filter==='dm')return items.filter(x=>x.kind==='dm');
  return items;
}
function item(x,mask) {
  const [symbol,kind]=kindFor(x.kind);
  const action=x.read?'Отметить новым':'Прочитано';
  const time=localTime.format(new Date(x.at));
  return `<div class="vn-note-row" data-notice="${esc(x.id)}" data-read="${Boolean(x.read)}">
    <button type="button" class="notify-center-item${x.read?'':' is-unread'}" data-nc-item="${esc(x.id)}">
      <span class="notify-center-icon">${icon(symbol)}</span>
      <span class="notify-center-text"><b dir="auto">${esc(mask?kind:x.title)}</b>
        ${!mask&&x.body?`<small dir="auto">${esc(x.body)}</small>`:''}
      </span>
      <time>${time}</time>
    </button>
    <button type="button" data-nc-read="${esc(x.id)}" title="${action}" aria-label="${action} · ${esc(mask?kind:x.title)}">
      ${x.read?icon('undoArrow'):icon('check')}
    </button>
  </div>`;
}

export function noticesPanel({anchor,entries,group,masked,close,mark,markAll,clear,open}) {
  let mode='all',detach=null,closed=false;
  const el=document.createElement('section');
  el.id='vnNotices';el.className='notify-center';
  el.setAttribute('role','dialog');
  el.setAttribute('aria-label','Центр уведомлений');el.tabIndex=-1;
  const previous=anchor||document.activeElement;
  const tabs=[['all','Все'],['new','Новые'],['dm','Личные']];
  el.innerHTML=`<header><h3>Уведомления</h3>
    <span role="status" data-nc-count></span>
    <button type="button" data-nc-close aria-label="Закрыть">${icon('close')}</button></header>
    ${segments('vnNoticeFilter','Показывать уведомления',tabs,mode)}
    <p data-nc-private hidden>${icon('eyeOff')} Имена и тексты скрыты</p>
    <div class="notify-center-list" tabindex="-1"></div>
    <footer>
      <button type="button" data-nc-all>${icon('check')} Прочитать все</button>
      <button type="button" data-nc-clear>${icon('trash')} Очистить</button>
    </footer>
    <div data-nc-confirm hidden>
      <span>Убрать историю за 48 часов?</span>
      <div><button type="button" data-nc-cancel>Отмена</button><button type="button" data-nc-remove>Очистить</button></div>
    </div>`;
  const $=sel=>el.querySelector(sel);
  const body=$('.notify-center-list'),filter=$('#vnNoticeFilter');
  const prompt=$('[data-nc-confirm]');
  const rows=()=>Array.from(body.querySelectorAll('[data-nc-item]'));
  const key=row=>row.dataset.ncItem;
  function confirmDelete(on,focus=true) {
    prompt.hidden=!on;
    $('footer').hidden=on;
    if(focus)(on?$('[data-nc-cancel]'):$('[data-nc-clear]')).focus();
  }
  function update({reset=false}={}) {
    if(closed)return;
    const list=entries(),values=filterNotices(list,mode);
    const count=list.reduce((n,x)=>n+Number(!x.read),0),mask=masked();
    const active=document.activeElement,prior=rows(),before=reset?null:beforeMove(prior,key);
    const old=active?.closest('[data-notice]'),at=prior.findIndex(btn=>btn.parentElement===old);
    const first=body.scrollTop;
    $('[data-nc-private]').hidden=!mask;
    $('[data-nc-count]').textContent=count?String(count):'';
    $('[data-nc-all]').disabled=!count;
    $('[data-nc-clear]').disabled=!list.length;
    if(!list.length)confirmDelete(false,false);
    const empty=mode==='new'?'Все уведомления прочитаны':mode==='dm'?'Личных уведомлений за два дня нет':'За два дня уведомлений нет';
    body.innerHTML=values.length?group(values).map(g=>`<h4>${esc(g.label)}</h4>${g.items.map(x=>item(x,mask)).join('')}`).join(''):
      `<div class="vn-notice-quiet">${icon(mode==='new'?'checkCircle':'bell')}<p>${empty}</p></div>`;
    const next=rows();
    body.scrollTop=reset?0:first;
    if(old){
      const to=next.find(btn=>key(btn)===old.dataset.notice)||next[Math.min(at,next.length-1)];
      const button=active.hasAttribute('data-nc-read')?to?.nextElementSibling:to;
      (button||filter.querySelector('[aria-checked=true]')).focus({preventScroll:true});
    }else if(el.contains(active)&&(active.disabled||active.closest('[hidden]')))filter.querySelector('[aria-checked=true]').focus();
    if(reset)reveal(body,'menu');else afterMove(before,next,key);
  }
  bindSegments(filter,value=>{mode=value;confirmDelete(false,false);update({reset:true});});
  function hide(restore=true){
    if(closed)return;
    closed=true;
    detach?.();
    el.remove();
    document.removeEventListener('pointerdown',away,true);
    document.removeEventListener('focusin',focusAway,true);
    document.removeEventListener('keydown',keyDown,true);
    anchor?.setAttribute('aria-expanded','false');
    close();
    if(restore&&previous?.isConnected)previous.focus({preventScroll:true});
  }
  const away=e=>{
    if(!e.composedPath().includes(el)&&!e.target.closest?.('[data-notify-center]'))hide(false);
  };
  const focusAway=e=>{
    if(!el.contains(e.target)&&e.target!==anchor&&e.target!==document.body)hide(false);
  };
  function keyDown(e) {
    if(e.key==='Escape'){
      e.preventDefault();e.stopImmediatePropagation();
      if(!prompt.hidden)confirmDelete(false);else hide();
      return;
    }
    if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key)||filter.contains(e.target)&&e.key!=='ArrowDown')return;
    if(!el.contains(e.target))return;
    const items=rows();if(!items.length)return;
    const current=items.indexOf(e.target.closest('[data-notice]')?.firstElementChild);
    const idx={ArrowDown:Math.min(items.length-1,current+1),ArrowUp:current<0?items.length-1:current-1,Home:0,End:items.length-1}[e.key];
    e.preventDefault();e.stopImmediatePropagation();
    (items[idx]||filter.querySelector('[aria-checked=true]')).focus();
  }
  el.onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    const d=b.dataset;
    if('ncClose'in d)hide();
    else if('ncAll'in d)markAll();
    else if('ncClear'in d)confirmDelete(true);
    else if('ncCancel'in d)confirmDelete(false);
    else if('ncRemove'in d){confirmDelete(false,false);clear();}
    else if(d.ncRead)mark(d.ncRead);
    else if(d.ncItem){hide();open(d.ncItem);}
  };
  document.body.append(el);
  update();
  document.addEventListener('pointerdown',away,true);
  document.addEventListener('focusin',focusAway,true);
  document.addEventListener('keydown',keyDown,true);
  const focus=()=>filter.querySelector('[aria-checked=true]').focus({preventScroll:true});
  if(anchor?.isConnected&&anchor.getClientRects().length) {
    anchor.setAttribute('aria-expanded','true');
    detach=anchorSurface(el,anchor,{placement:'bottom-end',gap:9,
      detached:()=>hide(false),ready:focus});
  }else{
    el.classList.add('vn-notices-fixed');
    reveal(el,'menu');focus();
  }
  return {hide,update};
}

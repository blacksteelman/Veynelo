import {icon} from './icons.js';
import {portrait} from './portrait.js';
import {escapeText as esc} from './controls.js';
import {moveSelection} from './interactions.js';
import {filters,indexCommands,quickQuery,rowWindow} from './quick-index.js';

const jumpTitle={room:'Комната',chats:'Чат',action:'Действие',option:'Настройки',people:'Человек'};
const signs={all:'list',room:'headphones',chats:'replies',people:'users',action:'wave',option:'settings'};
const tabs=filters.map(([key,name])=>`<button type="button" data-quick-group="${key}"
    aria-pressed="${key==='all'}" tabindex="${key==='all'?0:-1}" title="${name}" aria-label="${name}">${icon(signs[key])}<span>${name}</span></button>`).join('');
const keyHint=key=>`<kbd>${esc(key)}</kbd>`;
const skeleton=()=>`<section class="modal vn-switcher" role="dialog" aria-modal="true" aria-label="Быстрый переход">
    <div class="vn-query">
      ${icon('search')}
      <input id="commandSearch" type="text" maxlength="144" role="combobox" aria-controls="commandList"
        aria-expanded="true" aria-autocomplete="list" aria-label="Быстрый переход" autocomplete="off"
        autocapitalize="off" spellcheck="false" enterkeyhint="go" placeholder="Куда перейти?">
      <button type="button" data-quick-clear hidden aria-label="Очистить поиск">${icon('xCircle')}</button>
      <button type="button" class="vn-query-esc" aria-label="Закрыть" data-close>${keyHint('Esc')}${icon('close')}</button>
    </div>
    <div class="vn-query-scope" role="toolbar" aria-label="Искать в разделе">${tabs}</div>
    <div class="vn-query-meta"><span role="status" aria-live="polite"></span><span data-query-help></span></div>
    <div class="vn-query-hits" id="commandList" role="listbox" aria-label="Результаты" tabindex="-1"></div>
    <div class="vn-query-empty" hidden>
      ${icon('search')}<strong>Здесь совпадений нет</strong><span></span>
      <button type="button" data-query-other>Искать везде</button>
    </div>
    <footer class="vn-query-actions">
      <span class="vn-query-hint">${keyHint('↑')}${keyHint('↓')}<span>Выбрать</span></span>
      <button type="button" data-query-history>${icon('replies')}<span>Найти в сообщениях</span></button>
      <button type="button" data-query-go><span></span>${icon('enterKey')}</button>
    </footer>
  </section>`;

function mark(text,term){
  const raw=String(text??'');
  if(!term||term.length>raw.length)return esc(raw);
  const pos=raw.toLocaleLowerCase('ru').replaceAll('ё','е').indexOf(term);
  if(pos<0)return esc(raw);
  const end=pos+term.length;
  return esc(raw.slice(0,pos))+'<mark>'+esc(raw.slice(pos,end))+'</mark>'+esc(raw.slice(end));
}
function option(item,i,count,active,term){
  const title=mark(item.title,term);
  const logo=item.face?portrait(item.title,item.face.src,item.face.status):icon(item.iconName);
  return `<button class="command-item vn-jump${active?' selected':''}" type="button" data-command-index="${i}"
    id="vnJump${i}" role="option" aria-selected="${active}" tabindex="-1" aria-posinset="${i+1}" aria-setsize="${count}">
    <span class="vn-jump-sign" data-kind="${item.group}">${logo}</span>
    <span class="vn-jump-label"><b dir="auto">${title}</b><small dir="auto">${mark(item.hint,term)}</small></span>
    <span class="vn-jump-role">${item.keys?keyHint(item.keys):esc(item.role||jumpTitle[item.group])}</span>
    <span class="vn-jump-next">${icon(item.current?'check':'arrow')}</span>
  </button>`;
}

// One listbox and one input, with a small sliding window of live option
// elements. Active descendant changes do not repaint the entire directory.
export function showQuick({commands,mailbox,findMessages,valid,failed}){
  const present=document.querySelector('.command-palette-bg');
  if(present){present.querySelector('#commandSearch')?.focus();return;}
  const before=document.activeElement,wrap=document.createElement('div');
  wrap.className='modal-bg command-palette-bg vn-quick';
  wrap.innerHTML=skeleton();
  const q=s=>wrap.querySelector(s),scope=q('.vn-query-scope');
  const input=q('#commandSearch'),list=q('#commandList'),info=q('[role=status]');
  const buttons=Array.from(scope.children);
  const empty=q('.vn-query-empty'),other=q('[data-query-other]'),go=q('[data-query-go]');
  const history=q('[data-query-history]'),clear=q('[data-quick-clear]');
  const query=indexCommands(commands);
  let match,group='all',selected=0,first=-1,last=-1,nextFrame=0,closed=false;
  let step=56,height=320;
  const rows=new Map();
  const observer=new ResizeObserver(()=>{
    if(!wrap.isConnected){observer.disconnect();return;}
    keepScopeVisible();measure();
  });
  const unsubscribe=mailbox.subscribe(()=>close(false));
  // Room navigation also tears down modals from outside. Release the
  // temporary directory and do not steal focus from the new page.
  const life=new MutationObserver(()=>{if(!wrap.isConnected)close(false);});
  function close(restore=true){
    if(closed)return;
    closed=true;
    cancelAnimationFrame(nextFrame);
    observer.disconnect();life.disconnect();unsubscribe();rows.clear();
    wrap.remove();
    if(restore&&before?.isConnected&&!before.closest?.('[inert],[hidden]'))before.focus?.({preventScroll:true});
  }
  function execute(index=selected){
    const choice=match.items[index];
    if(!choice||closed)return;
    close();
    if(!valid())return failed();
    // Run inside the trusted key/pointer event (media and clipboard need it).
    try{Promise.resolve(choice.run()).catch(failed);}catch{failed();}
  }
  function searchMessages(){
    if(closed)return;
    close();
    if(valid())Promise.resolve(findMessages(match.text)).catch(failed);
    else failed();
  }
  function active(){
    const item=match.items[selected];
    if(item){
      input.setAttribute('aria-activedescendant','vnJump'+selected);
      go.firstElementChild.textContent=item.verb||'Открыть';
    }else input.removeAttribute('aria-activedescendant');
    go.hidden=!item;
  }
  function paint(force=false){
    if(closed||list.hidden)return;
    const items=match.items;
    const [start,end]=rowWindow(items.length,list.scrollTop,height,step);
    if(!force&&start===first&&end===last)return;
    first=start;last=end;
    const fragment=document.createDocumentFragment();
    // Reuse the nodes shared by two adjacent windows, including decoded faces.
    const spacer=document.createElement('div');
    spacer.setAttribute('role','presentation');
    spacer.style.height=start*step+'px';fragment.append(spacer);
    for(const i of rows.keys())if(i<start||i>=end)rows.delete(i);
    const template=document.createElement('template');
    for(let i=start;i<end;i++){
      let row=rows.get(i);
      if(!row){
        template.innerHTML=option(items[i],i,items.length,i===selected,match.matched);
        row=template.content.firstElementChild;
        rows.set(i,row);
      }
      fragment.append(row);
    }
    const tail=spacer.cloneNode();tail.style.height=(items.length-end)*step+'px';fragment.append(tail);
    list.replaceChildren(fragment);
    if(rows.has(selected))input.setAttribute('aria-activedescendant','vnJump'+selected);
    else input.removeAttribute('aria-activedescendant');
  }
  function showSelection(){
    const top=selected*step,bottom=top+step;
    if(top<list.scrollTop)list.scrollTop=Math.floor(top);
    else if(bottom>list.scrollTop+height)list.scrollTop=Math.ceil(bottom-height);
    paint();
  }
  function measure(){
    if(!wrap.isConnected||list.hidden)return;
    const item=rows.values().next().value;
    const h=item?parseFloat(getComputedStyle(item).height)||step:step;
    const changed=step!==h||height!==list.clientHeight;
    if(!changed)return;
    step=h;height=list.clientHeight;
    paint(true);showSelection();
  }
  function markSelected(index,on){
    const row=rows.get(index);
    row?.classList.toggle('selected',on);
    row?.setAttribute('aria-selected',String(on));
  }
  function select(index,keyboard){
    if(!match.items[index])return;
    markSelected(selected,false);
    selected=index;markSelected(index,true);
    if(keyboard)showSelection();
    active();
  }
  function keepScopeVisible(){
    if(scope.scrollWidth<=scope.clientWidth)return;
    const tab=buttons.find(b=>b.tabIndex===0);
    tab?.scrollIntoView({behavior:'instant',block:'nearest',inline:'nearest'});
  }
  function draw(){
    match=query(input.value,group);
    const total=match.items.length;
    moveSelection(scope,()=>{
      for(const tab of buttons){
        const chosen=tab.dataset.quickGroup===match.group;
        tab.setAttribute('aria-pressed',String(chosen));tab.tabIndex=chosen?0:-1;
      }
    });
    keepScopeVisible();
    info.textContent=match.correction?`Другая раскладка · ${match.correction}`:
      match.group!=='all'?`${filters.find(x=>x[0]===match.group)?.[1]} · ${total}`:
      match.text?`Совпадений · ${total}`:'Быстрый переход';
    q('[data-query-help]').textContent=match.text?'':
      ({all:'# канал   @ люди   / настройки',action:'> действия',option:'/ настройки',people:'@ люди',chats:'# канал'})[match.group]||'';
    selected=0;rows.clear();first=last=-1;
    list.hidden=!total;empty.hidden=!!total;
    list.scrollTop=0;
    clear.hidden=!input.value;
    if(!total){
      list.replaceChildren();
      empty.querySelector('span').textContent=match.group==='all'?'Можно поискать по переписке или сократить запрос.':'Сбрось фильтр или измени запрос.';
      other.hidden=match.group==='all';
    }else{paint(true);measure();}
    active();
  }
  function changeScope(key){
    const parts=quickQuery(input.value);
    if(parts.prefix)input.value=parts.text;
    group=key;draw();
    input.focus({preventScroll:true});
  }
  function reset(){
    input.value='';draw();input.focus({preventScroll:true});
  }
  wrap.addEventListener('keydown',event=>{
    if(event.isComposing||event.defaultPrevented)return;
    const key=event.key;
    if((event.ctrlKey||event.metaKey)&&event.code==='KeyK'||key==='Escape'){
      event.preventDefault();event.stopPropagation();close();return;
    }
    if(scope.contains(event.target)){
      if(!['ArrowLeft','ArrowRight','Home','End','ArrowDown'].includes(key))return;
      event.preventDefault();event.stopPropagation();
      if(key==='ArrowDown'){input.focus();return;}
      const from=buttons.indexOf(event.target);
      const at=key==='Home'?0:key==='End'?buttons.length-1:
        (from+(key==='ArrowRight'?1:-1)+buttons.length)%buttons.length;
      changeScope(buttons[at].dataset.quickGroup);buttons[at].focus();
      return;
    }
    if(event.target!==input&&!list.contains(event.target))return;
    const n=match.items.length;
    let to=selected;
    if(key==='Enter'){
      event.preventDefault();event.stopPropagation();
      if(!event.repeat){
        if(event.ctrlKey||event.metaKey)searchMessages();
        else if(n)execute();
      }
      return;
    }
    if(!n)return;
    if(key==='ArrowDown')to=(selected+1)%n;
    else if(key==='ArrowUp')to=(selected+n-1)%n;
    else if(key==='PageDown'||key==='PageUp')to=Math.min(n-1,Math.max(0,selected+(key==='PageUp'?-1:1)*Math.max(1,Math.floor(height/step))));
    else if(key==='Home'&&(!input.value||event.ctrlKey))to=0;
    else if(key==='End'&&(!input.value||event.ctrlKey))to=n-1;
    else return;
    event.preventDefault();event.stopPropagation();select(to,true);
  });
  list.addEventListener('scroll',()=>{
    if(!nextFrame)nextFrame=requestAnimationFrame(()=>{nextFrame=0;paint();});
  },{passive:true});
  const rowFor=e=>e.target.closest?.('[data-command-index]');
  list.addEventListener('pointermove',e=>{
    if(e.pointerType!=='mouse'||e.buttons||(!e.movementX&&!e.movementY))return;
    const row=rowFor(e),to=Number(row?.dataset.commandIndex);
    if(row&&to!==selected)select(to,false);
  });
  list.addEventListener('mousedown',e=>{if(rowFor(e))e.preventDefault();});
  list.addEventListener('click',e=>{const row=rowFor(e);if(row)execute(Number(row.dataset.commandIndex));});
  scope.addEventListener('click',e=>{
    const tab=e.target.closest('button');if(tab)changeScope(tab.dataset.quickGroup);
  });
  input.addEventListener('input',e=>{if(!e.isComposing)draw();});
  input.addEventListener('compositionend',draw);
  clear.onclick=reset;
  other.onclick=()=>changeScope('all');
  history.onclick=searchMessages;
  go.onclick=()=>execute();
  q('[data-close]').onclick=close;
  wrap.addEventListener('veynelo-dismiss',e=>{e.preventDefault();close();});
  wrap.addEventListener('mousedown',e=>{if(e.target===wrap)close();});
  document.body.append(wrap);draw();observer.observe(list);observer.observe(scope);life.observe(document.body,{childList:true});
  input.focus({preventScroll:true});
}

// emojibase-data in Russian, loaded from the installed bundle only on demand.
import {anchorSurface} from './next/anchor.js';
import {escapeText as esc} from './next/controls.js';
import {emojiArt} from './next/emoji.js';
import {icon} from './next/icons.js';
import {move} from './next/move.js';

const GROUPS=[['recent','clock','Недавние'],[0,'smile','Смайлы'],[1,'hand','Люди'],
 [3,'cat','Животные и природа'],[4,'apple','Еда'],[5,'plane','Путешествия'],[6,'ball','Занятия'],
 [7,'light','Предметы'],[8,'shapes','Символы'],[9,'flag','Флаги']];
const key='voxora-emoji-recent';
let segmenter;
export function isEmoji(value) {
  const v=String(value||'');
  if(!v||v.length>16)return false;
  if(!/^[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}‍️⃣#*0-9\u{E0020}-\u{E007F}]+$/u.test(v))return false;
  if(!/[\p{Extended_Pictographic}\p{Regional_Indicator}\u20e3]/u.test(v))return false;
  const iter=(segmenter ||= new Intl.Segmenter(undefined,{granularity:'grapheme'})).segment(v)[Symbol.iterator]();
  return iter.next().value?.segment===v;
}
export function recentEntries(saved) {
  if(!Array.isArray(saved))return [];
  return [...new Set(saved.slice(0,64).filter(x=>typeof x==='string'&&isEmoji(x)))].slice(0,32);
}
function recents(){
  try{return recentEntries(JSON.parse(localStorage.getItem(key)||'[]'));}catch{return [];}
}
function remember(em){
  try{localStorage.setItem(key,JSON.stringify([em,...recents().filter(x=>x!==em)].slice(0,32)));}catch{}
}
let dictionary;
const lower=s=>String(s||'').toLocaleLowerCase('ru').replaceAll('ё','е');
function load(){
  return dictionary ||= fetch('/vendor/emoji/ru.json',{signal:AbortSignal.timeout(10000)})
    .then(r=>{if(!r.ok)throw Error('Emoji data unavailable');return r.json();})
    .then(raw=>{
      const rows=[],byEmoji=new Map(),groups=new Map();
      for(const [em,label,hint,group] of raw){
        if(!isEmoji(em)||typeof label!=='string'||byEmoji.has(em))continue;
        const item={em,label,words:lower([em,label,hint].join(' '))};
        rows.push(item);
        byEmoji.set(em,item);
        if(!groups.has(group))groups.set(group,[]);
        groups.get(group).push(item);
      }
      return {rows,byEmoji,groups};
    }).catch(error=>{dictionary=null;throw error;});
}

// Native selection indices use UTF-16. Never truncate an existing draft or
// split a surrogate pair when inserting near the 1000-unit message limit.
export function insertEmoji(input,emoji) {
  if(!input?.isConnected||input.disabled||input.readOnly||!isEmoji(emoji))return false;
  const start=input.selectionStart??input.value.length,end=input.selectionEnd??start;
  if(input.maxLength>0&&input.value.length-(end-start)+emoji.length>input.maxLength)return false;
  input.setRangeText(emoji,start,end,'end');
  input.dispatchEvent(new Event('input',{bubbles:true}));
  return true;
}
let opened=null;
const pageSize=88;
export function openEmojiPicker(anchor,{onPick,title='Эмодзи',keepOpen=false,avoid=null}={}) {
  if(opened){
    const same=opened.anchor===anchor;
    opened.close();
    if(same)return;
  }
  if(!anchor?.isConnected)return;
  const doc=anchor.ownerDocument;
  const root=doc.createElement('div');
  root.className='emoji-picker';
  root.setAttribute('role','dialog');
  root.setAttribute('aria-label',title);
  root.innerHTML=`<div class="emoji-picker-top">${icon('search')}
     <input type="search" placeholder="Найти эмодзи" aria-label="Поиск эмодзи" maxlength="72" autocomplete="off">
     <button type="button" aria-label="Закрыть" data-close>${icon('close')}</button></div>
   <nav class="emoji-picker-tabs" role="tablist" aria-label="Категории">${GROUPS.map(([value,glyph,label])=>
     `<button type="button" role="tab" data-group="${value}" aria-label="${label}" title="${label}">${icon(glyph)}</button>`).join('')}</nav>
   <div class="vn-emoji-count"><b></b><span></span></div>
   <div class="emoji-picker-grid" role="listbox" aria-label="Эмодзи" aria-busy="true">
     <p class="emoji-picker-empty">Загружаем эмодзи…</p></div>
   <div class="emoji-picker-foot" role="status"></div>`;
  doc.body.append(root);
  const input=root.querySelector('input'),grid=root.querySelector('.emoji-picker-grid');
  const tabs=[...root.querySelectorAll('[data-group]')];
  const foot=root.querySelector('.emoji-picker-foot');
  const heading=root.querySelector('.vn-emoji-count');
  const scope=new AbortController();
  const signal=scope.signal;
  let data,items=[],mounted=0,focused=0,unpin;
  let tab=recents().length?0:1;
  anchor.setAttribute('aria-expanded','true');
  function close(restore=false){
    if(signal.aborted)return;
    scope.abort();
    unpin?.();
    root.remove();
    anchor.setAttribute('aria-expanded','false');
    if(opened?.root===root)opened=null;
    if(restore&&anchor.isConnected)anchor.focus({preventScroll:true});
  }
  function append(){
    if(items.length<=mounted)return;
    const slice=items.slice(mounted,mounted+pageSize);
    grid.insertAdjacentHTML('beforeend',slice.map(({em,label},n)=>{
      const index=n+mounted;
      return `<button type="button" role="option" aria-label="${esc(label)}" aria-setsize="${items.length}"
        aria-posinset="${index+1}" tabindex="${index===focused?0:-1}" data-index="${index}" data-emoji="${esc(em)}"
        title="${esc(label)}">${emojiArt(em,esc)}</button>`;
    }).join(''));
    mounted+=slice.length;
  }
  function paint(){
    const query=lower(input.value.trim());
    tabs.forEach((el,i)=>{
      el.setAttribute('aria-selected',String(!query&&tab===i));el.tabIndex=tab===i?0:-1;
    });
    if(!data)return;
    const [id,,name]=GROUPS[tab];
    const tokens=query.split(/\s+/);
    if(query)items=data.rows.filter(item=>tokens.every(token=>item.words.includes(token)));
    else if(id==='recent')items=recents().map(em=>data.byEmoji.get(em)||{em,label:em});
    else items=data.groups.get(id)||[];
    focused=mounted=0;
    heading.firstElementChild.textContent=query?'Результаты поиска':name;
    heading.lastElementChild.textContent=String(items.length);
    foot.textContent=keepOpen?'Выбирай несколько · Esc закрывает панель':'Стрелки для выбора · Enter для отправки';
    grid.replaceChildren();
    if(!items.length)grid.innerHTML=`<p class="emoji-picker-empty">${query?'Попробуй другое слово':'Здесь появятся недавние эмодзи'}</p>`;
    else append();
    grid.scrollTop=0;
    grid.setAttribute('aria-busy','false');
  }
  function selectTab(index,focus=false){
    tab=(index+tabs.length)%tabs.length;
    input.value='';
    paint();
    if(focus)tabs[tab].focus();
  }
  function focusItem(index){
    if(!items.length)return;
    index=Math.max(0,Math.min(items.length-1,index));
    while(index>=mounted)append();
    if(grid.children[focused])grid.children[focused].tabIndex=-1;
    const target=grid.children[index];
    focused=index;
    target.tabIndex=0;
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  function describe(event){
    const button=event.target.closest('[data-index]');
    if(!button)return;
    const current=items[+button.dataset.index];
    if(current)foot.textContent=current.em+'  '+current.label;
  }
  root.addEventListener('click',event=>{
    if(event.target.closest('[data-close]'))return close(true);
    const cat=event.target.closest('[data-group]');
    if(cat)return selectTab(tabs.indexOf(cat));
    const button=event.target.closest('[data-index]');
    if(!button)return;
    const {em,label}=items[+button.dataset.index];
    if(onPick?.(em)===false){foot.textContent='Не хватает места. Сократи сообщение.';return;}
    remember(em);
    if(!keepOpen){close();return;}
    move(button,'pick',[{scale:'.83'},{scale:'1'}],{kind:'icon'});
    foot.textContent='Добавлено · '+label;
  });
  root.addEventListener('pointerover',describe);
  root.addEventListener('focusin',describe);
  input.addEventListener('input',paint);
  grid.addEventListener('scroll',()=>{
    if(grid.scrollTop+grid.clientHeight>grid.scrollHeight-200)append();
  },{passive:true});
  function keyDown(e){
    if(e.key==='Escape'){e.stopPropagation();e.preventDefault();close(true);return;}
    if(!root.contains(e.target)||e.isComposing)return;
    const index=tabs.indexOf(e.target),cell=e.target.closest('[data-index]');
    const k=e.key;
    if(k==='Tab'){
      const last=grid.querySelector('button[tabindex="0"]')||tabs[tab];
      e.stopPropagation();
      if(e.shiftKey&&e.target===input){e.preventDefault();last.focus();}
      else if(!e.shiftKey&&e.target===last){e.preventDefault();input.focus();}
      return;
    }
    if(index!==-1&&['ArrowLeft','ArrowRight','Home','End'].includes(k)){
      e.preventDefault();e.stopPropagation();
      selectTab(k==='Home'?0:k==='End'?tabs.length-1:index+(k==='ArrowRight'?1:-1),true);return;
    }
    if(e.target===input&&k==='Enter'){
      e.preventDefault();e.stopPropagation();
      grid.querySelector('button')?.click();return;
    }
    if(!cell&&k==='ArrowDown'){
      e.preventDefault();e.stopPropagation();focusItem(0);return;
    }
    if(!cell)return;
    const columns=Math.max(1,getComputedStyle(grid).gridTemplateColumns.split(' ').length);
    const at=+cell.dataset.index;
    const position={ArrowLeft:at-1,ArrowRight:at+1,ArrowUp:at-columns,ArrowDown:at+columns,Home:0,End:items.length-1}[k];
    if(!Number.isInteger(position))return;
    e.preventDefault();e.stopPropagation();
    if(k==='ArrowUp'&&position<0)input.focus();else focusItem(position);
  }
  doc.addEventListener('keydown',keyDown,{capture:true,signal});
  doc.addEventListener('pointerdown',e=>{if(!root.contains(e.target)&&!anchor.contains(e.target))close();},{capture:true,signal});
  opened={anchor,root,close};
  unpin=anchorSurface(root,avoid?.isConnected?avoid:anchor,{placement:'top-end',gap:9,
    ready:()=>input.focus({preventScroll:true}),detached:()=>close()});
  paint();
  load().then(value=>{
    if(!signal.aborted){data=value;paint();}
  }).catch(()=>{
    grid.setAttribute('aria-busy','false');
    grid.innerHTML='<p class="emoji-picker-empty">Не удалось открыть эмодзи. Проверь соединение и открой панель ещё раз.</p>';
  });
  return {close};
}

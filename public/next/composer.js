import {icon} from './icons.js';
import {editText,fullValue,quoteText} from './format.js';
import {storedEnterMode} from '../enter-send.js';
import {reveal} from './move.js';

const formats=[
  ['bold','Полужирный','bold','Control+B'],
  ['italic','Курсив','italic','Control+I'],
  ['strike','Зачёркнутый','strike','Control+Shift+X'],
  ['code','Код','inlineCode','Control+E'],
  ['quote','Цитата','quote'],
  ['list','Список','listMark'],
  ['spoiler','Скрытый текст','eyeOff']
];
const tools=new WeakMap();

function button(label,id,glyph,key=''){
  const node=document.createElement('button');
  node.type='button';
  node.dataset.pen=id;
  node.setAttribute('aria-label',label);
  if(key)node.setAttribute('aria-keyshortcuts',key);
  node.title=label+(key?' · '+key.replace('Control','Ctrl'):'');
  node.innerHTML=icon(glyph);
  return node;
}
export function commitText(input,edit,notify){
  if(!input?.isConnected||input.readOnly||input.disabled)return false;
  if(!edit){
    notify('В выделении уже есть символы этой разметки. Выдели другую часть текста.','neutral');
    return false;
  }
  const next=fullValue(input.value,edit);
  if(input.maxLength>0&&next.length>input.maxLength){
    notify(`Не хватает места в сообщении. Лимит — ${input.maxLength} знаков.`,'warn');
    return false;
  }
  const top=input.scrollTop;
  input.focus({preventScroll:true});
  if(input.ownerDocument.activeElement!==input)return false;
  input.setSelectionRange(edit.start,edit.end);
  // Chromium / WebView2 keep the replacement in the native undo stack.
  // Only plain text is inserted. Use setRangeText on other engines.
  let inserted=false;
  try{inserted=input.ownerDocument.execCommand('insertText',false,edit.text);}catch{}
  if(!inserted||input.value!==next){
    if(!inserted)input.setRangeText(edit.text,edit.start,edit.end,'end');
    if(input.value!==next)input.value=next;
    input.dispatchEvent(new Event('input',{bubbles:true}));
  }
  input.setSelectionRange(edit.a,edit.b);
  if(edit.a!==edit.b)input.scrollTop=top;
  return true;
}
export function appendQuote(input,text,notify){
  if(!input||!String(text??'').trim())return;
  const edit=quoteText(input.value,input.selectionStart,input.selectionEnd,text);
  return commitText(input,edit,notify);
}

export function refreshPen(input){tools.get(input)?.();}
export function mountPen(form,{notify,room=false,renderPreview}){
  const input=form?.querySelector('textarea');
  if(!input||tools.has(input))return;
  form.classList.add('vn-pen');
  const host=form.ownerDocument;
  let strip=form.querySelector('.channel-tools');
  if(!strip){
    strip=host.createElement('div');strip.className='vn-room-tools';
    const items=Array.from(form.querySelectorAll('.chat-emoji-button,button[type=submit]'));
    form.insertBefore(strip,items[0]);strip.append(...items);
  }
  strip.classList.add('vn-pen-actions');
  const save=strip.querySelector('[type=submit]');
  const attach=strip.querySelector('[data-attach],[data-chat-attach]');
  attach.innerHTML=icon('paperclip');
  const format=button('Форматирование','format','typeMark','Alt+F10');
  const mention=button('Упомянуть','mention','mention');
  attach.after(format,mention);
  const preview=room?button('Предпросмотр','preview','eye'):strip.querySelector('[data-preview]');
  if(room){
    preview.dataset.preview='';
    preview.setAttribute('aria-pressed','false');
    save.before(preview);
  }else{
    preview.setAttribute('aria-label','Предпросмотр');
    preview.innerHTML=icon('eye');
  }
  const previewBox=room?host.createElement('div'):null;
  if(room){
    previewBox.className='vn-room-preview chat-rich';
    previewBox.hidden=true;
    form.before(previewBox);
    preview.onclick=()=>{
      previewBox.hidden=!previewBox.hidden;
      preview.setAttribute('aria-pressed',String(!previewBox.hidden));
      update();
      if(!previewBox.hidden)reveal(previewBox,'menu','bottom');
    };
  }
  const counter=host.createElement('span');
  counter.className='vn-pen-counter';
  counter.setAttribute('aria-live','off');
  input.after(counter);
  const tray=host.createElement('div');
  tray.className='vn-format-bar';tray.id=room?'vnRoomMarks':'vnThreadMarks';tray.hidden=true;
  tray.setAttribute('role','toolbar');
  tray.setAttribute('aria-label','Оформить текст');
  format.setAttribute('aria-controls',tray.id);
  format.setAttribute('aria-expanded','false');
  input.before(tray);
  const picks=formats.map(([id,label,glyph,key],index)=>{
    const choice=button(label,id,glyph,key);
    choice.tabIndex=index?-1:0;
    choice.onmousedown=e=>e.preventDefault();
    choice.onclick=()=>replace(id);
    tray.append(choice);
    return choice;
  });
  function update(){
    const length=input.value.length;
    const left=input.maxLength-length;
    const show=left<200;
    counter.hidden=!show;
    if(show)counter.textContent=String(left);
    counter.classList.toggle('vn-limit',left<40);
    counter.setAttribute('aria-label','Осталось знаков '+left);
    const busy=input.disabled||input.readOnly;
    for(const b of [mention,format,...picks])if(b.disabled!==busy)b.disabled=busy;
    const empty=!input.value.trim();
    form.classList.toggle('vn-pen-empty',empty);
    if(room){
      preview.hidden=empty;
      if(empty){previewBox.hidden=true;preview.setAttribute('aria-pressed','false');}
      if(!previewBox.hidden)previewBox.innerHTML=renderPreview(input.value.trim());
    }
    const hint=storedEnterMode()==='ctrl'?'Ctrl+Enter':'Enter';
    save.title=(save.getAttribute('aria-label')||'Отправить')+' · '+hint;
  }
  function replace(kind){
    return commitText(input,editText(input.value,input.selectionStart,input.selectionEnd,kind),notify);
  }
  function toggle(on,keyboard=false){
    const change=tray.hidden===on;
    tray.hidden=!on;
    format.setAttribute('aria-expanded',String(on));
    if(on&&change)reveal(tray,'menu','bottom');
    if(on&&keyboard)tray.querySelector('button[tabindex="0"]')?.focus();
    else input.focus({preventScroll:true});
  }
  format.onmousedown=e=>e.preventDefault();
  format.onclick=e=>toggle(tray.hidden,e.detail===0);
  mention.onmousedown=e=>e.preventDefault();
  mention.onclick=()=>replace('mention');
  tray.onkeydown=e=>{
    const i=picks.indexOf(e.target),n=picks.length;
    const next={ArrowRight:(i+n+1)%n,ArrowLeft:(i+n-1)%n,Home:0,End:n-1}[e.key];
    if(!Number.isInteger(next))return;
    e.preventDefault();e.stopPropagation();
    picks.forEach((item,index)=>item.tabIndex=index===next?0:-1);
    picks[next].focus({preventScroll:true});
  };
  form.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.isComposing)return;
    if(e.key==='Escape'&&!tray.hidden&&!input.hasAttribute('aria-activedescendant')){
      e.preventDefault();e.stopPropagation();toggle(false);return;
    }
    if(e.altKey&&e.key==='F10'){
      e.preventDefault();e.stopPropagation();toggle(true,true);return;
    }
    if(input!==e.target||e.altKey||!(e.ctrlKey||e.metaKey))return;
    const kind=e.shiftKey?(e.code==='KeyX'?'strike':''):{KeyB:'bold',KeyI:'italic',KeyE:'code'}[e.code];
    if(!kind)return;
    e.preventDefault();e.stopPropagation();
    if(!e.repeat)replace(kind);
  },true);
  tools.set(input,update);
  input.addEventListener('input',update);
  input.addEventListener('focus',update);
  update();
}

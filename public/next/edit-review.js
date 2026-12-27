import {historyCursor} from './history-window.js';
import {verificationFailed} from './delivery.js';
import {icon} from './icons.js';

// Compare the editable string only. A reaction, a pin or an identical edit on
// another device must not invalidate a draft. Never persist the old contents.
export function editState(base,visible){
  if(!base)return '';
  if(!visible||base.id!==visible.id)return 'missing';
  return (base.text??'')===(visible.text??'')?'':'changed';
}

// .41 doesn't have an HTTP conditional edit. A short authorized read also
// catches events that arrived during an SSE outage. There can still be a race
// between that GET and the server applying the POST. Never guess from a name,
// a separate device, or a record that happens to have the same timestamp.
export async function beforeEdit(base,read){
  const at=base?.at;
  if(!base?.id||!historyCursor(at))throw Error(verificationFailed);
  for(const limit of [6,100]){
    const page=await read(historyCursor(at,limit)).catch(()=>null);
    if(!Array.isArray(page?.messages))throw Error(verificationFailed);
    const message=page.messages.find(m=>m?.id===base.id);
    if(message){
      if(message.at!==at||typeof message.text!=='string')throw Error(verificationFailed);
      return message;
    }
    // Only a page which demonstrably covers the timestamp proves absence.
    // A missing or malformed cursor response must not create a tombstone.
    if(typeof page.more!=='boolean'||page.messages.some(m=>!m?.id||!Number.isSafeInteger(m.at)||m.at>at))break;
    if(!page.more||page.messages.some(m=>m.at<at))return null;
  }
  throw Error(verificationFailed);
}

// The surrounding editor owns focus, pending requests, the active profile
// and the original compose draft. This view only owns the visible choice.
export function paintReview(host,{reason,latest,input,accept,cancel,toast}){
  const old=host.querySelector('.vn-edit-review');
  const focus=old?.contains(document.activeElement)&&document.activeElement.dataset.resolve;
  const root=document.createElement('section');
  root.className='vn-edit-review';
  root.dataset.reason=reason;
  const changed=reason==='changed';
  const label=document.createElement('b');
  label.setAttribute('role','alert');
  label.textContent=changed?'Сообщение изменилось':'Сообщение больше недоступно';
  const preview=document.createElement('p');
  preview.dir='auto';
  preview.textContent=changed?latest.text:'Текст правки остался в поле. Его можно скопировать.';
  preview.tabIndex=changed?0:-1;
  const controls=document.createElement('footer');
  root.append(label,preview,controls);
  function command(key,title,handler){
    const button=document.createElement('button');
    button.type='button';
    button.dataset.resolve=key;
    button.textContent=title;
    button.onclick=handler;
    controls.append(button);
    return button;
  }
  if(changed){
    command('latest','Взять новую',()=>accept(true));
    command('keep','Оставить мою',()=>accept(false));
  }else{
    command('copy','Скопировать правку',async()=>{
      const text=input.value;
      if(!text)return input.focus();
      try{await navigator.clipboard.writeText(text);toast('Правка скопирована','good');}
      catch{
        if(!input.isConnected||input.value!==text)return;
        input.focus();input.select();toast('Текст выделен. Нажми Ctrl+C.','neutral');
      }
    });
  }
  const close=command('cancel','',cancel);
  close.dataset.cancel='';
  close.setAttribute('aria-label','Отменить правку');
  close.title='Отменить правку · Esc';
  close.innerHTML=icon('close');
  host.hidden=false;
  host.replaceChildren(root);
  if(focus)Array.from(controls.children).find(b=>b.dataset.resolve===focus)?.focus({preventScroll:true});
}

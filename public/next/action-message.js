// Polls and shared draws are normal messages on 17.x. They use a separate
// submission so the draft, pending uploads and the message being edited never
// become part of a poll. Keep the initial text on retries, including the draw.
import {prepareAttempt,findConfirmation,canVerify,uncertain,unconfirmed,verificationFailed} from './delivery.js';
import {anchorSurface} from './anchor.js';

export function actionSender({current,history,owner,snapshot,send,commit,reconcile,replyToId=''}) {
  let prior=null,busy=false;
  return async text=>{
    if(!current())throw Error('Переписка уже закрыта.');
    if(busy)throw Error('Дождись ответа сервера.');
    const retry=prior?.uncertain && prior.text===text;
    const payload={text,files:[],replyToId};
    const attempt=retry?prior:prepareAttempt(payload,history());
    prior=attempt;
    const confirmed=rows=>findConfirmation(attempt,rows,owner);
    busy=true;
    try {
      if(globalThis.navigator?.onLine===false)throw Error('Нет подключения. Повтори отправку, когда сеть появится.');
      let ack;
      if(retry) {
        ack=confirmed(history());
        if(!ack) {
          const data=await snapshot?.().catch(()=>null);
          if(!data||!current())throw Error(verificationFailed);
          ack=confirmed(data.messages);
          if(!ack&&!canVerify(attempt,data.messages,data.more))throw Error(verificationFailed);
        }
      }
      if(!ack){
        try{
          const result=await send(payload,AbortSignal.timeout(15000),attempt);
          if(result?.duplicate&&current()&&!confirmed(history()))reconcile?.();
          ack=result?.message;
          if(!ack?.id && result?.ok!==true)throw unconfirmed();
        }catch(error){
          if(!uncertain(error))throw error;
          attempt.uncertain=true;
          if(!current())throw unconfirmed();
          ack=confirmed(history());
          if(!ack&&snapshot){
            const data=await snapshot().catch(()=>null);
            if(data&&current())ack=confirmed(data.messages);
          }
          if(!ack)throw unconfirmed();
        }
      }
      prior=null;
      if(ack?.id&&current())commit(ack);
    }finally{busy=false;}
  };
}

let editor=null;
export function actionForm(anchor,{title,body,button,read,onSend}) {
  if(editor){
    const same=editor.anchor===anchor;
    if(editor.busy)return;
    editor.close();
    if(same)return;
  }
  if(!anchor?.isConnected)return;
  const doc=anchor.ownerDocument;
  const box=doc.createElement('form');
  box.className='chat-poll-composer vn-action-editor';
  box.setAttribute('role','dialog');box.setAttribute('aria-label',title);
  box.innerHTML=`<b>${title}</b>${body}
    <p role="alert" hidden></p>
    <footer><button type="button" data-poll-cancel class="secondary-button">Отмена</button>
      <button type="submit" class="primary">${button}</button></footer>`;
  const error=box.querySelector('[role=alert]'),submit=box.querySelector('[type=submit]');
  const life=new AbortController(),{signal}=life;
  let cleanup,last=null;
  function close(restore=false){
    if(signal.aborted)return;
    life.abort();cleanup?.();
    box.remove();
    anchor.setAttribute('aria-expanded','false');
    if(editor?.box===box)editor=null;
    if(restore&&anchor.isConnected)anchor.focus({preventScroll:true});
  }
  const job=editor={anchor,box,close,busy:false};
  doc.body.append(box);
  anchor.setAttribute('aria-expanded','true');
  cleanup=anchorSurface(box,anchor,{placement:'top-end',gap:8,
    ready:()=>box.querySelector('input')?.focus({preventScroll:true}),detached:()=>close()});
  doc.addEventListener('pointerdown',event=>{
    if(!job.busy&&!box.contains(event.target)&&!anchor.contains(event.target))close();
  },{signal,capture:true});
  doc.addEventListener('keydown',event=>{
    if(event.key==='Escape'){event.preventDefault();event.stopPropagation();if(!job.busy)close(true);}
    if(event.key==='Tab'){
      event.stopPropagation();
      const first=box.querySelector('input');
      if(event.shiftKey&&doc.activeElement===first){event.preventDefault();submit.focus();}
      else if(!event.shiftKey&&doc.activeElement===submit){event.preventDefault();first.focus();}
    }
  },{signal,capture:true});
  box.querySelector('[data-poll-cancel]').onclick=()=>close(true);
  box.oninput=()=>{error.hidden=true;last=null;submit.textContent=button;};
  function lock(busy){
    job.busy=busy;
    box.setAttribute('aria-busy',String(busy));
    for(const input of box.querySelectorAll('button,input,textarea'))input.disabled=busy;
    submit.textContent=busy?'Отправляем…':'Повторить';
  }
  box.onsubmit=async event=>{
    event.preventDefault();
    if(job.busy)return;
    error.hidden=true;
    try{
      last ||= read(new FormData(box));
      if(!last)throw Error('Введи хотя бы два варианта.');
      lock(true);
      await onSend(last);
      close(true);
    } catch (e) {
      if(signal.aborted)return;
      if(job.busy)lock(false);
      error.textContent=e.message||'Не удалось отправить сообщение.';
      error.hidden=false;
      if(last)submit.focus();
    }
  };
  return box;
}

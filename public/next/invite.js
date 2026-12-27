import {roomTile} from '../brand.js';
import {icon} from './icons.js';
import {escapeText as esc} from './controls.js';
import {moveSelection} from './interactions.js';
import {timedInvitation} from './room-admin.js';

const options=(key,label,choices,selected)=>`<div class="vn-invite-choice" role="group" aria-label="${label}">
  ${choices.map(([n,t])=>`<button type="button" data-inv-${key}="${n}" aria-pressed="${selected===n}">${t}</button>`).join('')}
</div>`;

function copyRow(temporary,url=''){
  const label=temporary?'Временная ссылка':'Ссылка на комнату';
  return `<div class="vn-invite-url" ${temporary?'hidden':''}>
    <input id="${temporary?'expiringInviteUrl':'inviteUrl'}" type="text" readonly value="${esc(url)}" aria-label="${label}">
    <button type="button" id="${temporary?'copyExpiringInvite':'copyInviteLink'}" aria-label="Скопировать · ${label}">${icon('copy')}<span>Скопировать</span></button>
  </div>`;
}
function temporaryAccess(protectedRoom){
  return `<details class="vn-expiring">
    <summary>${icon('clock')} Временная ссылка ${icon('chevron')}</summary>
    <div>
      <p>${protectedRoom?'Такая ссылка даёт вход без пароля. Передай её только тем, кому доверяешь.':'После истечения срока по этой ссылке войти нельзя. Обычная ссылка продолжит работать.'}</p>
      <div class="vn-invite-option"><span>Срок</span>
        ${options('hours','Срок действия',[[1,'1 час'],[24,'1 день'],[168,'7 дней']],24)}</div>
      <div class="vn-invite-option"><span>Входы</span>
        ${options('uses','Число входов',[[1,'1 раз'],[10,'10 раз'],[0,'Без лимита']],0)}</div>
      <button type="button" id="makeExpiringInvite">Создать и скопировать</button>
      ${copyRow(true)}
      <small hidden data-expiry></small>
    </div>
  </details>`;
}

export function inviteSheet({state,url,base,api,auth,bindDialog,restoreFocus,shareInvite,copyText}){
  if(state.phase!=='room')return;
  const already=document.querySelector('.invite-modal-bg');
  if(already)return already.querySelector('#inviteUrl')?.focus();
  const opener=document.activeElement;
  const {selfId,roomId,roomProtected,roomTitle,roomEmblem}=state;
  const owner=state.roomOwnerId===selfId;
  const wrap=document.createElement('div');
  wrap.className='modal-bg invite-modal-bg';
  const same=()=>wrap.isConnected&&state.phase==='room'&&selfId===state.selfId&&roomId===state.roomId;
  wrap.innerHTML=`<section class="modal invite-modal feature-modal" role="dialog" aria-modal="true" aria-labelledby="inviteTitle">
    <header><div><h3 id="inviteTitle">Пригласить в комнату</h3></div>
      <button type="button" id="closeInvite" data-feature-close aria-label="Закрыть">${icon('close')}</button>
    </header>
    <div class="vn-invite-room">
      ${roomTile({id:roomId,title:roomTitle,emblem:roomEmblem},{lock:roomProtected})}
      <div><b dir="auto">${esc(roomTitle||roomId)}</b>
      <span>${state.roomClosed?'Вход закрыт. Сначала открой доступ к комнате.':roomProtected?'Пароль отправь отдельно. В ссылке его нет.':'По ссылке можно войти из приложения или браузера.'}</span></div>
    </div>
    ${copyRow(false,url)}
    ${owner?temporaryAccess(roomProtected):''}
    <div id="inviteResult" aria-live="polite" role="status"></div>
    <footer>
      <button type="button" id="shareInvite" ${navigator.share?'':'hidden'}>${icon('share')}<span>Поделиться</span></button>
      <button type="button" id="doneInvite">Готово</button>
    </footer>
  </section>`;
  document.body.append(wrap);
  const find=s=>wrap.querySelector(s);
  const result=find('#inviteResult');
  function close(){
    if(!wrap.isConnected)return;
    wrap.remove();restoreFocus(opener);
  }
  function message(text,error=false){
    result.dataset.error=String(error);result.textContent=text;
  }
  async function copy(field) {
    if(!same()||!field.value)return;
    const ok=await copyText(field.value);
    if(!same())return;
    if(ok)message('Ссылка скопирована');
    else{
      message('Буфер обмена недоступен. Скопируй выделенную ссылку вручную.',true);
      field.focus();field.select();
    }
  }
  find('#closeInvite').onclick=close;
  find('#doneInvite').onclick=close;
  find('#shareInvite').onclick=()=>{if(same())shareInvite();};
  for(const pair of wrap.querySelectorAll('.vn-invite-url')){
    const field=pair.querySelector('input');
    field.onclick=()=>field.select();
    pair.querySelector('button').onclick=()=>copy(field);
  }
  const submit=find('#makeExpiringInvite');
  const previous=find('#expiringInviteUrl');
  const expiry=find('[data-expiry]');
  const choices=[...wrap.querySelectorAll('.vn-invite-choice button')];
  for(const button of choices)button.onclick=()=>{
    const group=button.parentElement;
    moveSelection(group,()=>{
      for(const item of group.querySelectorAll('button'))item.setAttribute('aria-pressed',String(button===item));
    });
    if(previous.value){
      previous.value='';previous.parentElement.hidden=expiry.hidden=true;
      message('Ранее созданная ссылка действует до своего срока или лимита входов.');
      submit.textContent='Создать и скопировать';
    }
  };
  if(submit)submit.onclick=async()=>{
    if(submit.disabled||!same()||state.roomOwnerId!==selfId)return;
    const hours=Number(find('[data-inv-hours][aria-pressed=true]').dataset.invHours);
    const uses=Number(find('[data-inv-uses][aria-pressed=true]').dataset.invUses);
    submit.disabled=true;submit.setAttribute('aria-busy','true');
    for(const item of choices)item.disabled=true;
    message('Создаём ссылку…');
    try{
      const made=await api('/api/invite/create',{...auth(),hours,uses},{signal:AbortSignal.timeout(10000)});
      if(!same()||state.roomOwnerId!==selfId)return;
      const link=timedInvitation(made,base);
      previous.value=link;previous.parentElement.hidden=false;
      const date=new Date(made.expiresAt).toLocaleString('ru-RU',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'});
      const limit=made.uses===1?'один вход':made.uses>0?`до ${made.uses} входов`:'без лимита входов';
      expiry.textContent=`До ${date} · ${limit}`;expiry.hidden=false;
      submit.textContent='Создать ещё одну';
      await copy(previous);
    }catch(error){
      if(same())message(error?.network?'Нет подтверждения от сервера. Ссылка могла быть создана.':error.message||'Не удалось создать ссылку.',true);
    }finally{
      submit.disabled=false;submit.removeAttribute('aria-busy');
      for(const item of choices)item.disabled=false;
    }
  };
  bindDialog(wrap,close,find('#copyInviteLink'));
}

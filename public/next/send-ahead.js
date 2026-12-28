// Plain text only. While a POST is outstanding the primary draft remains
// recoverable; typing goes into a separate slot in the same owner's mailbox.
// Only an explicit second submit can arm a continuation. That permission is
// in memory, is tied to the opened conversation and is never reconstructed
// from local storage, a reconnect or an incoming message.
export const followingKey = key => 'next/' + key;
export function followingDraft(drafts,key) {
  const value=drafts[followingKey(key)];
  return typeof value==='string' && value.length<=1000 ? value : '';
}

export function beginFlight(key,conversation,text,attempt) {
  let submit=null;
  return {
    key, text, attempt, echoed:false,
    get queued(){ return submit!==null; },
    cancel(){ submit=null; },
    arm(current,value) {
      if(!value.trim() || value.length>1000 || current!==conversation)return false;
      submit=value;
      return true;
    },
    consume(current,value) {
      const yes=submit!==null&&value===submit&&current===conversation;
      submit=null;
      return yes;
    }
  };
}

// Commit on acknowledgement only. Do not overwrite a changed primary or
// secondary draft from another window. Use one write for both properties.
export function advanceDraft(store,name,drafts,key,acknowledged) {
  const following=followingKey(key);
  const value=followingDraft(drafts,key);
  if ((drafts[key]||'')!==acknowledged) return {ok:false,reason:'conflict'};
  const latest=store.read(name,{});
  if ((latest[key]||'')!==acknowledged||followingDraft(latest,key)!==value)
    return {ok:false,reason:'conflict'};
  const apply=record=>{
    if(value)record[key]=value;
    else delete record[key];
    delete record[following];
  };
  apply(latest);
  const saved=store.write(name,latest);
  // Keep the next text in memory even if the browser quota changed during
  // this request. The caller disarms any queued submission and tells the user.
  apply(drafts);
  return {ok:saved,value,reason:saved?'':'storage'};
}

export function renderFlight(sheet,{flight,sending,failure,following,canOpen}) {
  const form=sheet.querySelector('.channel-composer');
  const status=sheet.querySelector('[data-send-state]');
  const queued=Boolean(flight?.queued);
  form.toggleAttribute('data-sending',sending);
  form.setAttribute('aria-busy',String(sending));
  status.hidden=!sending&&!failure;
  status.classList.toggle('is-error',!sending&&Boolean(failure));
  status.toggleAttribute('data-queued',queued);
  const label=sending?(flight?.echoed?'В истории · ждём ответа':queued?'Отправляем первое':'Отправляем…'):failure?.reason||'';
  const title=status.querySelector('[data-send-label]');
  if(title.textContent!==label)title.textContent=label;
  const pending=status.querySelector('[data-send-preview]');
  pending.hidden=!flight||Boolean(flight.echoed&&!failure);
  const previewText=pending.hidden?'':flight.text;
  if(pending.textContent!==previewText)pending.textContent=previewText;
  const retry=status.querySelector('[data-send-again]');
  retry.hidden=sending||!failure;
  retry.textContent=failure?.attempt?.uncertain?'Проверить и повторить':'Повторить';
  const disarm=status.querySelector('[data-send-disarm]');
  disarm.hidden=!queued&&!flight?.failed;
  disarm.textContent=flight?.failed?'Исправить':'Отменить второе';
  disarm.title=flight?.failed?'Открыть первое сообщение. Второе останется в черновиках':
    'Оставить второе сообщение в поле ввода · Esc';
  if(queued)disarm.setAttribute('aria-keyshortcuts','Escape');
  else disarm.removeAttribute('aria-keyshortcuts');
  const held=sheet.querySelector('[data-next-draft]');
  held.hidden=Boolean(sending||!following);
  const preview=held.querySelector('bdi');
  if(preview.textContent!==following)preview.textContent=following;
  held.querySelector('[data-draft-open]').hidden=!canOpen;
  held.querySelector('[data-draft-copy]').hidden=canOpen;
}

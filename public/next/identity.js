import {escapeText as esc} from './controls.js';
import {icon} from './icons.js';
import {landscape} from './landscape.js';
import {safeImageUrl,uploadFile} from '../chat-files.js';
import {validAvatarSource} from '../avatar-storage.js';

let sequence=0;
function cover(value,id) {
  const url=safeImageUrl(value);
  return url?`<img class="person-banner" src="${esc(url)}" decoding="async" alt="">`:landscape(id);
}
export function displayPhoto(name,avatar) {
  return validAvatarSource(avatar)?`<img loading="lazy" decoding="async" src="${esc(avatar)}" alt="">`:
    esc(Array.from(String(name).trim()).slice(0,2).join('').toLocaleUpperCase('ru'));
}
export function identityHead(name,card,online,room,avatar,own=false) {
  const id='vn-cover-'+(++sequence);
  return `<div class="person-card-top">
    <div class="vn-cover" data-sky="${id}" ${own?'data-preview':''}>${cover(card?.banner,id)}</div>
    <div class="person-id"><span aria-hidden="true" class="person-letter ${online?'is-online':''}">${displayPhoto(name,avatar)}</span>
      <div><b dir="auto">${esc(name)}</b><small>${esc(room?`в комнате «${room.title}»`:online?'В сети':'Не в сети')}</small></div>
    </div>
  </div>`;
}
export function profileEditor({account,count,dialog,submit,report,key,deadline,untilLine,localAvatar,readPhoto}) {
  const card=account.card||{},raw=account.statusRaw;
  const active=(raw?.text&&(!raw.until||raw.until>Date.now()))?raw:null;
  const zone=(()=>{try{return Intl.DateTimeFormat().resolvedOptions().timeZone||'';}catch{return '';}})();
  const d=dialog('Мой профиль',`<div class="vn-profile-spread">
    <aside class="vn-profile-board">
      ${identityHead(account.name,card,true,null,account.profile?.avatarData,true)}
      <p class="person-status" data-status-view></p>
      <p class="person-about" data-about-view></p>
      <veynelo-profile-music></veynelo-profile-music>
      <div class="profile-banner-tools">
        <button type="button" class="secondary-button" data-banner-pick>${icon('image')}Обложка</button>
        <button type="button" class="secondary-button" data-banner-clear ${safeImageUrl(card.banner)?'':'hidden'}>Убрать</button>
        <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden aria-label="Изображение обложки">
      </div>
      <div class="vn-photo-menu" id="vnPhotoActions" hidden>
        <button type="button" data-pick-face>${icon('upload')}Выбрать фото</button>
        ${validAvatarSource(localAvatar)?`<button type="button" data-voice-face>${icon('mic')}Как в голосовой комнате</button>`:''}
        <button type="button" data-drop-face>${icon('trash')}Убрать аватар</button>
        <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" data-photo-file hidden>
      </div>
      <small role="status" data-cover-state hidden></small>
    </aside>
    <form class="profile-form">
      <label>Статус<input name="status" maxlength="60" placeholder="Например, собираю команду" value="${esc(active?.text||'')}" autocomplete="off"></label>
      <label>Срок действия<select name="until">
        ${active?.until?`<option value="keep">Оставить ${esc(untilLine(active.until))}</option>`:''}
        <option value="">Пока не уберу</option><option value="hour">На час</option><option value="evening">До вечера</option>
        <option value="day">На сутки</option><option value="week">На неделю</option></select></label>
      <label>О себе<textarea name="about" maxlength="300" rows="4" placeholder="Во что играешь и когда обычно в сети">${esc(card.about||'')}</textarea></label>
      <label class="profile-check"><input type="checkbox" name="tz" ${card.tz?'checked':''} ${zone||card.tz?'':'disabled'}>Показывать друзьям моё местное время${zone?` (${esc(zone)})`:''}</label>
      <p class="vn-feedback" role="alert" hidden></p>
      <div class="schedule-form-actions">
        <button type="button" class="secondary-button" data-blocklist aria-expanded="false">Чёрный список · ${count}</button>
        <button type="submit" class="primary-button">Сохранить</button>
      </div>
    </form></div><div class="profile-blocked" hidden></div>`,'vn-person-dialog vn-profile-edit');
  const $=d.$, form=$('.profile-form'),fields=form.elements, preview=$('[data-preview]');
  const file=$('input[type=file]'), clear=$('[data-banner-clear]'), pick=$('[data-banner-pick]');
  const state=$('[data-cover-state]'),problem=$('[role=alert]'),save=$('[type=submit]');
  let banner=null,task=null,saving=false,photo=null,reading=false;
  const menu=$('.vn-photo-menu'),filePhoto=$('[data-photo-file]'),slot=$('.person-letter');
  slot.removeAttribute('aria-hidden');
  slot.insertAdjacentHTML('beforeend',`<button type="button" aria-controls="vnPhotoActions" aria-expanded="false" data-change-face aria-label="Аватар аккаунта" title="Изменить фото аккаунта">${icon('snap')}</button>`);
  const toggle=$('[data-change-face]');
  function expand(open){
    menu.hidden=!open;
    toggle.setAttribute('aria-expanded',String(open));
    $('[data-drop-face]').hidden=!validAvatarSource(photo??account.profile?.avatarData);
    if(open)$('[data-pick-face]').focus();
    else toggle.focus({preventScroll:true});
  }
  function setFace(data){
    if(!d.wrap.isConnected)return;
    photo=data;
    slot.innerHTML=displayPhoto(account.name,data);slot.append(toggle);
    state.hidden=true;expand(false);
  }
  toggle.onclick=()=>expand(menu.hidden);
  $('[data-drop-face]').onclick=()=>setFace('');
  if($('[data-voice-face]'))$('[data-voice-face]').onclick=()=>setFace(localAvatar);
  $('[data-pick-face]').onclick=()=>filePhoto.click();
  filePhoto.onchange=async()=>{
    const selected=filePhoto.files[0];filePhoto.value='';
    if(!selected||saving||task||reading)return;
    reading=true;busy();state.removeAttribute('data-failed');state.hidden=false;state.textContent='Подготовка фото…';
    try {
      const data=await readPhoto(selected);
      if(!validAvatarSource(data))throw new Error('Выбери изображение PNG, JPEG, WebP или GIF');
      const img=new Image();img.src=data;
      await img.decode().catch(()=>{throw new Error('Не удалось открыть изображение');});
      setFace(data);
    } catch(error){state.dataset.failed='';state.textContent=error.message;}
    finally {reading=false;busy();}
  };
  function change(url,id) {
    preview.innerHTML=cover(url,preview.dataset.sky);
    banner=id;clear.hidden=!id;
  }
  function update() {
    for (const name of ['status','about']) {
      const el=$(`[data-${name}-view]`);
      el.textContent=fields[name].value.trim();
      el.hidden=!el.textContent;
    }
  }
  function busy() {
    save.disabled=clear.disabled=pick.disabled=toggle.disabled=Boolean(task)||saving||reading;
    for(const button of menu.querySelectorAll('button'))button.disabled=save.disabled;
    form.setAttribute('aria-busy',String(saving));
    save.textContent=saving?'Сохранение…':'Сохранить';
  }
  form.addEventListener('input',update);
  pick.onclick=()=>file.click();
  clear.onclick=()=>{change('','');state.hidden=true;};
  d.wrap.addEventListener('closing',()=>task?.cancel(),{once:true});
  file.onchange=async()=>{
    const chosen=file.files[0];file.value='';
    if(!chosen||task||saving)return;
    state.hidden=false;state.removeAttribute('data-failed');
    const progress=n=>{state.textContent=`Загрузка обложки · ${Math.round(100*n)}%`;};
    progress(0);
    task=uploadFile(chosen,{key,pictureOnly:true,onProgress:progress});busy();
    try {
      const up=await task.promise;
      if(d.wrap.isConnected)change(up.url,up.id);
      state.hidden=true;
    } catch(error) {
      state.dataset.failed='';state.textContent=error.message;
    } finally {task=null;busy();}
  };
  form.onsubmit=async event=>{
    event.preventDefault();
    if(task||saving||reading)return;
    saving=true;busy();problem.hidden=true;
    const body={statusText:fields.status.value,about:fields.about.value,
      statusUntil:fields.until.value==='keep'?active.until:deadline(fields.until.value),
      tz:fields.tz.checked?(zone||card.tz):''};
    // The 17.0.41 Rust endpoint accepts {status: {text,until}}. Older
    // clients/servers used flat fields. A 200 alone doesn't confirm a save.
    body.statusText=body.statusText.trim();
    body.status=body.statusText?{text:body.statusText,until:body.statusUntil}:null;
    if(banner!==null)body.banner=banner;
    try {await submit(body,photo);d.shut();}
    catch(error) {
      if(!d.wrap.isConnected)return report(error.message,'warn');
      problem.textContent=error.message;problem.hidden=false;
    } finally {saving=false;busy();}
  };
  update();fields.status.focus({preventScroll:true});return d;
}

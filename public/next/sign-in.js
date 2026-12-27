// A server account is optional. Display the actual origin at the point of use.
// Never put a password, link code or member key in a URL or local preference.
import {icon} from './icons.js';
import {escapeText as esc} from './controls.js';
import {wordmarkSvg} from '../brand.js';
import {landscape} from './landscape.js';
import {segments,bindSegments} from './segments.js';

const options = [
  ['login','Вход'], ['register','Регистрация'], ['code','По коду']
];
const copy={
  login:['Вход в аккаунт','Войти','Введи данные аккаунта на этом сервере.'],
  register:['Новый аккаунт','Создать аккаунт','Имя увидят друзья. Пароль должен быть не короче 6 символов.'],
  code:['Вход по коду','Подключить устройство','На другом устройстве открой «Друзья» и нажми на звено рядом с именем. Код действует пять минут.']
};
export function signIn({bindDialog,request,accepted,failed}) {
  let previous=document.activeElement;
  while (previous?.shadowRoot?.activeElement) previous=previous.shadowRoot.activeElement;
  const current=document.querySelector('.account-modal-bg');
  if(current){current.querySelector('input:enabled')?.focus();return current;}
  const wrap=document.createElement('div');
  const secure=location.protocol==='https:';
  wrap.className='modal-bg account-modal-bg';
  wrap.innerHTML=`<section class="modal account-modal" aria-modal="true" role="dialog" aria-labelledby="accountTitle" aria-describedby="vnAuthOrigin">
    <aside class="vn-id-print" aria-hidden="true">
      ${wordmarkSvg()}
      <p>Друзья и переписка<br>на всех устройствах</p>${landscape('vn-account-sky')}
    </aside>
    <div class="vn-auth-panel">
      <header><h3 id="accountTitle">Вход в аккаунт</h3>
        <button type="button" data-close aria-label="Закрыть">${icon('close')}</button></header>
      <p id="vnAuthOrigin" dir="ltr">${icon(secure?'lock':'server')}<bdi>${esc(location.host)}</bdi></p>
      ${!window.isSecureContext?`<p class="vn-auth-alert">${icon('warning')}Адрес использует HTTP. Соединение не зашифровано.</p>`:''}
      ${segments('vnSignMode','Способ входа',options,'login')}
      <form class="account-form">
        <div data-field="name"><label for="vnUser">Имя</label><div class="vn-credential">${icon('profile')}
          <input name="name" id="vnUser" maxlength="28" autocomplete="username" autocapitalize="none" required></div>
        </div>
        <div data-field="password"><label for="vnPass">Пароль</label><div class="vn-credential">${icon('lock')}
          <input name="password" id="vnPass" type="password" minlength="6" maxlength="128" autocomplete="current-password" required>
          <button type="button" data-show aria-label="Показать пароль" aria-pressed="false">${icon('eye')}</button></div>
        </div>
        <div data-field="code" hidden><label for="vnCode">Код со второго устройства</label><div class="vn-credential">${icon('mobile')}
          <input name="code" id="vnCode" disabled maxlength="12" placeholder="ABCD-EFGH" autocapitalize="characters" spellcheck="false" autocomplete="one-time-code"></div>
        </div>
        <small class="account-note" id="vnLoginHelp">${copy.login[2]}</small>
        <p class="account-error" role="alert" hidden></p>
        <button type="submit" class="primary"><span>Войти</span>${icon('arrow')}</button>
      </form>
    </div></section>`;
  const $=sel=>wrap.querySelector(sel);
  const form=$('form'),submit=$('[type=submit]'),label=$('[type=submit] span'),alert=$('.account-error');
  const tabs=[...wrap.querySelectorAll('[data-option]')];
  const {name,password,code}=form.elements;
  const show=$('[data-show]');
  let mode='login',pending=false;
  tabs.forEach(b=>b.dataset.mode=b.dataset.option);
  const reveal=visible=>{
    password.type=visible?'text':'password';
    show.innerHTML=icon(visible?'eyeOff':'eye');
    show.setAttribute('aria-pressed',String(visible));
    show.title=visible?'Скрыть пароль':'Показать пароль';
  };
  show.onclick=()=>reveal(password.type==='password');
  const close=()=>{
    if(!wrap.isConnected)return;
    form.reset();password.value='';code.value='';
    wrap.remove();previous?.focus({preventScroll:true});
  };
  $('[data-close]').onclick=close;
  bindSegments($('#vnSignMode'),next=>{
    mode=next;
    const byCode=mode==='code';
    $('#accountTitle').textContent=copy[mode][0];label.textContent=copy[mode][1];
    $('.account-note').textContent=copy[mode][2];
    alert.hidden=true;reveal(false);
    password.autocomplete=mode==='register'?'new-password':'current-password';
    // Hidden fields can still fail HTML constraint validation (short password).
    for(const input of [name,password,code]) {
      const hide=(input===code)!==byCode;
      input.disabled=hide;input.required=!hide;
      input.closest('[data-field]').hidden=hide;
    }
    if(!document.activeElement?.matches('#vnSignMode :focus-visible'))(byCode?code:name).focus();
  });
  name.addEventListener('input',()=>name.setCustomValidity(''));
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(pending)return;
    if(mode!=='code'&&!name.value.trim()){
      name.setCustomValidity('Введи имя');name.reportValidity();return;
    }
    const body=mode==='code'?{code:code.value.trim()}:{name:name.value.trim(),password:password.value};
    pending=true;alert.hidden=true;form.setAttribute('aria-busy','true');
    for(const b of [...tabs,submit])b.disabled=true;
    for(const f of [name,password,code])f.readOnly=true;
    label.textContent=mode==='register'?'Создаём аккаунт…':'Проверяем…';
    try {
      const result=await request(mode==='code'?'link':mode,body);
      close();accepted(result,mode);
    } catch(error) {
      if(!wrap.isConnected)return failed(error);
      alert.textContent=error.message;alert.hidden=false;
    } finally {
      pending=false;form.removeAttribute('aria-busy');
      for(const b of [...tabs,submit])b.disabled=false;
      for(const f of [name,password,code])f.readOnly=false;
      label.textContent=copy[mode][1];
    }
  });
  document.body.append(wrap);
  bindDialog(wrap,close,name);
  return wrap;
}

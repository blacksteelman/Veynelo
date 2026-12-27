// Optional 17.x Windows bridge. Loaded only when the native host is present.
import {icon} from './icons.js';
import {escapeText as esc} from './controls.js';
import {bindSegments,segments} from './segments.js';
import {reveal} from './move.js';
import {serverAddress,migrateEndpoint} from './address.js';
import {writePreference,displayServer,desktopAddress} from './desktop-contract.js';

const prefs=[
  ['closeToTray','desktopCloseToTray','Сворачивать в трей','При закрытии окна разговор продолжится.'],
  ['notifications','desktopNotifications','Уведомления Windows','Показывать сообщения и вход в комнату поверх других окон.'],
  ['startAtLogin','desktopStartAtLogin','Запускать вместе с Windows','Открывать VEYNELO при входе в систему.'],
  ['startMinimized','desktopStartMinimized','Запускать свёрнутым','После запуска окно будет доступно через трей.'],
];
const toggle=(id,name,hint,checked,key='')=>`<label>
  <div><b>${name}</b><small>${hint}</small></div>
  <input type="checkbox" role="switch" id="${id}" ${checked?'checked':''} ${key?'data-native-switch="'+key+'"':''}><i></i>
</label>`;
const get=key=>{try{return localStorage.getItem(key)==='1';}catch{return false;}};
function settings(bridge,settings) {
  const native=bridge.setSettings&&settings?prefs.map(([key,id,name,text])=>
    toggle(id,name,text,settings[key]??['closeToTray','notifications'].includes(key),key)).join(''):'';
  return native+
    toggle('autojoinToggle','Возвращаться в последнюю комнату','Автоматический вход можно отменить в первые три секунды.',get('voxora-autojoin'))+
    (bridge.setOverlay?toggle('desktopOverlay','Оверлей поверх игр','Показывать участников и говорящих в углу экрана.',get('voxora-overlay')):'')+
    `<small id="desktopSettingsStatus" role="status">${native?'Эти настройки хранятся на компьютере.':'Часть настроек Windows недоступна.'}</small>`;
}
function rowMarkup(row,i,bridge) {
  const active=row.active===true;
  const label=row.local?'Локальное ядро':
    row.name&&!migrateEndpoint(row.name)?row.name:displayServer(row.url);
  const detail=row.local?'Только на этом компьютере':displayServer(row.url);
  const allow=row.local?bridge.useLocalServer:bridge.connectToServer;
  return `<article data-row="${i}" class="vn-host-row${active?' is-active':''}" ${row.local?'data-server-local="1"':''}>
      <span class="vn-host-symbol">${icon(row.local?'monitor':'server')}${row.unread?'<i aria-label="Новые сообщения" title="Новые сообщения"></i>':''}</span>
      <div class="vn-host-name"><b dir="auto">${esc(label)}</b>${detail===label?'':`<small dir="ltr">${esc(detail)}</small>`}</div>
      <div class="vn-host-controls">
       ${active?`<span class="vn-host-live">${icon('check')}Здесь</span>`:allow?'<button type="button" data-server-go>Перейти</button>':''}
       ${!row.local&&bridge.renameServer?`<button type="button" data-server-rename aria-label="Переименовать сервер" title="Переименовать">${icon('edit')}</button>`:''}
       ${!row.local&&bridge.removeServer?`<button type="button" data-server-remove aria-label="Убрать из списка" title="Убрать из списка">${icon('trash')}</button>`:''}
      </div>
    </article>`;
}

export function serverBrowser({bridge,bindDialog,previous,restoreFocus,active,syncGameOverlay,local}) {
  const wrap=document.createElement('div');
  wrap.className='modal-bg desktop-server-bg';
  const q=s=>wrap.querySelector(s);
  const all=s=>wrap.querySelectorAll(s);
  wrap.innerHTML=`<section class="modal desktop-server-modal" role="dialog" aria-modal="true" aria-labelledby="desktopServerTitle">
    <header><h2 id="desktopServerTitle">Серверы и приложение</h2>
      <button id="closeDesktopServer" type="button" aria-label="Закрыть">${icon('close')}</button></header>
    ${segments('vnHostTabs','Подключение и параметры',[['server','Серверы','server'],['app','Приложение','settings']],'server')}
    <div class="vn-host-body">
      <section data-host-tab="server">
        <div class="vn-host-current"><i></i><div><small>Сейчас подключено</small><b id="activeDesktopServer" dir="auto">${local?'Локальное ядро':esc(location.host)}</b></div></div>
        <p class="vn-host-note" id="vnLastHost" hidden></p>
        <div class="desktop-server-list" id="desktopServerList" aria-live="polite"></div>
        <details class="desktop-server-other">
          <summary>${icon('plus')}Подключить сервер${icon('chevron')}</summary>
          <form id="desktopServerForm">
            <label for="desktopServerUrl">Адрес сервера или приглашение</label>
            <input id="desktopServerUrl" type="text" inputmode="url" autocomplete="off" spellcheck="false" maxlength="4096" placeholder="voice.example.com" aria-describedby="desktopServerHint">
            <small id="desktopServerHint">Для домена без протокола используется HTTPS.</small>
            <div class="desktop-server-actions">
              <button type="button" id="desktopUseLocal" class="secondary-button" ${bridge.useLocalServer?'':'hidden'}>Локальное ядро</button>
              <button type="submit" id="desktopConnectRemote" class="primary" ${bridge.connectToServer?'':'hidden'}>Подключиться</button>
            </div>
          </form>
        </details>
        <small class="vn-server-privacy">У каждого сервера свои профили, переписка и оформление.</small>
      </section>
      <section data-host-tab="app" class="desktop-app-preferences" hidden></section>
      <div class="vn-host-confirm" role="group" aria-label="Подтверждение смены сервера" hidden>
        <b></b><p>Текущий разговор завершится при переходе.</p>
        <div><button type="button" data-stay class="secondary-button">Остаться</button>
        <button type="button" data-switch class="primary">Перейти</button></div>
      </div>
      <div id="desktopServerError" role="alert" hidden></div>
      <p id="desktopServerState" role="status">Загружаем параметры…</p>
    </div>
  </section>`;
  const list=q('#desktopServerList'),other=q('details'),input=q('#desktopServerUrl');
  const confirm=q('.vn-host-confirm'),error=q('#desktopServerError'),status=q('#desktopServerState');
  let serial=0,rows=[],pending=null,turning=false;
  const setError=(text='')=>{error.textContent=text;error.hidden=!text;if(text)error.scrollIntoView({block:'nearest'});};
  const report=(text='')=>{status.textContent=text;status.hidden=!text;};
  function stay(restore=true) {
    if(restore)pending?.trigger?.focus({preventScroll:true});
    pending=null;confirm.hidden=true;
  }
  const close=()=>{
    wrap.remove();
    serial++;pending=null;
    restoreFocus(previous);
  };
  q('#closeDesktopServer').onclick=close;
  q('[data-stay]').onclick=()=>stay();
  q('[data-switch]').onclick=()=>{
    if(!pending)return;
    const {value,trigger}=pending;
    stay(false);
    void change(value,trigger,true);
  };
  wrap.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||!pending)return;
    e.preventDefault();e.stopImmediatePropagation();stay();
  });
  document.body.append(wrap);
  bindDialog(wrap,close,q('#vnHostTabs [aria-checked=true]'));
  bindSegments(q('#vnHostTabs'),key=>{
    stay(false);
    for(const section of all('[data-host-tab]'))section.hidden=section.dataset.hostTab!==key;
    q('.vn-host-body').scrollTop=0;
    reveal(q('[data-host-tab='+key+']'));
  });
  other.addEventListener('toggle',()=>{if(other.open)input.focus();});
  async function change(value,trigger,confirmed=false) {
    if(turning||!wrap.isConnected)return;
    setError();
    try {
      // null is the only way to select the local engine.
      const address=value===null?null:desktopAddress(value);
      if(active()&&!confirmed){
        pending={value,trigger};
        q('.vn-host-confirm b').textContent='Перейти на другой сервер?';
        confirm.hidden=false;
        q('[data-stay]').focus();
        return;
      }
      stay(false);turning=true;
      const controls=all('[data-server-go],#desktopUseLocal,#desktopConnectRemote');
      controls.forEach(b=>b.disabled=true);
      trigger?.setAttribute('aria-busy','true');
      report('Проверяем подключение…');
      let result;
      try{
        result=await (address===null?bridge.useLocalServer():bridge.connectToServer(address));
      }catch{throw Error('Нет ответа от приложения. Попробуй ещё раз.');}
      if(!result?.ok)throw Error('Сервер недоступен. Проверь адрес и подключение.');
      report('Открываем сервер…');
    }catch(err){
      setError(err.message);
      report();
    }finally{
      turning=false;
      trigger?.removeAttribute('aria-busy');
      all('[data-server-go],#desktopUseLocal,#desktopConnectRemote').forEach(b=>b.disabled=false);
    }
  }
  q('#desktopServerForm').onsubmit=e=>{
    e.preventDefault();
    if(!bridge.connectToServer)return;
    void change(input.value,q('#desktopConnectRemote'));
  };
  q('#desktopUseLocal').onclick=e=>void change(null,e.currentTarget);
  async function paint(index=-1,restore='') {
    if(!bridge.getServers||!wrap.isConnected)return;
    const current=++serial;
    try{
      const data=await bridge.getServers();
      if(!wrap.isConnected||current!==serial)return;
      if(!Array.isArray(data?.servers))throw Error();
      rows=data.servers.filter(row=>typeof row?.url==='string').map(row=>({...row,local:false}));
      if(data.local)rows.unshift({local:true,active:data.local.active});
      list.innerHTML=rows.map((row,i)=>rowMarkup(row,i,bridge)).join('');
      if(index>=0 && restore)list.querySelector(`[data-row="${Math.min(index,rows.length-1)}"] ${restore}`)?.focus();
    }catch{if(current===serial)setError('Не удалось открыть список серверов.');}
  }
  list.addEventListener('click',e=>{
    const node=e.target.closest('[data-row]'),trigger=e.target.closest('button');
    if(!node||!trigger)return;
    const index=Number(node.dataset.row),row=rows[index];
    if(!row)return;
    const raw=row.url;
    if(trigger.hasAttribute('data-server-go'))return void change(row.local?null:raw,trigger);
    if(row.local||node.querySelector('form'))return;
    if(!trigger.matches('[data-server-remove],[data-server-rename]'))return;
    const rename=trigger.hasAttribute('data-server-rename');
    setError();
    const form=document.createElement('form');
    form.className='vn-host-edit';
    form.innerHTML=rename?
      `<input aria-label="Название сервера" maxlength="40" required><button type="submit">Сохранить</button>`:
      `<span>Убрать из списка? Переписка останется на сервере.</span><button type="submit" data-remove>Убрать</button>`;
    form.insertAdjacentHTML('beforeend','<button type="button" data-cancel>Отмена</button>');
    node.append(form);
    const title=form.querySelector('input');
    if(title){title.value=node.querySelector('b').textContent;title.select();}
    const cancel=()=>{form.remove();trigger.focus();};
    form.querySelector('[data-cancel]').onclick=cancel;
    form.onkeydown=ev=>{if(ev.key==='Escape'){ev.preventDefault();ev.stopPropagation();cancel();}};
    form.onsubmit=async ev=>{
      ev.preventDefault();
      if(rename&&!title.value.trim()){title.focus();return;}
      const buttons=form.querySelectorAll('button');
      buttons.forEach(b=>b.disabled=true);
      try{
        const result=await (rename?bridge.renameServer(raw,title.value.trim()):bridge.removeServer(raw));
        if(result===false||result?.ok===false)throw Error();
        await paint(index,rename?'[data-server-rename]':'[data-server-remove]');
      }catch{setError('Не удалось изменить список серверов.');}
      finally{buttons.forEach(b=>b.disabled=false);}
    };
    if(title)title.focus();else form.querySelector('[data-cancel]').focus();
  });
  async function load(){
    const [connection,config]=await Promise.allSettled([
      Promise.resolve().then(()=>bridge.getConnection?.()),
      Promise.resolve().then(()=>bridge.getSettings?.())
    ]);
    if(!wrap.isConnected)return;
    report();
    if(connection.value){
      const info=connection.value;
      const target=info.mode==='remote'?info.url:info.preferredUrl;
      if(typeof target==='string'&&!other.open&&!input.value){
        const safe=serverAddress(target);
        // The editor shows an origin only, never the invitation query.
        if(!/[?#@]/.test(safe))input.value=safe;
      }
      q('#activeDesktopServer').textContent=info.mode==='local'?'Локальное ядро':displayServer(info.url||location.origin);
      if(info.error){
        const note=q('#vnLastHost');
        note.hidden=false;
        note.textContent='Сохранённый сервер недоступен. Открыто локальное ядро. Адрес можно изменить ниже.';
      }
    }
    const panel=q('.desktop-app-preferences');
    panel.innerHTML=settings(bridge,config.value);
    const note=q('#desktopSettingsStatus');
    q('#desktopOverlay')?.addEventListener('change',e=>{
      try{localStorage.setItem('voxora-overlay',e.target.checked?'1':'0');syncGameOverlay(true);}
      catch{e.target.checked=!e.target.checked;note.textContent='Не удалось изменить оверлей.';}
    });
    let changes=0;
    for(const box of all('[data-native-switch]')){
      box.onchange=async()=>{
        const seq=++changes;
        const wanted=box.checked;
        box.disabled=true;
        note.textContent='Сохраняем…';
        try{
          await writePreference(bridge,box.dataset.nativeSwitch,wanted);
          if(seq===changes)note.textContent='Сохранено';
        }catch{
          box.checked=!wanted;
          note.textContent='Не удалось сохранить. Изменение отменено.';
        }finally{box.disabled=false;}
      };
    }
    await paint();
  }
  void load();
}

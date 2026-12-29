import {installNotices} from './legal.js';
import {SCHEMES,DESIGN_PRESETS,normalizeDesign,saveDesign} from '../design.js';
import {icon} from './icons.js';
import {escapeText as esc,paintSlider} from './controls.js';
import {portrait} from './portrait.js';
import {motionLabels,motionHints,reveal,scrolling,milliseconds,move} from './move.js';
import {UI_REVISION} from './revision.js';
import {markSvg} from '../brand.js';
import {publishedInterface} from './release-state.js';
import {segments,bindSegments,selectSegment} from './segments.js';

// Keep the original route names. Desktop shortcuts and previously saved
// sessions continue to open a valid location.
export const categories=[
  ['account','Учётная запись','profile','Личный профиль и вход на сервер'],
  ['audio','Устройства','headphones','Микрофон, наушники и проверка звука'],
  ['voice','Голос','mic','Чувствительность и обработка речи'],
  ['video','Видео','video','Качество и громкость при просмотре'],
  ['share','Трансляция','screen','Захват, качество и системный звук'],
  ['interface','Уведомления','bell','Сигналы и тихие часы'],
  ['keys','Горячие клавиши','keyboard','Управление во время разговора'],
  ['look','Внешний вид','front','Размер элементов, фон и плотность'],
  ['themes','Темы','palette','Палитра, светлая и тёмная схема'],
  ['performance','Производительность','speed','Движение интерфейса и нагрузка'],
  ['diagnostics','Сеть и связь','network','Маршрут, качество связи и диагностика'],
  ['app','Дополнительно','sliders','Запуск, активность и настройки приложения'],
  ['updates','Обновления','download','Версии клиента и сервера'],
  ['about','О программе','info','Отчёты, перенос настроек и лицензии']
];

const navGroups={account:'Личное',audio:'Голос и видео',interface:'Управление',look:'Интерфейс',diagnostics:'Система'};
const panels=Object.fromEntries(categories.map(([k,...more])=>[k,more]));
panels.room=['Комната','crown','Доступ и оформление комнаты'];
const heading=(name,hint='')=>`<div class="setting-heading"><div><b>${esc(name)}</b>${hint?`<span>${esc(hint)}</span>`:''}</div></div>`;
function section(content,token,body) {
  const s=document.createElement('section');
  s.className='settings-section '+token;s.hidden=true;
  s.innerHTML=body;content.insertBefore(s,content.querySelector('.application-about'));
  return s;
}
function swatch(preset,scheme) {
  const {surface,accent,label}=preset;
  const colors=SCHEMES[surface][scheme];
  return `<button type="button" data-look-surface="${surface}" aria-label="${label}" title="${label}">
    <span class="vn-swatch" style="--sw-canvas:${colors[0]};--sw-panel:${colors[1]};--sw-raised:${colors[2]};--sw-text:${colors[4]};--sw-mark:${accent}" aria-hidden="true">
      <i></i><i></i><i></i><i></i>
    </span>
    <span class="vn-swatch-label">${esc(label)}${icon('check')}</span></button>`;
}
export function themePicker(scheme) {
  const colors=scheme==='system'?(matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'):scheme;
  return Object.values(DESIGN_PRESETS).map(preset=>swatch(preset,colors==='light'?'light':'dark')).join('');
}

export function mountPreferences(ctx) {
  const {wrap,content,signal,state,account,openIdentity,openAccount,close,applyAppearance,
    resolvedPerformanceMode,reason,health,version,refreshBuild,toast,updateBlocked}=ctx;
  const q=s=>wrap.querySelector(s);
  const root=q('.settings-modal-v55'),nav=q('.settings-tabs'),search=q('.settings-search');
  const header=root.querySelector(':scope>header');
  const list=Array.from(nav.querySelectorAll('[data-settings-tab]'));
  wrap.classList.add('vn-preferences');
  reveal(wrap,'menu');
  reveal(root,'dialog');
  let leaving=false;
  const finishClose=()=>{leaving=true;close();};
  const leave=event=>{
    if(leaving||wrap.dataset.vnLeaving==='done')return;
    const duration=milliseconds('dialog');
    if(!duration)return;
    event.preventDefault();
    event.stopImmediatePropagation();
    wrap.dataset.vnLeaving='1';
    move(wrap,'settings-fade',[{opacity:1},{opacity:0}],{kind:'menu'});
    const job=move(root,'settings-leave',[{opacity:1,translate:'0px 0px',scale:'1'},{opacity:0,translate:'0px 8px',scale:'.985'}],{kind:'dialog',done:()=>{
      wrap.dataset.vnLeaving='done';
      finishClose();
    }});
    if(!job)finishClose();
  };
  wrap.addEventListener('keydown',event=>{if(event.key==='Escape')leave(event);},{capture:true,signal});
  wrap.addEventListener('mousedown',event=>{if(event.target===wrap)leave(event);},{capture:true,signal});
  q('#closeModal')?.addEventListener('click',leave,{capture:true,signal});
  installNotices(q('[data-vn-licenses]'),signal);
  const brand=document.createElement('div');
  brand.className='vn-settings-label';brand.innerHTML=icon('settings');
  brand.append(q('#settingsTitle'));
  nav.prepend(brand);
  const field=document.createElement('label');
  field.className='vn-settings-field';field.innerHTML=icon('search');
  search.placeholder='Поиск';
  search.setAttribute('aria-label','Поиск по настройкам');
  search.before(field);field.append(search);
  const shelf=document.createElement('div');shelf.className='vn-categories';nav.append(shelf);
  for(const button of list){
    const tab=button.dataset.settingsTab;
    if(navGroups[tab]){
      const h=document.createElement('span');h.textContent=navGroups[tab];h.className='vn-category';
      shelf.append(h);
    }
    button.title=panels[tab]?.[0]||button.textContent.trim();
    if(panels[tab])button.innerHTML=icon(panels[tab][1])+`<span>${esc(panels[tab][0])}</span>`;
    button.setAttribute('aria-controls','vnPrefContent');
    shelf.append(button);
  }
  shelf.addEventListener('click',event=>{
    if(!event.target.closest('[data-settings-tab]'))return;
    requestAnimationFrame(()=>reveal(content,'panel'));
  });
  shelf.addEventListener('keydown',event=>{
    const at=list.indexOf(event.target);if(at<0)return;
    const next={ArrowUp:at-1,ArrowDown:at+1,Home:0,End:list.length-1}[event.key];
    if(!Number.isInteger(next))return;
    event.preventDefault();event.stopPropagation();
    const item=list[(next+list.length)%list.length];
    item.focus();item.click();
  });
  content.id='vnPrefContent';
  content.setAttribute('role','region');
  content.setAttribute('aria-labelledby','vnPrefName');
  header.firstElementChild.className='vn-pref-head';
  header.firstElementChild.innerHTML='<h3 id="vnPrefName"></h3><small></small>';
  const closeBtn=q('#closeModal');closeBtn.innerHTML=icon('close');
  const reset=q('.settings-reset');closeBtn.before(reset);
  const resetButton=q('#resetSettingsSection');
  resetButton.title='Вернуть настройки раздела по умолчанию';
  resetButton.innerHTML=icon('rotate')+'<span>Сбросить</span>';
  resetButton.setAttribute('aria-label','Сбросить раздел');
  search.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&search.value){
      event.stopPropagation();event.preventDefault();
      search.value='';search.dispatchEvent(new Event('input'));return;
    }
  });
  wrap.addEventListener('keydown',event=>{
    if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='f'){
      event.preventDefault();event.stopPropagation();search.focus();search.select();
    }
  },{capture:true,signal});

  // Leave the device controls mounted. Routing tests, devicechange, PTT and
  // the native pickers all continue to operate on their original elements.
  for(const box of content.querySelectorAll('.audio-device-field')){
    const mic=!!box.querySelector('#micSelect');
    box.dataset.device=mic?'input':'output';
    box.insertAdjacentHTML('afterbegin',`<div class="vn-device-model" aria-hidden="true"><img alt="" src="/next/${mic?'microphone':'headset'}.webp" loading="lazy" decoding="async" draggable="false"></div>`);
  }
  q('.audio-heading h4').textContent='Устройства ввода и вывода';
  const transfer=q('.settings-transfer');
  if(transfer){
    const caption=transfer.querySelector('small');
    caption.textContent='Имя, аватар и настройки. Ключи входа, пароли и сессии не переносятся.';
    caption.insertAdjacentHTML('beforebegin',`<label class="vn-transfer-opt"><input type="checkbox" id="vnWithDrafts">Включить в файл черновики сообщений</label>`);
  }
  const identity=account(),title=identity?.name||state.name||'Гость';
  const idPanel=section(content,'vn-id-settings',`<div class="vn-identity-row">
    ${portrait(title,state.avatarData,'',56)}
    <div><b dir="auto">${esc(title)}</b><small>${identity?'Аккаунт на этом сервере':'Локальный профиль на этом устройстве'}</small></div>
    <button class="secondary-button" type="button" data-identity>${icon('edit')}Изменить профиль</button></div>
    ${heading(identity?'Учётная запись':'Вход в аккаунт',identity?'Карточка профиля, статус и подключение других устройств.':'Аккаунт нужен для списка друзей и личных сообщений. В голосовую комнату можно войти без него.')}
    <div class="settings-actions"><button class="primary" data-account type="button">${icon(identity?'contact':'profile')}${identity?'Профиль на сервере':'Войти или создать аккаунт'}</button>
    <button type="button" class="secondary-button" data-transfer>${icon('download')}Перенос настроек</button></div>`);
  idPanel.querySelector('[data-identity]').onclick=()=>{close();openIdentity();};
  idPanel.querySelector('[data-account]').onclick=()=>{close();openAccount();};
  idPanel.querySelector('[data-transfer]').onclick=()=>{
    q('[data-settings-tab=about]').click();
    q('.settings-transfer').scrollIntoView({block:'end',behavior:scrolling()});
    q('#exportSettings').focus({preventScroll:true});
  };

  const look=q('.look-settings');
  const modes=[['dark','Тёмная','moonStar'],['light','Светлая','sun'],['system','Системная','screen']];
  const theme=section(content,'vn-palette-settings',
    `${heading('Цветовая схема')}${segments('vnScheme','Цветовая схема',modes,state.design.mode)}
    <p class="settings-note" data-fixed-scheme hidden></p>
    ${heading('Палитра','Палитра применяется сразу. Размер текста и плотность сохраняются.')}
    <div class="vn-swatches" role="group" aria-label="Палитра"></div>
    <label class="vn-accent-choice"><span>Свой акцент</span><input id="vnAccent" type="color" value="${state.design.accent}"><output for="vnAccent"></output></label>
    <div class="settings-actions"><button type="button" data-default-accent class="secondary-button">${icon('rotate')}Акцент палитры</button>
    <button type="button" class="secondary-button" data-open-studio>${icon('palette')}Фон, импорт и экспорт темы</button></div>`);
  const setDesign=patch=>{
    const next=normalizeDesign({...state.design,...patch});
    try{saveDesign(next);}
    catch{toast('Не удалось сохранить оформление. Проверь доступ к хранилищу.','warn');return false;}
    state.design=next;applyAppearance();return true;
  };
  const current=()=>Object.values(DESIGN_PRESETS).find(p=>p.surface===state.design.surface);
  const paintTheme=(rebuild=false)=>{
    const design=state.design;
    const key=design.surface;
    const box=q('.vn-swatches');
    if(rebuild||!box.firstChild)box.innerHTML=themePicker(design.mode);
    for(const button of box.children)button.setAttribute('aria-pressed',String(button.dataset.lookSurface===key));
    const fixed=key==='terminal'||key==='olive';
    const isDarkOnly=SCHEMES[key].dark.every((value,i)=>SCHEMES[key].light[i]===value);
    const p=q('[data-fixed-scheme]');
    p.hidden=!fixed&&!isDarkOnly;
    p.textContent=[isDarkOnly?'У этой палитры только тёмная схема.':'',fixed?'Тема использует свой фиксированный акцент.':''].filter(Boolean).join(' ');
    q('.vn-accent-choice').hidden=q('[data-default-accent]').hidden=fixed;
    q('#vnAccent').value=design.accent;
    q('[for=vnAccent]').value=design.accent.toUpperCase();
  };
  bindSegments(q('#vnScheme'),key=>{
    if(!setDesign({mode:key})){selectSegment(q('#vnScheme'),state.design.mode);return;}
    paintTheme(true);
  });
  q('.vn-swatches').addEventListener('click',event=>{
    const key=event.target.closest('[data-look-surface]')?.dataset.lookSurface;
    if(!key||key===state.design.surface)return;
    const preset=Object.values(DESIGN_PRESETS).find(p=>p.surface===key);
    if(!preset)return;
    const fresh=state.design.accent===current()?.accent;
    if(setDesign({surface:key,...(fresh?{accent:preset.accent}:{})}))paintTheme();
  });
  q('#vnAccent').onchange=event=>{setDesign({accent:event.target.value});paintTheme();};
  q('[data-default-accent]').onclick=()=>{setDesign({accent:current().accent});paintTheme();};
  q('[data-open-studio]').onclick=()=>q('#settingsOpenLook').click();

  const perf=section(content,'vn-perf-settings',
    `${heading('Движение интерфейса')}<div class="vn-motion-grid" role="group" aria-label="Режим анимации">
    ${Object.keys(motionLabels).map((key,i)=>`<button type="button" data-speed="${key}" aria-pressed="false" aria-label="${motionLabels[key]} • ${['Full','Balanced','Minimal','Disabled'][i]}">
    <span aria-hidden="true" class="vn-motion-icon">${icon(['waves','activity','minus','xCircle'][i])}</span>
    <b>${motionLabels[key]}</b><small>${motionHints[key]}</small></button>`).join('')}</div>
    <p class="settings-note" data-override role="status"></p>
    ${heading('Графика при звонке','Экономный режим также ограничивает движение интерфейса.')}
    <div class="vn-performance"></div><p class="settings-note" data-reason></p>`);
  const replacePerf=perf.querySelector('.vn-performance');
  for(const sel of ['[for=lookPerformance]','#lookPerformance','[data-usage]']){
    const node=look.querySelector(sel);if(node)replacePerf.append(node);
  }
  const paintPerf=()=>{
    const choice=state.design.motionMode,effective=document.documentElement.dataset.motionEffective;
    for(const b of perf.querySelectorAll('[data-speed]'))b.setAttribute('aria-pressed',String(b.dataset.speed===choice));
    q('[data-override]').textContent=choice===effective?'':
      (effective==='disabled'?'Система ограничивает движение. Выбранный режим сохранён.':'Экономный режим ограничил движение до минимума.');
    q('[data-override]').hidden=choice===effective;
    const fx=resolvedPerformanceMode();
    q('[data-reason]').textContent='Сейчас '+({eco:'экономный режим',balanced:'баланс',full:'максимум'})[fx]+' · '+reason();
  };
  for(const button of perf.querySelectorAll('[data-speed]')){
    button.onclick=()=>{
      const mode=button.dataset.speed;
      if(setDesign({motionMode:mode,motion:mode!=='disabled'}))paintPerf();
    };
  }
  q('#lookPerformance').addEventListener('change',paintPerf);
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',paintPerf,{signal});
  const shape=document.createElement('div');shape.className='vn-shape';
  shape.innerHTML=`<label class="setting-label" for="vnDensity">Плотность</label>
    <select id="vnDensity"><option value="comfortable">Свободная</option><option value="balanced">Обычная</option><option value="dense">Компактная</option></select>
    <label class="vn-pref-range" for="vnTypeScale">Размер текста<output for="vnTypeScale"></output>
      <input type="range" id="vnTypeScale" min="12" max="18" value="${state.design.textSize}"></label>`;
  look.querySelector('.setting-heading').after(shape);
  q('#vnDensity').value=state.design.density;
  q('#vnDensity').onchange=e=>setDesign({density:e.target.value});
  q('[for=vnTypeScale] output').value=state.design.textSize+' px';
  q('#vnTypeScale').oninput=e=>{q('[for=vnTypeScale] output').value=e.target.value+' px';};
  q('#vnTypeScale').onchange=e=>setDesign({textSize:Number(e.target.value)});
  paintSlider(q('#vnTypeScale'));
  const slot=document.documentElement.dataset.nextSlot;
  const web=section(content,'vn-updates',
    `<div class="vn-update-title">${markSvg({size:52})}<div><b>VEYNELO NEXT</b>
      <span>${esc(location.host)}</span></div></div>
    <dl><div><dt>Текущий интерфейс</dt><dd>${esc(UI_REVISION)}</dd></div>
    <div data-online-row${slot?'':' hidden'}><dt>Интерфейс на сервере</dt><dd data-online-version>Ещё не проверен</dd></div>
    <div><dt>Сервер</dt><dd data-server-version></dd></div>
    <div><dt>Протокол связи</dt><dd data-server-protocol></dd></div></dl>
    <p data-build-status role="status"></p>
    <div class="settings-actions"><button type="button" id="vnCheck" class="secondary-button">${icon('rotate')}Проверить версии</button>
    <button type="button" class="secondary-button" id="vnReleaseNotes">${icon('orbit')}Что нового</button>
    <button type="button" id="vnRefresh" class="primary" hidden>${icon('download')}Обновить интерфейс</button></div>
    <p class="settings-note" data-reopen-client>Если окно ещё показывает прежний клиент, выйди из разговора, закрой это окно и открой VEYNELO снова. Так пропадут паузы голоса старой версии.</p>
    <p class="settings-note" data-in-call>Во время разговора обновление отложено. VEYNELO дождётся выхода из комнаты и завершения работы с сообщениями. После этого закрой и снова открой окно, если голос ещё идёт со старого клиента.</p>`);
  const updater=q('[data-app-updates-panel]');
  if(updater)web.append(updater);
  let published=null,checked=false;
  const buildStatus=()=>{
    const compatible=state.healthOk && state.serverVersion===version && state.serverProtocol===2;
    const different=published?.state==='changed'||published?.state==='restored';
    const available=state.healthOk&&(state.versionMismatch || compatible&&different);
    const status=q('[data-build-status]');
    q('[data-server-version]').textContent=state.healthOk&&state.serverVersion||'Нет данных';
    q('[data-server-protocol]').textContent=state.healthOk&&state.serverProtocol||'Нет данных';
    q('[data-online-version]').textContent=published?.version||(checked?'Нет данных':'Ещё не проверен');
    let tone='idle',text='Сервер поддерживает эту версию клиента.';
    if(!state.healthOk){tone='error';text='Сервер не ответил. Проверь подключение и повтори попытку.';}
    else if(available){
      tone='available';
      text=published?.state==='restored'?'На сервере восстановлен исходный интерфейс 17.0.41.':
        published?.state==='changed'&&published?.version===UI_REVISION?'На сервере другая сборка с тем же номером.':
        'На сервере доступна другая версия интерфейса.';
    }else if(!compatible){tone='error';text='Версия сервера или протокол отличаются. Проверь совместимость перед обновлением.';}
    else if(published?.state==='unknown'){
      tone='error';text='Сервер на связи. Проверить выпуск интерфейса не удалось. Повтори попытку позже.';
    }else if(checked){
      tone='good';text=slot?'Проверено. Установлен текущий интерфейс сервера.':'Проверено. Сервер и протокол совместимы с этой сборкой.';
    }
    status.dataset.tone=tone;
    status.textContent=text;
    q('#vnRefresh').hidden=!available;
    q('[data-in-call]').hidden=!updateBlocked();
  };
  q('#vnCheck').onclick=async event=>{
    const button=event.currentTarget;
    button.disabled=true;button.setAttribute('aria-busy','true');
    q('#vnRefresh').hidden=true;
    const status=q('[data-build-status]');
    status.dataset.tone='pending';
    status.textContent='Проверяем версии…';
    try{
      const [,result]=await Promise.all([health(),slot?publishedInterface({slot,version:UI_REVISION,signal}):null]);
      if(signal.aborted)return;
      checked=true;
      published=result;
      buildStatus();
    }finally{button.disabled=false;button.removeAttribute('aria-busy');}
  };
  q('#vnReleaseNotes').onclick=()=>q('#aboutWhatsNew').click();
  q('#vnRefresh').onclick=()=>{close();refreshBuild();};
  let previous='';
  function change(tab){
    const active=list.find(b=>b.dataset.settingsTab===tab);
    if(!active)return;
    root.dataset.current=tab;
    const [title,,hint]=panels[tab]||[active.textContent,'',''];
    q('#vnPrefName').textContent=title;
    q('.vn-pref-head small').textContent=hint;
    for(const item of list) {
      if(item===active)item.setAttribute('aria-current','page');
      else item.removeAttribute('aria-current');
    }
    if(tab==='updates')buildStatus();
    if(tab==='performance')paintPerf();
    if(tab==='themes')paintTheme();
    if(tab!=='search'&&previous!==tab&&previous)reveal(content,'panel','right');
    if(!active.hidden)active.scrollIntoView({block:'nearest',behavior:'instant'});
    previous=tab;
  }
  function searchMode(term){
    root.dataset.current='search';
    q('#vnPrefName').textContent='Поиск';
    q('.vn-pref-head small').textContent=`Результаты для «${term}»`;
    if(!q('.vn-swatches').firstChild)paintTheme();
    paintPerf();buildStatus();
  }
  return {change,searchMode};
}

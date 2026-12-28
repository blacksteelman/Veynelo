import {escapeText as esc} from './controls.js';
import {icon} from './icons.js';
import {scrolling} from './move.js';

export const shortcuts=[
  ['audio','#micSelect','Микрофон','устройства ввода запись звук голос'],
  ['audio','#outputSelect','Наушники и колонки','устройство вывода динамики аудио звук'],
  ['audio','#inputVoiceLevel','Громкость микрофона','усиление вход свой голос'],
  ['audio','#outputVoiceLevel','Громкость собеседников','динамики наушники выход звук'],
  ['audio','#testInput','Проверить микрофон','тест слышно голос уровень'],
  ['audio','#checkStereo','Проверка стерео','левый правый динамик наушники каналы звук'],
  ['audio','#testOutput','Проверить звук','тест наушники колонки динамики'],
  ['audio','.mic-comparison','Сравнить обработку голоса','микрофон сравнение запись шум шумоподавление RNNoise'],
  ['audio','#audioQualitySelect','Качество звука','битрейт opus кодек голос'],
  ['audio','#latencyModeSelect','Задержка звука','задержка буфер jitter buffer игры'],
  ['audio','#connectionModeSelect','Режим соединения','turn stun прямой сервер'],
  ['voice','#vnVoiceListen','Входить слушателем','без микрофона вход разрешение не подключать слушатель'],
  ['voice','.noise-level','Шумоподавление','микрофон шум подавление RNNoise фильтр'],
  ['voice','#echoToggle','Подавление эха','эхоподавление звук микрофон AEC'],
  ['voice','#gainToggle','Автоматическая громкость микрофона','AGC микрофон усиление'],
  ['voice','#circleStereoToggle','Стерео в Круге','наушники слева справа направление панорама баланс пространственный звук'],
  ['voice','#levelPeersToggle','Выравнивать громкость собеседников','тихие громкие уровень звук'],
  ['voice','#autoSensitivityToggle','Чувствительность микрофона','порог активация голос VAD'],
  ['keys','#ptt','Говорить по нажатию','рация ptt push to talk пуш кнопка пробел голос микрофон'],
  ['share','#shareQualityDefault','Качество трансляции','разрешение демонстрация экрана fps видео'],
  ['app','#settingsOpenMusic','Музыкальная активность','spotify музыка спотифай'],
  ['app','#settingsOpenActivity','Игровая активность','игры статус'],
  ['account','[data-identity]','Профиль и аватар','имя фото рамка ник аватарка'],
  ['account','[data-account]','Аккаунт на сервере','вход авторизация пароль учётная запись друзья'],
  ['about','#exportSettings','Экспорт настроек','резервная копия файл json сохранить перенос'],
  ['about','#importSettings','Импорт настроек','восстановление загрузить файл json перенос'],
  ['updates','#vnCheck','Проверка обновлений','версия автообновление загрузка клиента сервера установка'],
  ['themes','#vnScheme','Цветовая схема','темы оформление тёмная светлая как в системе'],
  ['themes','.vn-swatches','Палитра и акцент','настройки оформления темы цвет фона VEYNELO'],
  ['themes','[data-open-studio]','Фон и редактор темы','оформление скругление атмосфера импорт экспорт темы'],
  ['look','#vnDensity','Плотность интерфейса','компактный режим'],
  ['look','#vnTypeScale','Размер текста','масштаб экран шрифт'],
  ['performance','.vn-motion-grid','Анимации интерфейса','движение плавность отключить эффекты full balanced minimal disabled'],
  ['performance','#lookPerformance','Производительность','нагрузка экономный графика игры fps процессор память']
];
const words=text=>String(text||'').toLocaleLowerCase('ru').replaceAll('ё','е').match(/[\p{L}\p{N}]+/gu)||[];
export function rankPreference(query,title,context) {
  const terms=words(query).slice(0,12);
  if(!terms.length)return -1;
  const main=words(title),extra=words(context);
  let score=0;
  for (const term of terms){
    const stem=/^настро(ек|йк)/.test(term)?'настро':term.length>=5?term.replace(/(?:ами|ями|ого|ая|ой|ые|ть|ов|[аеоиуьяы])$/,''):term;
    const hit=word=>word.startsWith(stem);
    if(main.includes(term))score+=32;
    else if(main.some(hit))score+=20;
    else if(extra.includes(term))score+=11;
    else if(extra.some(hit))score+=6;
    else return -1;
  }
  return score;
}

export function settingsFinder({wrap,content,preferences,groups,select,canReset,openDesktop,signal}) {
  const doc=wrap.ownerDocument,input=wrap.querySelector('.settings-search');
  const result=doc.createElement('div');result.className='vn-found';result.hidden=true;
  const status=doc.createElement('p');status.className='settings-search-feedback';status.setAttribute('role','status');
  content.prepend(status,result);
  const buttons=[...wrap.querySelectorAll('[data-settings-tab]')];
  const tabs=new Map(buttons.map(b=>[b.dataset.settingsTab,b]));
  const tabName=id=>tabs.get(id)?.textContent.trim()||'';
  const current=()=>buttons.find(b=>b.classList.contains('active'))?.dataset.settingsTab||'audio';
  const clear=()=>{
    input.value='';status.textContent='';result.hidden=true;result.replaceChildren();
    for(const old of wrap.querySelectorAll('.vn-match'))old.classList.remove('vn-match');
  };
  const go=(id,target)=>{
    clear();
    tabs.get(id)?.click();
    const node=typeof target==='string'?wrap.querySelector(target):target;
    if(!node?.isConnected)return;
    const details=node.closest('details');
    if(details&&!details.open)details.open=true;
    const focus=node.matches('input,select,button,textarea,summary')?node:
      node.querySelector('[role=radio][aria-checked=true]:not([disabled]),[aria-selected=true]:not([disabled])')||
      node.querySelector('button:not([disabled]),select,input:not([disabled])');
    const box=node.closest('.toggle-row,.audio-device-field,label')||node;
    box.classList.add('vn-match');
    box.scrollIntoView({behavior:scrolling(),block:'center'});
    focus?.focus({preventScroll:true});
    setTimeout(()=>box.classList.remove('vn-match'),1500);
  };
  for(const b of buttons)b.addEventListener('click',clear,{signal});
  let index=null;
  const build=()=>{
    const list=[],seen=new Set();
    const add=(id,node,title,hint='',priority=0,run)=>{
      const label=String(title||'').trim().replace(/\s+/g,' ');
      if(!tabs.has(id)||!label||!node||seen.has(node))return;
      seen.add(node);
      list.push({id,title:label,hint,run:run||(()=>go(id,node)),priority});
    };
    for (const [tab,selector,title,aliases] of shortcuts) {
      const el=wrap.querySelector(selector);
      if(el)add(tab,el,title,aliases+' '+tabName(tab),5);
    }
    for(const [id,button] of tabs){
      const name=tabName(id);
      add(id,button,name,'',2,()=>go(id,'#vnPrefName'));
    }
    const lenses='.toggle-row,.setting-label,.settings-actions button,.setting-heading,.settings-keys button,summary,[data-look-surface]';
    for (const section of content.querySelectorAll('.settings-section')){
      const id=Object.keys(groups).find(k=>section.matches(groups[k]));
      if(!id)continue;
      for(const row of section.querySelectorAll(lenses)){
        if(row.hidden)continue;
        const field=row.control||row.querySelector('input,select');
        if(field&&seen.has(field))continue;
        const title=row.getAttribute('aria-label')||row.querySelector('b')?.textContent||row.textContent;
        add(id,field||row,title?.slice(0,72),row.textContent.slice(0,190));
      }
    }
    if(openDesktop)add('app',openDesktop,'Приложение и сервер','адрес сервер подключение трей автозапуск запуск windows сворачивать',4,openDesktop);
    return list;
  };
  input.addEventListener('input',()=>{
    const term=input.value.trim().slice(0,120);
    if(term.length<2){
      status.textContent='';result.hidden=true;result.replaceChildren();
      select(current());return;
    }
    preferences.searchMode(term);
    if(!index)index=build();
    const rows=index.map(entry=>({...entry,score:rankPreference(term,entry.title,entry.hint)}))
      .filter(entry=>entry.score>=0).sort((a,b)=>b.score+b.priority-a.score-a.priority);
    if(/^сброс/i.test(term)){
      const id=canReset(current())?current():'audio';
      rows.unshift({title:'Сбросить раздел',id,run:()=>go(id,'#resetSettingsSection')});
    }
    for(const section of content.querySelectorAll('.settings-section'))section.hidden=true;
    wrap.querySelector('.settings-reset').hidden=true;
    result.hidden=rows.length===0;
    result.replaceChildren();
    for(const entry of rows){
      const button=doc.createElement('button');button.type='button';
      button.innerHTML=`${tabs.get(entry.id).querySelector('svg')?.outerHTML||icon('settings')}<span>${esc(entry.title)}<small>${esc(tabName(entry.id))}</small></span>${icon('chevronRight')}`;
      button.onclick=entry.run;result.append(button);
    }
    status.textContent=rows.length?`Найдено настроек · ${rows.length}`:'Нет совпадений. Попробуй «микрофон», «клавиши» или «уведомления».';
    content.scrollTop=0;
  },{signal});
  const keyboard=event=>{
    if(result.hidden)return;
    const index=Array.from(result.children).indexOf(doc.activeElement);
    const next={ArrowUp:index-1,ArrowDown:index+1,Home:0,End:result.children.length-1}[event.key];
    if(event.key==='Enter'&&event.target===input)result.firstElementChild?.click();
    else if(event.key==='Escape'&&result.contains(event.target)){
      clear();select(current());input.focus();
    } else if(Number.isInteger(next)){
      const n=result.children.length;
      if(index<0&&['Home','End'].includes(event.key))return;
      const to=index<0&&event.key==='ArrowUp'?n-1:(next+n)%n;
      result.children[to]?.focus();
    } else return;
    event.preventDefault();event.stopPropagation();
  };
  input.addEventListener('keydown',keyboard,{signal});
  result.addEventListener('keydown',keyboard,{signal});
  return go;
}

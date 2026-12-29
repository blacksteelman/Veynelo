import {studioControl} from './console.js';
import {icon} from './icons.js';
import {action,disclosure,isExpanded,escapeText as esc} from './controls.js';
import {landscape} from './landscape.js';
import {studioBrand,roomTile} from '../brand.js';
import {watchLobbyScene} from './lobby-scene.js';
import {milliseconds,reveal} from './move.js';
watchLobbyScene();
watchLobbyNav();
document.addEventListener('click',event=>{
  if(event.target.closest?.('#classicNavToggle')){
    requestAnimationFrame(()=>{
      const toggle=document.querySelector('#classicNavToggle');
      if(toggle)toggle.innerHTML=icon(document.documentElement.classList.contains('vx-classic-nav-open')?'close':'menu');
    });
  }
  if(!event.target.closest?.('.classic-lobby .directory-filters button'))return;
  requestAnimationFrame(()=>reveal(document.querySelector('.classic-lobby #serverRoomDirectory'),'panel'));
});
function watchLobbyNav(){
  const root=document.documentElement;
  let open=root.classList.contains('vx-classic-nav-open');
  let timer=0;
  const paint=now=>{
    const toggle=document.querySelector('#classicNavToggle');
    if(toggle)toggle.innerHTML=icon(now?'close':'menu');
  };
  paint(open);
  new MutationObserver(()=>{
    const now=root.classList.contains('vx-classic-nav-open');
    if(now===open)return;
    const was=open;
    open=now;
    paint(now);
    if(now){
      if(root.classList.contains('vn-nav-leaving'))root.classList.remove('vn-nav-leaving');
      clearTimeout(timer);
      return;
    }
    if(!was||!matchMedia('(max-width:900px)').matches)return;
    const duration=milliseconds('panel');
    if(!duration)return;
    if(!root.classList.contains('vn-nav-leaving'))root.classList.add('vn-nav-leaving');
    clearTimeout(timer);
    timer=setTimeout(()=>{if(root.classList.contains('vn-nav-leaving'))root.classList.remove('vn-nav-leaving');},duration);
  }).observe(root,{attributes:true,attributeFilter:['class']});
}

export function serverLabel(state,local) {
  const copy=window.voxoraDesktop?.desktop
    ?(local?'Локальное ядро':esc(location.host))
    :state.healthOk?'Сервер доступен':state.healthChecked?'Нет связи':'Подключение…';
  return `<i class="${state.healthOk?'ready':state.healthChecked?'failed':'pending'}"></i><span>${copy}</span>`;
}
export function homeHeader(state,{local,presenceCollapsed}) {
  return `<header class="v55-topbar">
    <button id="classicNavToggle" class="secondary-button classic-nav-toggle" type="button" aria-label="Меню и друзья" aria-controls="vnLobbyNav" aria-expanded="false">${icon('menu')}</button>
    <button id="lobbyConnectNav" class="v55-brand" aria-label="VEYNELO — к списку комнат">${studioBrand({badge:window.voxoraDesktop?.desktop?'Desktop':''})}</button>
    <div class="lobby-utility-group" aria-label="Инструменты сервера и профиля">
      <button id="lobbyMusic" type="button" aria-label="Музыка" title="Музыка">${icon('music')}<span>Музыка</span></button>
      <button id="lobbyOwner" type="button" aria-label="Мой сервер" title="Мой сервер">${icon('crown')}<span>Мой сервер</span></button>
    </div>
    <button id="vnFind" type="button" class="vn-find" aria-label="Быстрый поиск и команды" aria-keyshortcuts="Control+k Meta+k">${icon('search')}<span>Поиск и команды</span><kbd>Ctrl K</kbd></button>
    <div class="v55-top-actions">
      ${state.installPrompt?`<button id="installApp" aria-label="Установить приложение" title="Установить приложение">${icon('download')}<span>Установить приложение</span></button>`:''}
      <button id="lobbyHow" aria-label="Справка" title="Справка">${icon('help')}<span>Справка</span></button>
      <button id="lobbyServer" class="v55-health" title="Подключение к серверу">${serverLabel(state,local)}</button>
      ${studioControl()}
      <button id="lobbyPresenceToggle" class="secondary-button" type="button" aria-pressed="${!presenceCollapsed}" aria-label="Показать или скрыть статусы на сервере" title="Кто в сети на сервере">${icon('users')}</button>
    </div>
  </header>`;
}

export function homeNav({recent,label,name,online,avatar}) {
  return `<aside class="v55-sidebar" id="vnLobbyNav" aria-label="Навигация">
    <div class="vn-nav-scroll">
      <nav aria-label="Комнаты">
        <button type="button" data-vn-unfold-nav aria-label="Развернуть навигацию" title="Развернуть навигацию">${icon('panel')}</button>
        <button class="active" id="vnGoHome" type="button" aria-current="page" aria-label="Комнаты">${icon('waves')}<b>Комнаты</b></button>
        ${recent.length?`<div class="channels-head">${disclosure('recent','Недавние')}</div>
          <div class="vn-folding${!isExpanded('recent')?' is-folded':''}" id="vn-block-recent" ${!isExpanded('recent')?'inert':''}><div>
          ${recent.map(room=>`<button type="button" data-recent-room="${esc(room)}" title="${esc(label(room))}">
            <span class="inline-room-tile">${roomTile({id:room,title:label(room)},{size:'s'})}</span><b>${esc(label(room))}</b>
          </button>`).join('')}</div></div>`:''}
      </nav>
      <div class="channels-nav" data-channels-nav></div>
      <div class="channels-nav friends-nav" data-friends-nav></div>
      <div class="v55-sidebar-links">
        ${[['lobbyQuickSetup','mic','Проверить звук'],['lobbySounds','music','Саундборд'],['lobbyP2P','pulse','Качество связи'],['lobbyServerRail','server','Сервер']].map(([id,glyph,text])=>`<button type="button" id="${id}" aria-label="${text}" title="${text}">${icon(glyph)}<span>${text}</span></button>`).join('')}
      </div>
    </div>
    <footer class="v55-sidebar-profile">
      <button id="lobbySidebarProfile" type="button" title="${esc(name || 'Настроить профиль и аватар')}">
        ${avatar}<div><b>${esc(name || 'Профиль')}</b><small data-online="${online}">${online?'В сети':'Не в сети'}</small></div>
      </button>
      ${action('lobbySettings','Настройки','settings',{compact:true,hint:'Настройки'})}
    </footer>
  </aside>`;
}

export function homeIntro({notice,online,lastRoom,lastName}) {
  return `<div class="v55-connect-copy">
    ${notice?`<p class="server-notice" role="note"><b>Объявление</b><span>${esc(notice)}</span></p>`:''}
    <div class="lobby-header-main">
      <div class="vn-horizon-print">${landscape('vn-print')}<img alt="" src="/next/headset.webp" width="720" height="720" decoding="async"></div>
      <button type="button" id="vnHeadset" aria-label="Проверить левый и правый каналы" title="Проверка стерео" aria-haspopup="dialog">
        <span>${icon('headphones')} Стерео</span>
      </button>
      <div class="lobby-intro">
        <h1><span class="lobby-greet">Голосовые комнаты</span></h1>
        <p class="lobby-status-line" data-lobby-status role="status">${online?'Сервер на связи':'Подключение к серверу…'}</p>
      </div>
      <div class="lobby-primary-actions"><div class="lobby-primary-group">
        <button id="newRoomRail" type="button">${icon('plus')}Создать комнату</button>
        <button id="lobbyJoinByAddress" type="button">${icon('link')}Войти по ссылке</button>
      </div></div>
    </div>
    ${lastRoom?`<button type="button" class="lobby-return" data-recent-room="${esc(lastRoom)}" title="${esc('Вернуться в ' + lastName)}">${roomTile({id:lastRoom,title:lastName},{size:'s'})}<span>Вернуться в <b>${esc(lastName)}</b></span>${icon('arrow')}</button>`:''}
  </div>`;
}

// The callbacks on links are bound by channels, schedule and friends after this
// step. Friend account actions remain reachable even with all groups folded.
export function groupNavigation(nav) {
  for(const head of nav.querySelectorAll(':scope > .channels-head')) {
    const title=head.querySelector(':scope > span:first-child');
    if(!title)continue;
    const key=head.matches('.schedule-head')?'schedule':head.matches('.friends-groups-head')?'groups':nav.matches('.friends-nav')?'friends':'channels';
    const block=document.createElement('div'), inside=document.createElement('div');
    block.id='vn-block-'+key;
    block.className='vn-folding';
    block.inert=!isExpanded(key);
    block.classList.toggle('is-folded',block.inert);
    while(head.nextElementSibling&&!head.nextElementSibling.matches('.channels-head,.friends-me'))inside.append(head.nextElementSibling);
    const count=inside.querySelectorAll('.is-unread,.friend-request').length;
    title.outerHTML=disclosure(key,title.textContent.trim());
    if(count)head.firstElementChild.insertAdjacentHTML('beforeend',`<b class="vn-mini-count" aria-label="Непрочитанные">${count}</b>`);
    block.append(inside);
    head.after(block);
  }
}

// Preserve each button and its listener when the same window is resized.
let small;
export function placeUtilities() {
  if (!small) {
    small=matchMedia('(max-width:760px)');
    small.addEventListener('change',placeUtilities);
  }
  const host=document.querySelector('.lobby-utility-group');
  const links=document.querySelector('.v55-sidebar-links');
  const end=document.querySelector('#lobbyPresenceToggle');
  if (!host||!links||!end)return;
  const byId=id=>document.getElementById(id);
  if (small.matches) {
    for(const id of ['lobbyOwner','lobbyMusic','lobbyHow','installApp']) {
      const button=byId(id);
      if(button)links.prepend(button);
    }
  } else {
    host.append(byId('lobbyMusic'),byId('lobbyOwner'));
    byId('lobbyServer').before(byId('lobbyHow'));
    const install=byId('installApp');
    if(install)byId('lobbyHow').before(install);
  }
}

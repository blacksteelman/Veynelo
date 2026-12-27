import {icon} from './icons.js';
import {escapeText as esc} from './controls.js';
import {bindSegments,segments} from './segments.js';
import {roomChoices} from './room.js';
import {beforeMove,afterMove,reveal} from './move.js';

export const listenKey='veynelo-listen-first';

export function readListening(storage){
  try{return (storage??globalThis.localStorage)?.getItem(listenKey)==='1';}catch{return false;}
}
export function saveListening(value,storage) {
  try {
    const prefs=storage??globalThis.localStorage;
    if(value)prefs.setItem(listenKey,'1');
    else prefs.removeItem(listenKey);
    return true;
  }catch{return false;}
}

export function listeningControl(id,value) {
  return `<button type="button" id="${id}" class="vn-switch vn-first-listen" role="switch" aria-checked="${!!value}"
    data-listen-first aria-labelledby="${id}Title" aria-describedby="${id}Text">
    <span><b id="${id}Title">Входить слушателем</b>
      <small id="${id}Text">Не подключать микрофон до твоего нажатия.</small></span>
    <i aria-hidden="true"></i></button>`;
}

export function bindListening(root,state,changed) {
  for (const button of root.querySelectorAll('[data-listen-first]')) {
    button.onclick=()=>changed(!state.listenFirst);
  }
}

export function reflectListening(state,root=document) {
  for (const button of root.querySelectorAll('[data-listen-first]')){
    button.setAttribute('aria-checked',String(state.listenFirst));
  }
  for (const badge of root.querySelectorAll('[data-ready-listening]'))badge.hidden=!state.listenFirst;
}

const guides={
  field:'Подтяни собеседника к центру, чтобы слышать его громче.',
  grid:'У каждого участника своя плитка с регулятором громкости.',
  stage:'Говорящий становится крупнее. Можно закрепить собеседника.',
  compact:'Узкие строки оставляют больше места для открытого чата.'
};

// An actual preference editor. No dummy members, level meters or presence
// indicators. The thumbnail and crop come from the current local profile.
export function mountBeforeRoom(root,{state,avatar,onLayout,onProfile,onListen}) {
  const name=state.name.trim()||'Твой профиль';
  const current=Object.hasOwn(guides,state.roomView)?state.roomView:'field';
  root.innerHTML=`<div class="vn-before-layout" data-preview="${current}">
    <div class="vn-before-art">
      <div class="vn-before-scene" aria-hidden="true"><span></span></div>
      <div class="vn-before-person">
        <button type="button" class="vn-before-face" aria-label="Изменить профиль и аватар" title="Изменить профиль и аватар">
          ${avatar()}
          <i data-ready-listening ${state.listenFirst?'':'hidden'}>${icon('headphones')}</i>
        </button>
        <button type="button" class="vn-before-name" title="${esc(name)}" aria-label="${esc('Профиль · '+name)}">
          <b dir="auto">${esc(name)}</b>${icon('edit')}
        </button>
      </div>
    </div>
    <div class="vn-before-copy">
      <h2 id="vnStart">Перед входом</h2>
      <div class="vn-before-options">
        <h3>Вид новой комнаты</h3>
        ${segments('vnFirstView','Вид новой комнаты',roomChoices,current)}
        <p data-view-guide aria-live="polite">${guides[current]}</p>
      </div>
      ${listeningControl('vnBeforeListen',state.listenFirst)}
    </div>
  </div>`;
  bindListening(root,state,onListen);
  const preview=root.querySelector('[data-preview]');
  const face=root.querySelector('.vn-before-face');
  const caption=root.querySelector('.vn-before-name');
  const choices=root.querySelector('#vnFirstView');
  face.onclick=caption.onclick=onProfile;
  bindSegments(choices,value=>{
    if(!Object.hasOwn(guides,value))return;
    const elements=[face,caption];
    const was=beforeMove(elements);
    onLayout(value);
    preview.dataset.preview=value;
    root.querySelector('[data-view-guide]').textContent=guides[value];
    afterMove(was,elements);
    reveal(preview.querySelector('.vn-before-scene'),'panel');
  });
}

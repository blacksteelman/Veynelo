import {connectDials,dialControl,reflectDial} from './dials.js';
import {action,escapeText as esc,meter,setMeter,paintSlider} from './controls.js';
import {icon} from './icons.js';
import {portrait} from './portrait.js';
import {localVoiceStatus} from './room.js';

const label=(node,text)=>{if(node&&node.textContent!==text)node.textContent=text;};
const write=(node,key,val)=>{if(node&&node.getAttribute(key)!==String(val))node.setAttribute(key,String(val));};
const gain=(value,max)=>Math.min(max,Math.max(max===100?1:0,Math.round(Number(value)||0)));

function buttonSwitch(id,title,glyph,pressed,detail='') {
  return `<button type="button" class="vn-switch" id="${id}" role="switch" aria-checked="${!!pressed}">
    ${icon(glyph)}<span>${esc(title)}${detail}</span><i aria-hidden="true"></i></button>`;
}

export function studioControl() {
  return `<button id="vnMixButton" type="button" class="vn-button vn-icon" aria-label="Пульт звука" aria-controls="vnMix" aria-expanded="false" title="Пульт звука">${icon('sliders')}</button>`;
}

export function studioMarkup(room) {
  return `<button id="vnMixDismiss" aria-label="Закрыть пульт" tabindex="-1" type="button" hidden></button>
  <aside id="vnMix" class="vn-mixer" aria-label="Пульт звука" hidden>
    <header><h2>Пульт звука</h2>${action('vnMixClose','Скрыть пульт','close',{compact:true})}</header>
    <div class="vn-console">
      ${room?`<section class="vn-console-people">
        <h3>В комнате <span data-vn-mix-size></span></h3>
        <div class="vn-console-users"></div>
        <button data-vn-hear-all type="button" class="vn-button" hidden>${icon('headphones')}Слушать всех</button>
      </section>`:
      `<section class="vn-console-check">
        <div class="vn-instrument">
          <div class="vn-grid-print" aria-hidden="true"></div>
          <div class="vn-needle" aria-hidden="true"><i></i></div>
          <button id="vnListen" type="button" class="vn-dial" aria-label="Послушать свой микрофон" aria-haspopup="dialog">
            <i class="vn-dial-face"></i><i class="vn-dial-rim"></i>${icon('mic')}
          </button>
        </div>
        <button id="vnListenLabel" type="button" class="vn-button" aria-haspopup="dialog">Проверить микрофон ${icon('arrow')}</button>
        <p>Услышь свой голос после обработки</p>
      </section>`}
      <section class="vn-console-levels"><h3>Уровни<button class="vn-button vn-icon" aria-label="Линейные регуляторы" data-dial-mode type="button"></button></h3>
        ${dialControl('vnInput','Мой голос','mic','Микрофон')}
        ${room?meter('Уровень сигнала микрофона','vnInputMeter'):''}
        ${dialControl('vnOutput','Приём','headphones','Голоса участников')}
      </section>
      <section class="vn-console-options"><h3>Звук в комнате</h3>
        ${buttonSwitch('vnHold','По нажатию','keyboard',false,'<kbd></kbd>')}
        ${buttonSwitch('vnNoise','Подавление шума','waves',false)}
        ${room?buttonSwitch('vnStereo','Стерео в Круге','headphones',false):''}
        <p class="vn-error-text" role="alert" hidden></p>
      </section>
      <section class="vn-console-route">
        <button id="vnMixHealth" type="button" aria-label="Диагностика связи">
          ${icon('signal')}<span><b></b><small></small></span>${icon('arrow')}
        </button>
      </section>
    </div>
    <footer>${action('vnDevices','Звук и устройства','settings',{tone:'surface'})}</footer>
  </aside>`;
}

function valueTo(slider,v) {
  if(!slider)return;
  const n=gain(v,Number(slider.max));
  if(slider.valueAsNumber!==n)slider.value=String(n);
  const out=slider.parentElement.querySelector('output');
  if(out&&out.value!==n+'%')out.value=n+'%';
  write(slider,'aria-valuetext',n+'%');
  if(slider.parentElement.classList.contains("vn-knob-body"))reflectDial(slider);
  paintSlider(slider);
}

function localAudioRow(peer,self) {
  const id=esc(peer.id),name=esc(peer.name);
  return `<div class="vn-mix-person" data-mix-user="${id}">
    <button class="vn-mix-portrait" type="button" data-mix-profile title="${self?'Настроить профиль':'Профиль и действия'}" aria-label="Профиль · ${name}"></button>
    <div class="vn-mix-name"><b dir="auto"></b><small></small></div>
    ${self?`<button class="vn-button vn-icon" title="Профиль" type="button" data-mix-profile aria-label="Настроить профиль">${icon('more')}</button>`:
    `<button class="vn-button vn-icon" type="button" data-mix-solo aria-label="Слушать только ${name}" title="Слушать только этого участника">${icon('headphones')}</button>
    <button class="vn-button vn-icon" type="button" data-mix-silence aria-label="Отключить у себя · ${name}" title="Отключить у себя">${icon('volume')}</button>
    <label class="vn-gain vn-range">
      <input type="range" aria-label="Громкость · ${name}" min="0" max="200" value="100">
      <output>100%</output>
    </label>`}
  </div>`;
}

export function makeConsole(state,actions) {
  let root,button,panel,dismiss,group,room=false,desktop;
  const rows=new Map();
  const pref=()=>room?'veynelo-mix-call':'veynelo-mix-home';
  function auto(){
    let mode=null;
    try{mode=localStorage.getItem(pref());}catch{}
    return mode!=='0'&&desktop.matches&&(mode==='1'||(state.design?.density!=='dense'&&!['olive','zone','terminal'].includes(state.design?.surface)));
  }
  function syncView() {
    const sideBusy=state.chatOpen&&room||!document.documentElement.classList.contains('vx-presence-collapsed')||
      root.matches('.mobile-channels-open,.mobile-members-open')||(!room&&document.documentElement.classList.contains('vx-classic-nav-open'));
    if(sideBusy)hide();
    else if(auto())show();
    else hide();
  }
  function show(){
    if(!panel?.isConnected||!panel.hidden)return;
    root.classList.add('vn-studio-open');
    panel.hidden=false;
    write(button,'aria-expanded',true);
    dismiss.hidden=desktop.matches;
    refresh();
  }
  function hide(focus=false){
    if(!panel?.isConnected)return;
    root.classList.remove('vn-studio-open');
    panel.hidden=true;
    write(button,'aria-expanded',false);
    dismiss.hidden=true;
    if(focus)button.focus({preventScroll:true});
  }
  function toggle(needed){
    if(desktop.matches)try{localStorage.setItem(pref(),needed?'1':'0');}catch{}
    if(!needed)return hide(true);
    if(room&&state.chatOpen)actions.closeChat();
    if(!document.documentElement.classList.contains('vx-presence-collapsed'))root.ownerDocument.getElementById(room?'roomPresenceToggle':'lobbyPresenceToggle')?.click();
    if(!room&&document.documentElement.classList.contains('vx-classic-nav-open'))document.getElementById('classicNavToggle')?.click();
    show();
    if(!desktop.matches)panel.querySelector('#vnMixClose').focus();
  }
  function drawPerson(row,p,self) {
    const active=actions.speaking(p)&&!p.muted&&!p.deafened;
    const pic=p.profile?.avatarData||'';
    if(row.name!==p.name||pic!==row.pic){
      row.pic=pic;row.name=p.name;
      row.querySelector('.vn-mix-portrait').innerHTML=portrait(p.name,pic,'',32);
      label(row.querySelector('b'),p.name+(self?' · ты':''));
      for(const [key,copy] of [['[data-mix-profile]','Профиль'],['[data-mix-solo]','Слушать только'],['[data-mix-silence]','Звук'],['input','Громкость']])write(row.querySelector(key),'aria-label',copy+' · '+p.name);
    }
    row.classList.toggle('vn-talking',!!active);
    const solo=state.voiceSoloId&&state.voiceSoloId!==p.id;
    const v=p.volume??100;
    label(row.querySelector('small'),self?localVoiceStatus(state,active):p.deafened?'Без звука':p.muted?'Микрофон выкл.':v===0||solo?'Тихо у тебя':active?'Говорит':p.id===state.roomOwnerId?'Хозяин комнаты':'В разговоре');
    if(self)return;
    valueTo(row.querySelector('input'),v);
    write(row.querySelector('[data-mix-solo]'),'aria-pressed',state.voiceSoloId===p.id);
    const quiet=row.querySelector('[data-mix-silence]');
    if(quiet.getAttribute('aria-pressed')!==String(v===0)) {
      write(quiet,'aria-pressed',v===0);
      quiet.innerHTML=icon(v===0?'volumeOff':'volume');
      quiet.title=v===0?'Вернуть звук':'Отключить у себя';
    }
  }
  function refreshPerson(id) {
    if(!room||!panel?.isConnected||panel.hidden)return;
    const person=state.participants.get(id),row=rows.get(id);
    if(person&&row)drawPerson(row,person,id===state.selfId);
  }
  function refreshPeople(){
    if(!room||!panel?.isConnected||panel.hidden)return;
    const list=[...state.participants.values()];
    const total=panel.querySelector('[data-vn-mix-size]');
    label(total,String(list.length));
    for(const [id,row] of rows)if(!state.participants.has(id)){row.remove();rows.delete(id);}
    for(const p of list) {
      const self=p.id===state.selfId;
      let row=rows.get(p.id);
      if(!row){
        group.insertAdjacentHTML(self?'afterbegin':'beforeend',localAudioRow(p,self));
        row=self?group.firstElementChild:group.lastElementChild;
        rows.set(p.id,row);
      }
      drawPerson(row,p,self);
    }
    panel.querySelector('[data-vn-hear-all]').hidden=!state.voiceSoloId;
  }
  function refresh() {
    if(!panel?.isConnected||panel.hidden)return;
    valueTo(panel.querySelector('#vnInput'),state.inputVoiceLevel);
    valueTo(panel.querySelector('#vnOutput'),state.outputVoiceLevel);
    write(panel.querySelector('#vnHold'),'aria-checked',!!state.ptt);
    const hotkey=panel.querySelector('#vnHold kbd');
    hotkey.hidden=!actions.pttKey();
    label(hotkey,actions.pttKey());
    const noise=panel.querySelector('#vnNoise');
    write(noise,'aria-checked',!!state.noiseSuppression);
    noise.disabled=!!(state.processingBusy||state.micSwitchBusy);
    const stereo=panel.querySelector('#vnStereo');
    if(stereo){
      stereo.hidden=state.roomView!=='field'||!actions.stereoAvailable();
      write(stereo,'aria-checked',!!state.circleStereo);
    }
    refreshPeople();health();
  }
  function health() {
    if(!panel?.isConnected||panel.hidden)return;
    const copy=actions.route(room);
    const host=panel.querySelector('#vnMixHealth');
    label(host.querySelector('b'),copy.title);
    label(host.querySelector('small'),copy.detail);
    if(host.dataset.link!==copy.link)host.dataset.link=copy.link;
  }
  function mixInput(event) {
    const el=event.target;
    if(el.type!=='range')return;
    const row=el.closest('[data-mix-user]');
    if(row)actions.volume(row.dataset.mixUser,el.valueAsNumber,null);
    else actions.master(el.id==='vnInput'?'input':'output',el.valueAsNumber);
  }
  function mount(target,isRoom) {
    destroy();
    room=isRoom;desktop=matchMedia('(min-width: 1340px)');
    root=target;
    panel=target.querySelector('#vnMix');button=document.getElementById('vnMixButton');
    dismiss=target.querySelector('#vnMixDismiss');
    group=panel.querySelector('.vn-console-users');
    button.onclick=()=>toggle(panel.hidden);
    dismiss.onclick=()=>toggle(false);
    panel.querySelector('#vnMixClose').onclick=()=>toggle(false);
    panel.querySelector('#vnDevices').onclick=()=>actions.settings('audio');
    panel.querySelector('#vnMixHealth').onclick=()=>actions.settings('diagnostics');
    panel.querySelector('#vnHold').onclick=event=>{actions.ptt(event);refresh();};
    const stereo=panel.querySelector('#vnStereo');
    if(stereo){
      stereo.title='Голоса в наушниках следуют за портретами. Возможна небольшая задержка.';
      stereo.onclick=()=>actions.stereo(!state.circleStereo);
    }
    panel.querySelector('#vnNoise').onclick=async()=>{
      const before=state.noiseSuppression;
      const error=panel.querySelector('.vn-error-text');error.hidden=true;
      await actions.processing('noiseSuppression',!before);
      if(!error.isConnected)return;
      if(before===state.noiseSuppression){label(error,'Не удалось сменить обработку. Проверь устройство в настройках.');error.hidden=false;}
      refresh();
    };
    for(const button of panel.querySelectorAll('#vnListen,#vnListenLabel'))button.onclick=actions.listen;
    connectDials(panel);
    panel.addEventListener('input',mixInput);
    group?.addEventListener('click',event=>{
      const row=event.target.closest('[data-mix-user]'),id=row?.dataset.mixUser;
      if(!id||!state.participants.has(id))return;
      const control=event.target.closest('button');
      if(control?.matches('[data-mix-profile]'))actions.profile(id,control);
      if(control?.matches('[data-mix-silence]'))actions.silence(id);
      if(control?.matches('[data-mix-solo]'))actions.solo(id);
    });
    panel.querySelector('[data-vn-hear-all]')?.addEventListener('click',()=>actions.solo());
    panel.addEventListener('keydown',event=>{
      if(event.key==='Escape'){event.preventDefault();event.stopPropagation();toggle(false);}
    });
    desktop.addEventListener('change',syncView);
    syncView();
  }
  function meterValue(v) {
    if(room&&panel?.isConnected&&!panel.hidden)setMeter(panel.querySelector('#vnInputMeter'),v);
  }
  function destroy(){
    rows.clear();
    desktop?.removeEventListener('change',syncView);
    panel=button=group=root=dismiss=desktop=null;
  }
  return {mount,open:()=>toggle(true),refresh,refreshPeople,refreshPerson,health,meterValue,destroy,hide,syncView};
}

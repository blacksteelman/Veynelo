import {anchorSurface} from './anchor.js';
import {icon} from './icons.js';
import {escapeText as esc} from './controls.js';
import {deviceOptions} from '../audio-devices.js?v=17.0.41';

export function choices(devices,preferred,kind) {
  // Use precisely the same list and default-device sentinel as Settings.
  // Device ids are not exposed in tooltips or copied to the visual menu.
  const select=document.createElement('select');
  select.innerHTML=deviceOptions(devices,preferred,kind,esc);
  return Array.from(select.options,option=>({
    id:option.value,name:option.textContent,disabled:option.disabled,
    checked:option.value===(preferred==='default'?'':preferred)
  }));
}

// The original buttons remain the mute / deafen actions. Only a separate
// adjacent arrow or the keyboard context command opens the device picker.
export function bindDeviceMenu(dock,{state,refresh,preferredOutput,input,output,settings,stereo}){
  const main=dock.querySelector('.main-controls');
  const life=new AbortController(),{signal}=life;
  let open=null;
  function close(restore=true){
    const menu=open;
    if(!menu)return;
    open=null;menu.controller.abort();menu.unpin?.();
    menu.node.remove();menu.trigger.setAttribute('aria-expanded','false');
    menu.trigger.removeAttribute('aria-controls');
    if(restore&&menu.trigger.isConnected)menu.trigger.focus({preventScroll:true});
  }
  function openMenu(trigger,kind){
    if(open?.trigger===trigger){close();return;}
    close(false);
    const incoming=kind==='input';
    const title=incoming?'Микрофон':'Вывод звука';
    const node=document.createElement('div');
    node.id='vnDevicePicker';
    node.className='vn-device-menu vn-popover';
    node.setAttribute('role','menu');
    node.setAttribute('aria-label',title);
    trigger.setAttribute('aria-controls',node.id);
    trigger.setAttribute('aria-expanded','true');
    document.body.append(node);
    const menu=open={trigger,node,controller:new AbortController()};
    const {signal}=menu.controller;
    // The input list can change while the user is selecting an output.
    // Keep a bounded focus target if a USB device disappears.
    const unsupported=!incoming&&!('setSinkId' in HTMLMediaElement.prototype);
    let list=[],pending=false;
    const available=()=>Array.from(node.querySelectorAll('button:enabled'));
    const focus=(which)=>{which?.focus({preventScroll:true});which?.scrollIntoView?.({block:'nearest'});};
    const current=()=>node.querySelector('[aria-checked=true]:enabled')||available()[0];
    const busy=()=>incoming?(state.micSwitchBusy||state.processingBusy):state.outputSwitchBusy;
    function render(notice='',problem=false){
      const active=node.contains(document.activeElement);
      const idx=available().indexOf(document.activeElement);
      list=choices(incoming?state.devices:state.outputDevices,incoming?state.selectedMic:preferredOutput(),kind);
      const preferred=preferredOutput();
      const fallback=!incoming&&preferred&&preferred!==state.selectedOutput;
      node.innerHTML=`<div class="vn-device-head"><b>${title}</b>
        <button type="button" role="menuitem" data-refresh title="Обновить список" aria-label="Обновить список устройств" tabindex="-1">${icon('refresh')}</button></div>
        ${list.map((item,i)=>`<button type="button" role="menuitemradio" aria-checked="${item.checked}" data-option="${i}" tabindex="-1" ${item.disabled||unsupported?'disabled':''}>
          ${icon(incoming?'mic':'headphones')}<span>${esc(item.name)}</span>${item.checked?icon('check'):''}
        </button>`).join('')}
        <p role="status" ${problem?'data-error':''}>${esc(notice||(unsupported?'Эта версия браузера поддерживает только системный выход.':fallback?'Выбранное устройство недоступно. Звук идёт через системный выход.':''))}</p>
        ${!incoming&&stereo?`<button type="button" role="menuitem" data-stereo-menu tabindex="-1">${icon('headphones')}<span>Проверка стерео</span>${icon('arrow')}</button>`:''}
        <button type="button" role="menuitem" data-settings tabindex="-1">${icon('sliders')}<span>Звук и устройства</span>${icon('chevronRight')}</button>`;
      if(active)focus(available()[idx]||current());
    }
    function status(message=''){
      node.setAttribute('aria-busy',String(pending));
      const line=node.querySelector('[role=status]');
      line.textContent=message;
    }
    async function scan(){
      if(pending)return;
      pending=true;status('Ищем устройства…');
      try{await refresh();if(open===menu)render();}
      catch{if(open===menu)render('Не удалось обновить список. Проверь доступ к устройствам.',true);}
      finally{pending=false;node.removeAttribute('aria-busy');}
    }
    async function select(item){
      if(!item||item.disabled||unsupported||pending)return;
      if(busy()){status('Дождись завершения предыдущего переключения.');return;}
      if(item.checked&&(incoming||!preferredOutput()||preferredOutput()===state.selectedOutput)){close();return;}
      pending=true;status('Переключаем устройство…');
      let ok=false;
      try{ok=await (incoming?input(item.id):output(item.id));}
      catch{ok=false;}
      finally{pending=false;node.removeAttribute('aria-busy');}
      if(open!==menu)return;
      if(ok){close();return;}
      render('Переключение не завершено. Проверь подключение устройства.',true);
    }
    render();
    node.addEventListener('click',e=>{
      const b=e.target.closest('button');
      if(!b||b.disabled||pending)return;
      if(b.hasAttribute('data-stereo-menu')){close();void stereo();return;}
      if(b.hasAttribute('data-settings')){close();settings();return;}
      if(b.hasAttribute('data-refresh')){void scan();return;}
      if(b.hasAttribute('data-option'))void select(list[Number(b.dataset.option)]);
    },{signal});
    node.addEventListener('keydown',e=>{
      if(e.key==='Tab'){e.preventDefault();close();return;}
      if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
      e.preventDefault();e.stopPropagation();
      const items=available(),i=items.indexOf(document.activeElement);
      const next=e.key==='Home'?0:e.key==='End'?items.length-1:(i+items.length+(e.key==='ArrowUp'?-1:1))%items.length;
      focus(items[next]);
    },{signal});
    document.addEventListener('keydown',e=>{
      if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();close();}
    },{signal,capture:true});
    function outside(e){if(!trigger.contains(e.target)&&!node.contains(e.target))close(false);}
    document.addEventListener('pointerdown',outside,{signal,capture:true});
    document.addEventListener('focusin',outside,{signal,capture:true});
    window.addEventListener('blur',()=>close(false),{signal});
    window.addEventListener('resize',()=>{if(!trigger.getClientRects().length)close(false);},{signal});
    navigator.mediaDevices?.addEventListener?.('devicechange',scan,{signal});
    menu.unpin=anchorSurface(node,trigger,{placement:'top',gap:12,ready:()=>focus(current()),detached:()=>close(false)});
    if(list.length===1&&!unsupported)void scan();
  }
  for(const [id,key,caption] of [['mute','input','Выбрать микрофон'],['deafen','output','Выбрать наушники или динамики']]){
    const primary=main.querySelector('#'+id);
    const arrow=document.createElement('button');
    arrow.type='button';arrow.className='vn-picker-toggle';arrow.dataset.device=key;
    arrow.setAttribute('aria-label',caption);arrow.dataset.vnHint=caption;
    arrow.setAttribute('aria-haspopup','menu');arrow.setAttribute('aria-expanded','false');
    arrow.innerHTML=icon('chevron');
    primary.after(arrow);
    primary.setAttribute('aria-description',caption+' можно через контекстное меню.');
    arrow.addEventListener('click',()=>openMenu(arrow,key),{signal});
    primary.addEventListener('contextmenu',e=>{e.preventDefault();openMenu(primary,key);},{signal});
    primary.addEventListener('keydown',e=>{
      if(e.key==='ArrowUp'&&e.altKey){
        e.preventDefault();e.stopPropagation();
        openMenu(primary,key);
      }
    },{signal});
  }
  return ()=>{close(false);life.abort();};
}

import {icon} from './icons.js';
import {modeFor,reveal} from './move.js';
import {testChannel,outputName} from './stereo-signal.js';

const limit=(n,min,max)=>Math.min(max,Math.max(min,n));
const home={yaw:-.67,pitch:.18};
const errors={
  route:'Устройство изменилось. Проверь выход в настройках звука.',
  busy:'Дождись окончания проверки или переключения устройства.',
  quiet:'Приём звука отключён. Включи его в комнате перед проверкой.'
};
const button=(direction,key,label)=>`<button type="button" data-direction="${direction}">
   <b aria-hidden="true">${key}</b><span>${label}</span>
   <i aria-hidden="true"><em></em><em></em><em></em><em></em><em></em></i>
 </button>`;
const markup=()=>`<section class="modal vn-stereo" role="dialog" aria-modal="true" aria-labelledby="vnStereoTitle" aria-describedby="vnStereoInfo">
  <header>
    <div><h2 id="vnStereoTitle">Проверка стерео</h2><p id="vnStereoInfo">Нажми на канал и проверь, с какой стороны слышен сигнал.</p></div>
    <button type="button" class="vn-icon" data-stereo-close title="Закрыть · Esc" aria-label="Закрыть">${icon('close')}</button>
  </header>
  <div class="vn-stereo-body">
    <div class="vn-lab" data-engine="poster">
      <img src="/next/headset.webp" width="720" height="720" alt="" draggable="false">
      <div data-viewport></div>
      <div class="vn-controls-3d" hidden>
        <button type="button" data-spin="-1" aria-label="Повернуть влево" title="Повернуть влево">${icon('chevron')}</button>
        <button type="button" data-spin="0" title="Исходный ракурс" aria-label="Исходный ракурс">${icon('rotate')}</button>
        <button type="button" data-spin="1" aria-label="Повернуть вправо" title="Повернуть вправо">${icon('chevron')}</button>
      </div>
      <div class="vn-probes" aria-hidden="true"><i></i><i></i><i></i></div>
    </div>
    <div class="vn-acoustic">
      <div class="vn-output-label"><span>Аудиовыход</span><b></b></div>
      <div class="vn-lr" role="group" aria-label="Проверить канал">
        ${button(-1,'L','Левый')}${button(1,'R','Правый')}
      </div>
      <p role="status" data-stereo-state>Сигнал воспроизводится только на этом устройстве.</p>
      <button type="button" data-stereo-settings>${icon('sliders')} Звук и устройства</button>
    </div>
  </div>
</section>`;

function palette(box){
  // Resolve color-mix(), display-p3 and custom theme colors with the same
  // color engine as the surrounding controls. Three pixels, once per view.
  const chip=document.createElement('canvas');
  chip.width=3;chip.height=1;
  const g=chip.getContext('2d',{willReadFrequently:true});
  box.querySelectorAll('.vn-probes i').forEach((el,i)=>{
    g.fillStyle=getComputedStyle(el).color;g.fillRect(i,0,1,1);
  });
  const v=g.getImageData(0,0,3,1).data;
  const rgb=i=>Array.from(v.slice(i,i+3),n=>n/255);
  return {accent:rgb(0),edge:rgb(4),studio:rgb(8),daylight:document.documentElement.dataset.colorScheme==='light'?1:0};
}

function viewport(box,signal){
  const mount=box.querySelector('[data-viewport]'),buttons=box.querySelector('.vn-controls-3d');
  let model=null,frame=0,drag=null,life=null,channel=0,orientation={...home},colors;
  const request=()=>{
    if(!frame&&model)frame=requestAnimationFrame(()=>{
      frame=0;
      if(model&&box.isConnected)model.draw({...orientation,...colors,channel,ratio:Math.min(devicePixelRatio||1,document.documentElement.dataset.fx==='full'?2:1.4)});
    });
  };
  const observer=new ResizeObserver(request);
  function release(){
    life?.abort();life=null;drag=null;
    cancelAnimationFrame(frame);frame=0;
    observer.disconnect();
    model?.dispose();model=null;
    mount.replaceChildren();buttons.hidden=true;box.dataset.engine='poster';
  }
  const rotate=(yaw,pitch=orientation.pitch)=>{
    orientation={yaw:limit(yaw,-1.49,1.49),pitch:limit(pitch,-.82,.82)};
    request();
  };
  async function start(){
    if(life||signal.aborted||!box.isConnected||document.hidden||
      ['disabled','minimal'].includes(modeFor())||document.documentElement.dataset.fx==='eco'||
      navigator.connection?.saveData||!window.WebGL2RenderingContext)return;
    const current=life=new AbortController();
    const opts={signal:current.signal};
    const canvas=document.createElement('canvas');
    canvas.setAttribute('aria-label','Гарнитура. Стрелки меняют ракурс, Home возвращает в исходное положение.');
    canvas.setAttribute('aria-keyshortcuts','ArrowLeft ArrowRight ArrowUp ArrowDown Home');
    canvas.tabIndex=0;
    try{
      const {createHeadset}=await import('./headset.js');
      if(current.signal.aborted)return;
      const renderer=await createHeadset(canvas,current.signal);
      if(current.signal.aborted||!box.isConnected){renderer.dispose();return;}
      model=renderer;
      colors=palette(box);
      canvas.addEventListener('webglcontextlost',release,opts);
      canvas.addEventListener('pointerdown',e=>{
        if(e.button!==0||!e.isPrimary)return;
        drag={x:e.clientX,y:e.clientY,id:e.pointerId,...orientation};
        canvas.setPointerCapture(e.pointerId);
      },opts);
      canvas.addEventListener('pointermove',e=>{
        if(!drag||drag.id!==e.pointerId)return;
        const step=190;
        rotate(drag.yaw+(e.clientX-drag.x)/step,drag.pitch+(e.clientY-drag.y)/step);
      },opts);
      canvas.addEventListener('lostpointercapture',()=>{drag=null;},opts);
      canvas.addEventListener('keydown',e=>{
        if(e.key==='Home')rotate(home.yaw,home.pitch);
        else if(e.key==='ArrowLeft')rotate(orientation.yaw-.14);
        else if(e.key==='ArrowRight')rotate(orientation.yaw+.14);
        else if(e.key==='ArrowUp')rotate(orientation.yaw,orientation.pitch-.12);
        else if(e.key==='ArrowDown')rotate(orientation.yaw,orientation.pitch+.12);
        else return;
        e.preventDefault();e.stopPropagation();
      },opts);
      mount.append(canvas);
      observer.observe(canvas);
      buttons.hidden=false;
      request();box.dataset.engine='webgl';
      reveal(canvas,'menu');
    }catch{
      if(current===life)release();
    }
  }
  for(const b of buttons.children)b.addEventListener('click',()=>{
    const n=Number(b.dataset.spin);
    if(n)rotate(orientation.yaw+n*.40);else rotate(home.yaw,home.pitch);
  },{signal});
  signal.addEventListener('abort',release,{once:true});
  void start();
  return {release,start,select(value){channel=value;box.dataset.channel=String(value);request();}};
}

export function openStereo({state,router,restoreFocus,bindDialog,settings}){
  if(document.querySelector('.vn-stereo'))return;
  const previous=document.activeElement;
  const wrap=document.createElement('div');
  const life=new AbortController(),{signal}=life;
  wrap.className='modal-bg vn-stereo-bg';
  wrap.innerHTML=markup();
  document.body.append(wrap);
  const find=q=>wrap.querySelector(q);
  const row=find('.vn-lr'),lab=viewport(find('.vn-lab'),signal);
  const message=find('[data-stereo-state]'),label=find('.vn-output-label b');
  const endpoint=()=>{label.textContent=label.title=outputName(state);};
  const notice=(text,error=false)=>{
    message.classList.toggle('is-error',error);
    message.textContent=text;
  };
  let test=null;
  function close(){
    if(signal.aborted)return;
    test?.abort();
    life.abort();
    wrap.remove();
    restoreFocus(previous);
  }
  async function hear(button){
    if(test||signal.aborted)return;
    if(state.phase==='room'&&state.deafened){notice(errors.quiet,true);return;}
    const token=test=new AbortController();
    const channel=Number(button.dataset.direction),title=button.querySelector('span').textContent;
    endpoint();
    row.setAttribute('aria-busy','true');
    for(const b of row.children)b.setAttribute('aria-disabled','true');
    try{
      await testChannel({state,router,channel,signal:token.signal,started(){
        button.classList.add('is-playing');
        lab.select(channel);
        notice('Сейчас звучит '+title.toLowerCase()+' канал.');
      }});
      notice(title+' канал. Если сигнал не слышен, проверь выход и громкость.');
    }catch(error){
      if(!signal.aborted)notice(token.signal.aborted?'Проверка остановлена.':errors[error.message]||'Звук недоступен. Проверь устройство и повтори.',true);
    }finally{
      test=null;
      if(!signal.aborted){
        row.setAttribute('aria-busy','false');
        for(const b of row.children)b.removeAttribute('aria-disabled');
        button.classList.remove('is-playing');lab.select(0);endpoint();
      }
    }
  }
  for(const b of row.children)b.onclick=()=>hear(b);
  find('[data-stereo-close]').onclick=close;
  find('[data-stereo-settings]').onclick=()=>{close();settings();};
  const background=()=>{
    if(document.hidden||document.documentElement.dataset.background==='1'){test?.abort();lab.release();}
    else if(wrap.isConnected)void lab.start();
  };
  document.addEventListener('visibilitychange',background,{signal});
  window.addEventListener('veynelo-background',background,{signal});
  window.addEventListener('pagehide',close,{once:true,signal});
  navigator.mediaDevices?.addEventListener?.('devicechange',()=>{test?.abort();endpoint();},{signal});
  const removed=new MutationObserver(()=>{if(!wrap.isConnected)close();});
  removed.observe(document.body,{childList:true});
  signal.addEventListener('abort',()=>removed.disconnect(),{once:true});
  endpoint();
  bindDialog(wrap,close,row.firstElementChild);
  return close;
}

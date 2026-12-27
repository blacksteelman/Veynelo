import {cameraError} from './camera.js';
import {icon} from './icons.js';
import {reveal} from './move.js';

export function describeSource(settings={}) {
  switch(settings?.displaySurface){
    case 'window':return 'Окно';
    case 'browser':return 'Вкладка';
    case 'monitor':return 'Экран';
    default:return 'Источник';
  }
}

// IPC data is used only in the current dialog and never persisted. Duplicated
// identifiers cannot reliably tell which application's sound was selected.
export function uniqueWindows(list) {
  const names=new Map(),seen=new Set();
  if(Array.isArray(list))for(const row of list){
    if(!row||typeof row.name!=='string'||!['number','string'].includes(typeof row.id))continue;
    const id=String(row.id),name=row.name.trim();
    if(!id.trim()||!name||name.length>2048||id.length>1024)continue;
    if(seen.has(id))names.delete(id);else names.set(id,name);
    seen.add(id);
  }
  return names;
}

export function reviewMarkup(){
  return `<section class="vn-screen-check" aria-label="Локальный предпросмотр" hidden>
    <div class="vn-capture-frame">
      <video playsinline autoplay muted disablepictureinpicture disableremoteplayback></video>
      <output role="status">Загружаем видео…</output>
    </div>
    <div class="vn-capture-readout">
      <div>${icon('monitorPlay')}<span data-cap-pixels></span></div>
      <div>${icon('speakerOn')}<span data-cap-audio></span></div>
    </div>
  </section>`;
}

export function processMarkup(){
  return `<section class="vn-pick-audio" hidden>
    <label for="vnShareSound">Звук окна</label>
    <select id="vnShareSound" aria-describedby="vnShareSoundNote"></select>
    <button type="button" title="Обновить список окон" aria-label="Обновить список окон">${icon('refresh')}</button>
    <small id="vnShareSoundNote" role="status"></small>
  </section>`;
}

export function bindCaptureReview({view,read,onPreview,onStart,onCamera,windows,cleanup,valid,selector,replaceCamera}){
  const root=view.wrap,find=s=>root.querySelector(s);
  const panel=find('.vn-screen-check'),config=find('.vn-projection'),hint=find('header p');
  const main=find('[data-screen-start]'),check=find('[data-screen-review]');
  const thumb=panel.querySelector('video'),wait=panel.querySelector('output');
  const process=find('.vn-pick-audio'),sound=find('[data-share-audio]'),app=process?.querySelector('select');
  const message=hint.textContent;
  let stream=null,chosen=null,loading=false,windowCycle=0,closed=false,staged=null;
  const current=()=>!closed&&root.isConnected&&valid();
  const tabs=find('#vnSourceKind');
  const camera=()=>read().source==='camera';
  const audioChosen=()=>camera()?selector.enabled():!process||!sound.checked||!!app.value;
  const heading=(line,problem=false)=>{
    hint.classList.toggle('is-error',problem);
    hint.textContent=line;
  };
  hint.setAttribute('role','status');
  function sync(){
    const review=!!stream;
    const active=stream?.getVideoTracks()[0];
    const firstFrame=active?.readyState==='live'&&!active.muted&&thumb.readyState>=2&&thumb.videoWidth>0;
    main.disabled=loading||!audioChosen()||(review&&!firstFrame);
    check.disabled=loading||(!stream&&!audioChosen());
    check.hidden=camera()?!review:!onPreview;
    if(tabs){
      tabs.hidden=review;
      tabs.inert=loading;
    }
    if(review){
      wait.hidden=firstFrame;
      const ratio=thumb.videoWidth/thumb.videoHeight;
      if(Number.isFinite(ratio)&&ratio>0)thumb.parentNode.style.setProperty('--monitor-aspect',Math.min(2.39,Math.max(.86,ratio)));
      const details=active?.getSettings()||{};
      find('[data-cap-pixels]').textContent=(camera()?'Камера':describeSource(details))+(firstFrame?' · '+thumb.videoWidth+' × '+thumb.videoHeight:'');
      const audio=stream.getAudioTracks().some(t=>t.readyState==='live'&&t.enabled);
      const text=camera()?'Микрофон звонка отдельно':chosen?.audioWindow?'Звук · '+chosen.audioWindow.name:
        audio?'Звук источника включён':chosen.audio?'У источника нет звука':'Без звука источника';
      const label=find('[data-cap-audio]');
      label.textContent=label.title=text;
    }
  }
  async function apps(){
    if(!process)return;
    const number=++windowCycle;
    const old=app.value,oldName=app.selectedOptions[0]?.textContent;
    const refresh=process.querySelector('button'),note=process.querySelector('small');
    app.replaceChildren(new Option('Выбери окно…',''));
    process.hidden=!sound.checked;
    refresh.disabled=app.disabled=true;
    sync();
    if(!sound.checked)return;
    note.textContent='Ищем открытые окна…';
    try{
      const entries=uniqueWindows(await windows());
      if(!current()||windowCycle!==number||!sound.checked)return;
      for(const [id,name] of entries)app.add(new Option(name,id));
      if(old&&entries.get(old)===oldName)app.value=old;
      app.disabled=!entries.size;
      note.textContent=entries.size?'Будет слышно только это приложение.':'Доступных окон нет. Открой приложение и обнови список.';
    }catch{
      note.textContent='Не удалось получить список. Обнови его или отключи звук окна.';
    }finally{
      if(current()&&windowCycle===number){refresh.disabled=false;sync();}
    }
  }
  if(process){
    process.querySelector('button').onclick=apps;
    app.onchange=sync;
    sound.addEventListener('change',apps);
  }
  function settings(){
    const opts=read();
    if(process&&opts.audio&&app.value)opts.audioWindow={id:app.value,name:app.selectedOptions[0].textContent};
    return opts;
  }
  function show(visible){
    panel.hidden=!visible;config.hidden=visible;
    const output=find('[data-vn-cap]');
    output.hidden=visible;
    const confirm=camera()?(replaceCamera?'Заменить на паузе':'Включить в комнате'):'Начать показ';
    main.innerHTML=(visible?confirm:camera()?'Проверить камеру':'Выбрать и показать')+' '+icon('arrow');
    check.innerHTML=visible?icon('rotate')+'<span>К настройкам</span>':icon('eye')+'<span>Предпросмотр</span>';
    root.querySelector('h3').textContent=visible?'Проверь кадр':replaceCamera?'Сменить источник':tabs?'Трансляция':'Демонстрация экрана';
    root.querySelector('.screen-options-modal').classList.toggle('is-reviewing',visible);
    heading(replaceCamera?'Трансляция на паузе. После замены нажми «Продолжить» в плеере.':
      visible?`Участники увидят видео после нажатия «${confirm}».`:
      camera()?'Сначала проверь кадр у себя. Для передачи видео нужно подтверждение.':message);
    sync();
  }
  function clear(keep=false){
    staged?.abort();staged=null;
    thumb.pause();thumb.srcObject=null;thumb.parentNode.style.removeProperty('--monitor-aspect');
    if(!keep)for(const t of stream?.getTracks()||[])t.stop();
    stream=null;chosen=null;
  }
  function back(problem){
    clear();config.inert=false;show(false);
    if(problem)heading(problem,true);
    reveal(config,'panel');
    if(camera())void selector.refresh();
    (camera()?main:check).focus({preventScroll:true});
  }
  async function inspect(){
    if(!current()||loading)return;
    if(stream){back();return;}
    const ask=camera()?onCamera:onPreview;
    if(!audioChosen()||!ask)return;
    loading=true;sync();config.inert=true;
    find('[data-feature-close]').focus({preventScroll:true});
    heading(camera()?'Разреши доступ к камере. Сейчас кадр виден только тебе.':'Выбери источник в системном окне. Изображение появится только у тебя.');
    const options=settings();
    let requested;
    try{
      const candidate=requested=await ask(options);
      const video=candidate?.getVideoTracks()[0];
      if(!current()||video?.readyState!=='live'){
        for(const t of candidate?.getTracks()||[])t.stop();
        requested=null;
        if(current())heading('Видеодорожка недоступна. Выбери другой источник.',true);
        return;
      }
      stream=candidate;chosen=options;
      staged=new AbortController();
      const {signal}=staged;
      video.addEventListener('ended',()=>back('Захват завершён. Выбери источник ещё раз.'),{signal});
      for(const event of ['mute','unmute'])video.addEventListener(event,sync,{signal});
      for(const sound of stream.getAudioTracks())sound.addEventListener('ended',sync,{signal});
      for(const event of ['resize','loadeddata','playing'])thumb.addEventListener(event,sync,{signal});
      thumb.muted=true;
      thumb.srcObject=stream;
      show(true);
      reveal(panel,'panel');
      loading=false;
      sync();check.focus({preventScroll:true});
      await thumb.play();
      if(current()&&stream===candidate)sync();
    }catch(e){
      if(!current()||(requested&&stream!==requested))return;
      const note=camera()?cameraError(e):e.name==='NotAllowedError'?'Выбор отменён или доступ к экрану запрещён. Ничего не передаётся.':
          'Не удалось открыть источник. Проверь разрешения и повтори выбор.';
      if(stream)back(note);else heading(note,true);
    }finally{
      if(!requested||requested===stream){
        loading=false;
        if(current()){config.inert=false;sync();}
      }
    }
  }
  check.onclick=inspect;
  main.onclick=()=>{
    if(!current()||loading||main.disabled||!audioChosen())return;
    if(camera()&&!stream)return inspect();
    if(stream&&stream.getVideoTracks()[0]?.readyState!=='live')return back('Захват завершён.');
    const next=stream,options=chosen||settings();
    clear(true);view.close();
    onStart(options,next);
  };
  function privatePreview(){
    if(document.hidden&&(loading||stream)&&camera())view.close();
  }
  document.addEventListener('visibilitychange',privatePreview);
  window.addEventListener('pagehide',view.close);
  view.setCleanup(()=>{
    closed=true;windowCycle++;
    document.removeEventListener('visibilitychange',privatePreview);
    window.removeEventListener('pagehide',view.close);
    clear();cleanup();
  });
  show(false);
  return {sync,reset:()=>show(false),idle:()=>!loading&&!stream&&current()};
}

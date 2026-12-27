import {icon} from './next/icons.js';
import {safeUrl,uploadFile,formatSize,fileLimits} from './chat-files.js';
import {youtubeId,watchSource,nowPosition,syncRate,serverSkew,readAttachment,
  checkVideo,YOUTUBE_ORIGIN,MAX_WATCH_BYTES} from './next/watch-source.js';
export {youtubeId,nowPosition};

// One room, one server clock and exactly one player. Do not let an old seek
// or delayed upload change the state of the next room.
export function createWatchTogether({api,auth,memberKey,bindDialog,getName,notify=()=>{}}){
  let box=null,watch=null,video=null,frame=null,objectUrl='';
  let media=null,opened=null,epoch=0,interval=0,skew=0;
  let ytReady=false,ytTime=0,ytWait=0,ytPlaying=null;
  let seekTimer=0,seekTarget=null,sending=0,queue=Promise.resolve(),localIntent=false;
  const q=sel=>box?.querySelector(sel);
  const playerNow=()=>nowPosition(watch,Date.now()+skew);
  function submit(patch) {
    const key=auth(),current=epoch;
    const valid=()=>key.peerId && current===epoch && auth().peerId===key.peerId;
    const send=async()=>{
      if(!valid())return;
      sending++;
      const before=watch;
      try {
        const result=await api('/api/room/watch',{...key,...patch},{signal:AbortSignal.timeout(14000)});
        if(!valid())return;
        if(!result?.ok)throw Error('Сервер не подтвердил изменение.');
        // A newer SSE event always wins over an older HTTP round trip.
        if(watch===before && Object.hasOwn(result,'watch'))sync(result.watch);
      }finally{if(valid())sending--;}
    };
    queue=queue.catch(()=>{}).then(send);
    return queue;
  }
  const send=patch=>submit(patch).catch(err=>{notify(err.message||'Сервер не ответил','warn');apply();});
  function sendPosition(playing,position){
    if(!watch||!Number.isFinite(position))return;
    clearTimeout(seekTimer);
    localIntent=true;
    const captured=epoch;
    seekTimer=setTimeout(()=>{
      if(!watch||epoch!==captured)return;
      localIntent=false;
      void send({playing,position:Math.max(0,position)});
    },75);
  }
  function attach(){
    const host=document.querySelector('.room-content');
    if(!host||!box||box.parentElement===host)return;
    const heading=host.querySelector(':scope>.v6-stage-heading');
    const next=heading?heading.nextSibling:host.firstChild;
    if(box.isConnected&&host.moveBefore)host.moveBefore(box,next);
    else host.insertBefore(box,next);
  }
  function preserve(){
    if(box?.isConnected&&document.body.moveBefore)document.body.moveBefore(box,null);
  }
  function clearMedia(){
    media?.abort();media=null;
    clearTimeout(ytWait);clearTimeout(seekTimer);
    clearInterval(interval);interval=0;
    seekTarget=null;localIntent=false;
    if(video){
      video.pause();video.removeAttribute('src');video.load();
    }
    if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl='';}
    q('.watch-stage')?.replaceChildren();
    video=frame=null;ytTime=0;ytPlaying=null;ytReady=false;
  }
  function close(){
    opened?.();
    ++epoch;queue=Promise.resolve();sending=0;
    clearMedia();
    box?.remove();
    box=watch=null;
    document.getElementById('watchTogetherButton')?.removeAttribute('data-active');
  }
  function mount(){
    box=document.createElement('section');
    box.className='watch-together';
    box.setAttribute('aria-label','Совместный просмотр');
    box.innerHTML=`<header>
      <span>${icon('tv')}<b>Смотрим вместе</b></span>
      <small data-watch-by></small>
      <button type="button" data-watch-sync title="Синхронизировать" aria-label="Синхронизировать">${icon('rotate')}</button>
      <button type="button" data-watch-min title="Свернуть" aria-label="Свернуть видео" aria-pressed="false">${icon('pip')}</button>
      <button type="button" data-watch-stop title="Завершить для всех" aria-label="Завершить просмотр для всех">${icon('close')}</button>
      </header><div class="watch-stage"></div>`;
    attach();
    q('[data-watch-stop]').onclick=()=>send({stop:true});
    q('[data-watch-min]').onclick=e=>{
      const small=box.classList.toggle('is-min');
      const label=small?'Развернуть видео':'Свернуть видео';
      e.currentTarget.title=label;
      e.currentTarget.setAttribute('aria-label',label);
      e.currentTarget.setAttribute('aria-pressed',String(small));
      e.currentTarget.innerHTML=icon(small?'expandAll':'pip');
    };
    q('[data-watch-sync]').onclick=()=>{
      if(!video&&!frame){build();pace();}else apply(true);
    };
  }
  function fallback(reason,allowYoutube=false) {
    if(!box||!watch)return;
    const stage=q('.watch-stage');
    const id=allowYoutube?youtubeId(watch.url):'';
    clearMedia();
    stage.innerHTML=`<div class="watch-fallback" role="status">
      ${icon('videoOff')}<b>Видео недоступно</b><small></small>
      <div>${id?`<a href="https://www.youtube.com/watch?v=${id}" target="_blank" rel="noopener noreferrer">Открыть на YouTube</a>`:''}
      <button type="button" data-watch-other class="secondary-button">Выбрать другое</button></div></div>`;
    stage.querySelector('small').textContent=reason;
    q('[data-watch-other]').onclick=()=>start();
  }
  function youtube(func,args=[]){
    frame?.contentWindow?.postMessage(JSON.stringify({event:'command',func,args}),YOUTUBE_ORIGIN);
  }
  function ytMessage(e){
    if(!frame||e.source!==frame.contentWindow||e.origin!==YOUTUBE_ORIGIN||typeof e.data!=='string')return;
    let data;
    try{data=JSON.parse(e.data);}catch{return;}
    if(!data||typeof data!=='object')return;
    if(data.event==='onError')return fallback('YouTube не разрешил встроенное воспроизведение.',true);
    if(data.event==='onReady'||data.event==='initialDelivery'){
      ytReady=true;clearTimeout(ytWait);apply(true);return;
    }
    const info=data.info;
    if(!info||!ytReady)return;
    if(Number.isFinite(info.currentTime))ytTime=info.currentTime;
    if(![1,2].includes(info.playerState))return;
    const playing=info.playerState===1;
    if(playing!==ytPlaying && !sending && watch && playing!==watch.playing)sendPosition(playing,ytTime);
    ytPlaying=playing;
  }
  function loadYouTube(id,stage,signal){
    frame=document.createElement('iframe');
    const src=new URL('/embed/'+id,YOUTUBE_ORIGIN);
    src.search=new URLSearchParams({enablejsapi:'1',playsinline:'1',rel:'0',origin:location.origin});
    frame.src=src.href;
    frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';
    frame.title='Совместный просмотр на YouTube';
    frame.referrerPolicy='strict-origin-when-cross-origin';
    frame.addEventListener('load',()=>{
      frame?.contentWindow?.postMessage(JSON.stringify({event:'listening',id:'voxora'}),YOUTUBE_ORIGIN);
    },{signal});
    window.addEventListener('message',ytMessage,{signal});
    ytWait=setTimeout(()=>{if(frame&&!ytReady)fallback('Плеер YouTube не ответил.',true);},15000);
    stage.replaceChildren(frame);
  }
  function unlock(player) {
    if(video!==player||!watch?.playing||q('[data-watch-unlock]'))return;
    const button=document.createElement('button');
    button.className='primary';button.type='button';button.dataset.watchUnlock='';
    button.textContent='Запустить видео со звуком';
    button.onclick=()=>{button.remove();apply(true);};
    q('.watch-stage').append(button);
  }
  function loadVideo(url,stage,signal){
    const player=document.createElement('video');
    player.playsInline=true;
    player.setAttribute('aria-label','Видео комнаты');
    player.controls=true;
    player.preload='auto';
    video=player;
    player.addEventListener('loadedmetadata',()=>apply(true),{signal});
    for(const type of ['play','pause','seeked','ended']){
      player.addEventListener(type,()=>{
        if(!watch||video!==player||signal.aborted||!player.isConnected)return;
        if(type==='ended'){
          if(watch.playing && watch.by===getName?.())sendPosition(false,player.currentTime);
          return;
        }
        if(player.ended||!player.readyState)return;
        if(type==='seeked'){
          const target=seekTarget;
          seekTarget=null;
          if(target!==null&&Math.abs(player.currentTime-target)<.65)return;
          sendPosition(!player.paused,player.currentTime);
          return;
        }
        if(!player.paused)q('[data-watch-unlock]')?.remove();
        if((!player.paused)!==watch.playing||localIntent)sendPosition(!player.paused,player.currentTime);
      },{signal});
    }
    player.addEventListener('error',()=>fallback('Не удалось прочитать видео. Проверь формат и доступ к файлу.'),{signal});
    stage.replaceChildren(player);
    player.src=url;
  }
  function apply(force=false){
    if(!watch||localIntent||!box?.isConnected)return;
    const target=playerNow();
    if(video?.readyState>=1){
      const duration=video.duration;
      const to=Number.isFinite(duration)?Math.min(target,duration):target;
      const diff=to-video.currentTime;
      if(Math.abs(diff)>(force||!watch.playing ? .06 : .83)&&!video.seeking){
        seekTarget=to;
        video.currentTime=to;
        video.playbackRate=1;
      }else if(!video.seeking){
        const rate=watch.playing?syncRate(diff):1;
        if(Math.abs(video.playbackRate-rate)>.005)video.playbackRate=rate;
      }
      if(watch.playing&&video.paused&&to<duration&&!q('[data-watch-unlock]')){
        const player=video;
        player.play().catch(e=>{if(e.name==='NotAllowedError')unlock(player);});
      }else if(!watch.playing){
        if(!video.paused)video.pause();
        q('[data-watch-unlock]')?.remove();
      }
    }else if(frame&&ytReady){
      if(Math.abs(ytTime-target)>(force ? .25 : 1.6))youtube('seekTo',[target,true]);
      if(ytPlaying!==watch.playing){
        ytPlaying=watch.playing;
        youtube(watch.playing?'playVideo':'pauseVideo');
      }
    }
  }
  function pace(){
    const enabled=Boolean(media&&watch?.playing&&!document.hidden);
    if(!enabled){clearInterval(interval);interval=0;return;}
    if(!interval)interval=setInterval(()=>{if(!sending&&!localIntent)apply();},3500);
  }
  function build(){
    const stage=q('.watch-stage');
    clearMedia();
    let source;
    try{source=watchSource(watch.url);}catch(err){return fallback(err.message);}
    media=new AbortController();
    const {signal}=media;
    document.addEventListener('visibilitychange',()=>{
      pace();if(!document.hidden)apply(true);
    },{signal});
    const started=Date.now();
    fetch('/api/ready',{method:'HEAD',cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(2500)])})
      .then(response=>{
        if(!signal.aborted&&response.ok){
          skew=serverSkew(response.headers.get('Date'),started,Date.now());
          if(skew)apply(true);
        }
      }).catch(()=>{});
    if(source.kind==='youtube')loadYouTube(source.id,stage,signal);
    else if(source.kind==='direct')loadVideo(source.url,stage,signal);
    else {
      stage.innerHTML='<div class="watch-loading" role="status"><span>Загружаем видео…</span><progress max="1" aria-label="Загрузка видео"></progress></div>';
      const bar=stage.querySelector('progress');
      readAttachment(source.url,signal,n=>bar.value=n).then(blob=>{
        if(signal.aborted)return;
        objectUrl=URL.createObjectURL(blob);
        loadVideo(objectUrl,stage,signal);
      }).catch(error=>{
        if(!signal.aborted)fallback(error.name==='Error'?error.message:'Видео не загрузилось. Проверь соединение.');
      });
    }
  }
  function sync(next) {
    if(!next){if(watch)close();return;}
    const fresh=watch?.url!==next.url;
    if(!fresh&&Number(watch.updatedAt)>Number(next.updatedAt))return;
    watch=next;
    if(!box)mount();
    attach();
    q('[data-watch-by]').textContent=watch.by||'';
    if(fresh)build();
    document.getElementById('watchTogetherButton')?.setAttribute('data-active','true');
    apply(true);
    pace();
  }
  async function play(url){
    try{await submit({url:watchSource(url).url,playing:true,position:0});}
    catch(error){notify(error.message||'Не удалось открыть видео','warn');}
  }
  function start() {
    opened?.();
    const form=document.createElement('form');
    form.className='watch-start modal-bg';
    const lookup=s=>form.querySelector(s);
    const trigger=document.activeElement;
    const peer=auth().peerId;
    let job=null,limit=MAX_WATCH_BYTES,prepared='';
    form.innerHTML=`<section class="modal watch-start-card" role="dialog" aria-modal="true" aria-labelledby="vnWatchHeading">
      <header><span>${icon('tv')}</span><h2 id="vnWatchHeading">Смотреть вместе</h2>
        <button type="button" data-cancel aria-label="Закрыть">${icon('close')}</button></header>
      <p>Пауза и перемотка общие для всех в комнате.</p>
      <label for="vnWatchURL">Ссылка на YouTube или видео на этом сервере</label>
      <input id="vnWatchURL" name="url" type="url" placeholder="https://youtu.be/…" autocomplete="off" maxlength="2048">
      <span class="vn-watch-or">или</span>
      <label class="vn-watch-file">${icon('upload')}<span><b>Выбрать видео</b><small>MP4 или WebM</small></span>
        <input type="file" name="file" accept="video/mp4,video/webm" aria-label="Видео с компьютера"></label>
      <button type="button" data-watch-clear hidden>Убрать выбранный файл</button>
      <small>Файл загрузится на сервер при запуске. Все, у кого есть ссылка, смогут его открыть.</small>
      <progress hidden max="1" aria-label="Загрузка на сервер"></progress>
      <p role="alert" hidden></p>
      <footer><button type="button" data-cancel class="secondary-button">Отмена</button>
       <button type="submit" class="primary">${icon('play')}${watch?'Сменить видео':'Начать просмотр'}</button></footer>
    </section>`;
    const file=lookup('[name=file]'),input=lookup('[name=url]');
    const clear=lookup('[data-watch-clear]'),bar=lookup('progress'),error=lookup('[role=alert]');
    const action=lookup('[type=submit]'),label=lookup('.vn-watch-file b'),description=lookup('.vn-watch-file small');
    const describe=()=>{
      const clip=file.files[0];
      label.textContent=clip?.name||'Выбрать видео';
      description.textContent=clip?formatSize(clip.size):'MP4 или WebM до '+formatSize(limit);
      input.disabled=Boolean(clip);
      clear.hidden=!clip;
    };
    function dismiss(){
      if(opened!==dismiss)return;
      opened=null;
      job?.cancel();job=null;
      form.remove();
      if(trigger?.isConnected)trigger.focus({preventScroll:true});
    }
    opened=dismiss;
    form.querySelectorAll('[data-cancel]').forEach(b=>b.onclick=dismiss);
    file.onchange=()=>{
      prepared='';
      error.hidden=true;
      if(file.files[0]){
        try{checkVideo(file.files[0]);}
        catch(err){file.value='';error.textContent=err.message;error.hidden=false;}
      }
      describe();
    };
    clear.onclick=()=>{file.value='';file.onchange();input.focus();};
    input.oninput=()=>{error.hidden=true;prepared='';};
    form.onsubmit=async event=>{
      event.preventDefault();
      if(action.disabled||!peer||auth().peerId!==peer)return;
      action.disabled=file.disabled=clear.disabled=input.disabled=true;
      error.hidden=true;
      try{
        const clip=file.files[0];
        if(clip&&!prepared){
          checkVideo(clip);
          if(clip.size>limit)throw Error('Сервер принимает файлы до '+formatSize(limit)+'.');
          bar.hidden=false;bar.value=0;
          job=uploadFile(clip,{key:memberKey(),onProgress:fraction=>bar.value=fraction});
          const uploaded=await job.promise;
          if(opened!==dismiss||auth().peerId!==peer)return;
          checkVideo(uploaded);
          const path=safeUrl(uploaded);
          if(!path)throw Error('Не удалось подтвердить адрес видео.');
          prepared=location.origin+path;
        }
        const url=watchSource(prepared||input.value).url;
        if(!form.isConnected||peer!==auth().peerId)return;
        // The server may accept a change immediately. Do not upload a second
        // copy just because the room acknowledgement was lost.
        form.setAttribute('aria-busy','true');
        await submit({url,playing:true,position:0});
        dismiss();
      }catch(err){
        if(!form.isConnected||err?.cancelled)return;
        error.textContent=err.message||'Не удалось начать просмотр.';
        error.hidden=false;
        error.scrollIntoView({block:'nearest'});
      }finally{
        form.removeAttribute('aria-busy');bar.hidden=true;
        job=null;action.disabled=file.disabled=clear.disabled=false;
        describe();
      }
    };
    document.body.append(form);
    bindDialog(form,dismiss,input);
    describe();
    fileLimits().then(info=>{
      if(Number.isFinite(info?.maxBytes)&&info.maxBytes>0)limit=Math.min(limit,info.maxBytes);
      if(form.isConnected)describe();
    }).catch(()=>{});
  }
  function restore(){
    attach();
    if(watch&&box){
      document.getElementById('watchTogetherButton')?.setAttribute('data-active','true');
      if(!document.body.moveBefore)apply(true);
    }
  }
  return {sync,start,play,close,active:()=>Boolean(watch),preserve,restore};
}

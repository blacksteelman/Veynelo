export function mountSoundDraft(wrap, {lastSound, uploadBusy, maxBytes, validateSoundFile, routeOutput, saveSound, canUseSoundboard, refresh}) {
  const file=wrap.querySelector('#customSoundFile'); const upload=wrap.querySelector('#uploadCustomSound');
  const draft=document.createElement('div');draft.hidden=true;draft.className='sound-upload-draft';
  draft.innerHTML='<label class="setting-label">Название звука <input type="text" maxlength="28" data-sound-name></label><p>Предпрослушивание слышно только тебе. В комнату звук попадёт после сохранения.</p><audio controls preload="metadata" aria-label="Предпрослушивание своего звука"></audio><div class="device-actions"><button type="button" class="secondary-button" data-sound-save>Добавить в комнату</button><button type="button" class="secondary-button" data-sound-cancel>Отменить</button></div>';
  wrap.querySelector('.custom-sound-upload')?.append(draft);
  const preview=draft.querySelector('audio'),name=draft.querySelector('input'),save=draft.querySelector('[data-sound-save]'),cancel=draft.querySelector('[data-sound-cancel]'),status=wrap.querySelector('[data-upload-status]');
  preview.controls=false;preview.hidden=true;
  const player=document.createElement('div');player.className='sound-preview-player';player.innerHTML='<button type="button" class="secondary-button" data-preview-play>Прослушать</button><input type="range" min="0" max="1" step="0.01" value="0" aria-label="Позиция предпрослушивания"><output>0:00</output>';
  preview.after(player);const play=player.querySelector('button'),seek=player.querySelector('input'),time=player.querySelector('output');
  const previewVolume=document.createElement('label');previewVolume.className='setting-label';previewVolume.innerHTML='Громкость предпрослушивания<input type="range" data-preview-volume min="0" max="100" value="65" aria-label="Громкость предпрослушивания">';player.after(previewVolume);previewVolume.querySelector('input').oninput=e=>{preview.volume=Number(e.target.value)/100;};
  const clock=s=>`${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`;
  play.onclick=async()=>{if(!preview.paused){preview.pause();return;}try{await preview.play();}catch(error){status.textContent='Не удалось воспроизвести файл: '+error.message;}};
  preview.onplay=()=>{play.textContent='Пауза';play.setAttribute('aria-pressed','true');};preview.onpause=()=>{play.textContent='Прослушать';play.setAttribute('aria-pressed','false');};
  preview.onloadedmetadata=()=>{seek.max=String(Number.isFinite(preview.duration)?preview.duration:1);time.textContent=`0:00 / ${clock(Number(preview.duration)||0)}`;};
  preview.ontimeupdate=()=>{seek.value=String(preview.currentTime);time.textContent=`${clock(preview.currentTime)} / ${clock(Number(preview.duration)||0)}`;};seek.oninput=()=>{if(Number.isFinite(preview.duration))preview.currentTime=Number(seek.value);};
  const last=lastSound,current=document.createElement('p');current.className='soundboard-current';current.dataset.soundCurrent='';current.setAttribute('role','status');current.textContent=last?`${last.title}: ${last.detail}`:'Звуки ещё не запускали.';wrap.querySelector('.soundboard-toolbar')?.after(current);
  const trim=document.createElement('div');trim.className='audio-device-grid';trim.innerHTML='<label class="setting-label">Начало, секунды<input data-trim-start type="number" min="0" step="0.1" value="0"></label><label class="setting-label">Конец, секунды<input data-trim-end type="number" min="0" step="0.1"></label><button type="button" class="secondary-button" data-trim-apply>Обрезать и прослушать</button>';preview.after(trim);
  const trimStart=trim.querySelector('[data-trim-start]'),trimEnd=trim.querySelector('[data-trim-end]'),trimApply=trim.querySelector('button');
  let selected=null,url='',revision=0;
  const clearDraft=()=>{revision++;selected=null;preview.pause();preview.removeAttribute('src');preview.load();if(url)URL.revokeObjectURL(url);url='';draft.hidden=true;};
  upload?.addEventListener('click',()=>{file.value='';file.click();});
  const choose=async chosen=>{
    if(!chosen||uploadBusy())return;
    const op=++revision;status.dataset.state='neutral';status.textContent='Проверяем файл…';
    try{const duration=await validateSoundFile(chosen);if(op!==revision||!wrap.isConnected)return;
      clearDraft();selected=chosen;url=URL.createObjectURL(chosen);preview.src=url;preview.volume=Number(previewVolume.querySelector('input').value)/100;
      name.value=String(chosen.name||'Свой звук').replace(/\.[^.]+$/,'').trim().slice(0,28);draft.hidden=false;
      trimStart.value='0';trimEnd.value=String(duration);trimStart.max=trimEnd.max=String(duration);
      status.textContent=`${duration.toFixed(1)} с · ${Math.round(chosen.size/1024)} КБ. Проверь звук и нажми «Добавить в комнату».`;
      routeOutput(preview).catch(error=>{if(wrap.isConnected)status.textContent='Выбери аудиовыход: '+error.message;});name.focus();
    }catch(error){if(op===revision&&wrap.isConnected)status.textContent=error.message||'Не удалось прочитать файл';}
  };
  file?.addEventListener('change',()=>choose(file.files?.[0]));
  cancel.onclick=()=>{if(uploadBusy())return;clearDraft();status.textContent='Добавление отменено.';if(wrap.dataset.libraryChanged==='1')refresh();};
  trimApply.onclick=async()=>{
    if(!selected||uploadBusy())return;
    const op=revision,current=selected;trimApply.disabled=true;save.disabled=true;let context;
    try{const {trimWav}=await import('./sound-trim.js');context=new AudioContext();const buffer=await context.decodeAudioData(await current.arrayBuffer());const blob=trimWav(buffer,Number(trimStart.value),Number(trimEnd.value));
      if(blob.size>maxBytes())throw Error('WAV-фрагмент превышает лимит сервера. Выбери более короткий.');
      if(op!==revision||!wrap.isConnected)return;
      preview.pause();URL.revokeObjectURL(url);selected=new File([blob],current.name.replace(/\.[^.]+$/,'')+'.wav',{type:'audio/wav'});url=URL.createObjectURL(selected);preview.src=url;
      const duration=Number(trimEnd.value)-Number(trimStart.value);trimStart.value='0';trimEnd.value=String(duration);trimStart.max=trimEnd.max=String(duration);status.dataset.state='neutral';status.textContent='Фрагмент готов. Прослушай его перед добавлением.';
    }catch(error){if(op===revision&&wrap.isConnected)status.textContent=error.message||'Не удалось обрезать запись';}
    finally{context?.close().catch(()=>{});if(wrap.isConnected){trimApply.disabled=false;save.disabled=false;}}
  };
  save.onclick=async()=>{if(!selected||uploadBusy())return;if(!canUseSoundboard()){status.textContent='Хозяин комнаты ограничил добавление звуков.';return;}if(!name.value.trim()){status.textContent='Введи название звука.';name.focus();return;}preview.pause();cancel.disabled=true;name.disabled=true;try{await saveSound(selected,save,name.value);}finally{if(wrap.isConnected){cancel.disabled=false;name.disabled=false;}}};
  wrap.querySelector('.custom-sound-upload')?.addEventListener('dragover',e=>{if(canUseSoundboard()){e.preventDefault();e.stopPropagation();}});
  wrap.querySelector('.custom-sound-upload')?.addEventListener('drop',e=>{e.preventDefault();e.stopPropagation();if(canUseSoundboard())choose(e.dataTransfer?.files?.[0]);});
  return clearDraft;
}

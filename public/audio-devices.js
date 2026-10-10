// These transactions have no DOM dependencies so device failures can be tested.
export function createOutputRouter({getTargets,getSelected,commit,createProbe}) {
  let queue=Promise.resolve();
  const enqueue=task=>{const next=queue.then(task);queue=next.catch(()=>{});return next;};
  async function route(target,id){
    if(!target||target.state==='closed')return;
    if(typeof target.setSinkId!=='function'){if(id)throw new Error('Выбор аудиовыхода не поддерживается этим браузером');return;}
    if(target.sinkId!==id)await target.setSinkId(id);
  }
  return {
    apply(target){return enqueue(()=>route(target,getSelected()||''));},
    select(id='') {return enqueue(async()=>{
      const changed=[],seen=new Set();
      try {
        // Validate even when alone in a room and no media has started yet.
        await route(createProbe(),id);
        for(;;){
          const targets=[...new Set(getTargets().filter(Boolean))].filter(target=>!seen.has(target));
          if(!targets.length)break;
          for(const target of targets){seen.add(target);const previous=typeof target.sinkId==='string'?target.sinkId:(getSelected()||'');await route(target,id);changed.push([target,previous]);}
        }
        commit(id);return id;
      }catch(error){
        const rollback=await Promise.allSettled(changed.reverse().map(([target,previous])=>route(target,previous)));
        if(rollback.some(result=>result.status==='rejected'))error.rollbackFailed=true;
        throw error;
      }
    });}
  };
}

export function createMicrophoneSwitcher({acquire,current,getSenders,commit}) {
  let queue=Promise.resolve(),generation=0;
  const cancelled=()=>Object.assign(new Error('Смена микрофона отменена'),{name:'AbortError'});
  return {
    cancel(){generation++;},
    switch(deviceId){
      const revision=++generation,session=current().session;
      const valid=()=>revision===generation&&current().session===session&&current().active;
      const operation=queue.then(async()=>{
        if(!valid())throw cancelled();
        const previous=current(),changed=[],seen=new Set();let stream,track;
        try {
          stream=await acquire(deviceId);
          track=stream.getAudioTracks()[0];
          if(!valid())throw cancelled();
          if(!track||track.readyState!=='live')throw new Error('Микрофон не вернул рабочую аудиодорожку');
          // Do not transmit a new track before every peer is ready; mute may change meanwhile.
          track.enabled=false;if('contentHint' in track)track.contentHint='speech';
          for(;;){
            const senders=getSenders(previous.track).filter(sender=>sender&&!seen.has(sender));
            if(!senders.length)break;
            for(const sender of senders){
              if(!valid())throw cancelled();seen.add(sender);
              const old=sender.track;await sender.replaceTrack(track);changed.push([sender,old]);
            }
          }
          if(!valid())throw cancelled();
          track.enabled=!current().muted;
          commit({stream,track,deviceId});
          if(previous.track)previous.track.onended=null;
          previous.stream?.getTracks().forEach(item=>{if(item!==track)item.stop();});
          return track;
        }catch(error){
          await Promise.allSettled(changed.map(([sender,old])=>sender.track===track?sender.replaceTrack(old):Promise.resolve()));
          stream?.getTracks().forEach(item=>item.stop());throw error;
        }
      });
      queue=operation.catch(()=>{});return operation;
    }
  };
}

export function deviceOptions(devices,selected,kind,escape){
  const base=kind==='input'?'Микрофон':'Аудиовыход',seen=new Set(['','default']);
  let html=`<option value="">${base} по умолчанию</option>`;
  let index=0;
  for(const device of devices){if(seen.has(device.deviceId))continue;seen.add(device.deviceId);index++;html+=`<option value="${escape(device.deviceId)}">${escape(device.label||`${base} ${index}`)}</option>`;}
  if(selected&&!seen.has(selected))html+=`<option value="${escape(selected)}" disabled>Устройство отключено</option>`;
  return html;
}

// What to tell a person when the microphone cannot be opened: what happened and what to do, without error codes.
export function microphoneErrorText(name, {desktop = false, message = ''} = {}) {
  switch (name) {
    case 'NotAllowedError': case 'SecurityError': case 'PermissionDeniedError':
      return desktop ? 'Windows не даёт VEYNELO микрофон. Открой «Параметры → Конфиденциальность и защита → Микрофон» и включи доступ для классических приложений, затем войди снова.'
        : 'Браузер не дал доступ к микрофону. Нажми на значок замка слева от адреса, разреши микрофон и войди снова.';
    case 'NotFoundError': case 'DevicesNotFoundError':
      return 'Микрофон не найден. Подключи микрофон или гарнитуру и попробуй ещё раз — без микрофона можно войти и слушать.';
    case 'NotReadableError': case 'TrackStartError':
      return 'Микрофон занят другой программой или отключён в системе. Закрой программу, которая его использует, или выбери другой микрофон в настройках звука.';
    case 'OverconstrainedError': case 'ConstraintNotSatisfiedError':
      return 'Выбранный микрофон сейчас недоступен. Выбери другой в настройках звука — или оставь «По умолчанию».';
    case 'AbortError':
      return 'Микрофон не успел включиться. Попробуй ещё раз; если не помогло — переподключи устройство.';
    default:
      return message ? 'Не удалось открыть микрофон: ' + message : 'Не удалось открыть микрофон. Проверь, что он подключён и выбран в настройках звука.';
  }
}

// These transactions have no DOM dependencies so device failures can be tested.
export function createOutputRouter({getTargets, getSelected, commit, createProbe, onFallback = () => {}, onReturn = () => {}}) {
  let queue = Promise.resolve();
  let missing = '';
  const outputId = id => typeof id === 'string' && id !== 'default' ? id : '';
  function enqueue(task) {
    const operation = queue.then(task);
    queue = operation.catch(() => {});
    return operation;
  }
  async function route(target, id) {
    if (!target || target.state === 'closed') return false;
    if (typeof target.setSinkId !== 'function') {
      if (id) throw new Error('Выбор аудиовыхода не поддерживается этим браузером');
      return false;
    }
    if (outputId(target.sinkId) === id) return false;
    try {
      await target.setSinkId(id);
      return true;
    } catch (error) {
      if (target.state === 'closed') return false;
      throw error;
    }
  }
  async function select(id, extra, fallbackFor = '') {
    const changed = [], seen = new Set();
    try {
      // A user can select a device before any media is playing.
      await route(createProbe(), id);
      for (;;) {
        const targets = [...new Set([...getTargets(), extra])].filter(target => target && !seen.has(target));
        if (!targets.length) break;
        for (const target of targets) {
          seen.add(target);
          const previous = outputId(target.sinkId);
          if (await route(target, id)) changed.push([target, previous]);
        }
      }
      commit(id, fallbackFor);
      missing = fallbackFor;
      return id;
    } catch (error) {
      const rollback = await Promise.allSettled(changed.reverse().map(([target, previous]) => route(target, previous)));
      if (rollback.some(result => result.status === 'rejected')) error.rollbackFailed = true;
      throw error;
    }
  }
  async function restore(expected, target) {
    if (!expected || outputId(getSelected()) !== expected) return false;
    await select('', target, expected);
    onFallback();
    return true;
  }
  return {
    apply(target) {
      return enqueue(async () => {
        const id = outputId(getSelected());
        try { await route(target, id); }
        catch (error) {
          if (error.name !== 'NotFoundError' || !await restore(id, target)) throw error;
        }
      });
    },
    preferred() { return missing || outputId(getSelected()); },
    reconnect(devices) {
      return enqueue(async () => {
        if (!missing || !devices.some(device => device.deviceId === missing)) return false;
        await select(missing);
        onReturn();
        return true;
      });
    },
    select(id = '') { return enqueue(() => select(outputId(id))); },
    restore(expected) { return enqueue(() => restore(outputId(expected))); }
  };
}

function captureMicrophone(acquire, deviceId, signal, processing) {
  return new Promise((resolve, reject) => {
    const cancel = () => reject(signal.reason);
    signal.addEventListener('abort', cancel, {once:true});
    Promise.resolve().then(() => {
      signal.throwIfAborted();
      return acquire(deviceId, {signal,processing});
    }).then(stream => {
      if (signal.aborted) stream.getTracks().forEach(track => track.stop());
      else resolve(stream);
    }, reject).finally(() => signal.removeEventListener('abort', cancel));
  });
}

export function createMicrophoneSwitcher({acquire,current,getSenders,commit}) {
  let queue = Promise.resolve(), pending = null;
  return {
    cancel() { pending?.abort(); },
    async switch(deviceId, {fallbackFor = '',processing} = {}) {
      pending?.abort();
      const controller = new AbortController();
      pending = controller;
      const signal = controller.signal;
      const session = current().session;
      const validate = () => {
        signal.throwIfAborted();
        const state = current();
        if (!state.active || state.session !== session) throw new DOMException('Смена микрофона отменена', 'AbortError');
      };
      const timer = setTimeout(() => controller.abort(new DOMException('Микрофон не ответил вовремя', 'TimeoutError')), 25_000);
      let stream, committed = false;
      try {
        validate();
        // A cancelled native permission request may finish later. It cannot hold the sender queue.
        stream = await captureMicrophone(acquire, deviceId, signal, processing);
        clearTimeout(timer);
        const operation = queue.then(async () => {
          validate();
          const {track: previousTrack, stream: previousStream} = current();
          const track = stream.getAudioTracks()[0];
          const changed = [], seen = new Set();
          const checkTrack = () => {
            if (track?.readyState !== 'live') throw new Error('Микрофон не вернул рабочую аудиодорожку');
          };
          checkTrack();
          track.enabled = false;
          if ('contentHint' in track) track.contentHint = 'speech';
          try {
            for (;;) {
              const senders = getSenders(previousTrack).filter(sender => sender && !seen.has(sender));
              if (!senders.length) break;
              for (const sender of senders) {
                validate();
                checkTrack();
                seen.add(sender);
                const old = sender.track;
                await sender.replaceTrack(track);
                changed.push([sender, old]);
              }
            }
            validate();
            checkTrack();
            track.enabled = !current().muted;
            commit({stream,track,deviceId,fallbackFor});
            committed = true;
            if (previousTrack) previousTrack.onended = previousTrack.onmute = previousTrack.onunmute = null;
            previousStream?.getTracks().forEach(item => { if (item !== track) item.stop(); });
            return track;
          } catch (error) {
            await Promise.allSettled(changed.map(([sender, old]) => sender.track === track ? sender.replaceTrack(old) : Promise.resolve()));
            throw error;
          }
        });
        queue = operation.catch(() => {});
        return await operation;
      } finally {
        clearTimeout(timer);
        if (!committed) stream?.getTracks().forEach(track => track.stop());
        if (pending === controller) pending = null;
      }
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
    case 'AbortError': case 'TimeoutError':
      return 'Микрофон не успел включиться. Попробуй ещё раз; если не помогло — переподключи устройство.';
    default:
      return message ? 'Не удалось открыть микрофон: ' + message : 'Не удалось открыть микрофон. Проверь, что он подключён и выбран в настройках звука.';
  }
}


// Capture is local only. In a call, sample the existing raw stream before the mute gate.
// In the lobby the temporary track never becomes a sender and is released on close.
export async function measureMicrophone({state, openMicrophone, signal, report}) {
  const active = state.phase === 'room';
  const previous = state.stream;
  const selection = state.selectedMic;
  if (active && !previous) {
    report('warn','Ты слушаешь без микрофона. Чтобы подключить его, выбери устройство в настройках звука.');
    return;
  }
  let stream, source;
  // Stop owned capture immediately even if timers are clamped for a hidden webview.
  const release=()=>{
    if(active || !stream)return;
    const owned=stream;
    stream=null;
    owned.getTracks().forEach(track=>track.stop());
  };
  try {
    const timeout = AbortSignal.timeout(25000);
    const request = AbortSignal.any([signal, timeout]);
    stream = active ? previous : await captureMicrophone(
      (id,options) => openMicrophone(id,{...options,fallback:false}), selection, request
    );
    if(signal.aborted)return;
    if(!active)signal.addEventListener('abort',release,{once:true});
    const {context,raw} = stream.voxoraProcessing || {};
    const track = raw?.getAudioTracks()[0];
    if (!context || !track || track.readyState !== 'live') {
      report('bad','Нет входного сигнала. Проверь подключение микрофона.');
      return;
    }
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    source = context.createMediaStreamSource(raw);
    source.connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    let peak = 0;
    const end = performance.now() + 3000;
    while (performance.now() < end) {
      if (signal.aborted) return;
      if (track.readyState !== 'live' || state.selectedMic !== selection || (active && state.stream !== previous)) {
        report('warn','Микрофон изменился. Запусти проверку заново.');
        return;
      }
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (const sample of samples) sum += sample * sample;
      const rms = Math.sqrt(sum / samples.length);
      peak = Math.max(peak, rms);
      const db = rms>0.001 ? Math.round(20*Math.log10(rms))+' дБFS' : 'ниже −60 дБFS';
      report('busy','Уровень входа '+db,Math.min(1,rms/0.12),rms);
      await new Promise(resolve => setTimeout(resolve,100));
    }
    if (signal.aborted) return;
    const notice = active && state.muted ? ' Передача в комнату выключена.' : '';
    if (peak > 0.0072) report('good','Сигнал есть.' + notice);
    else if (peak > 0.0018) report('warn','Входной сигнал тихий. Поднеси микрофон ближе.' + notice);
    else report('bad','Нет сигнала. Проверь выбор микрофона и его громкость.' + notice);
  } catch (error) {
    if (!signal.aborted) report('bad',microphoneErrorText(error?.name,{desktop:Boolean(window.voxoraDesktop?.desktop)}));
  } finally {
    source?.disconnect();
    signal.removeEventListener('abort',release);
    release();
  }
}

// Keep local tests scoped to the visible panel. Native permission prompts
// may resolve after cancel, tab change or a close/reopen of the settings.
export function mountDeviceChecks(panel, {signal, state, openMicrophone, playOutputTest, showToast, version, status, refreshDevices}) {
  const mic = panel.querySelector('#testInput'), output = panel.querySelector('#testOutput');
  const all = panel.querySelector('#checkAll'), results = panel.querySelector('#checkAllResult');
  const meter = panel.querySelector('#inputTestMeter');
  let running = null;
  function finish() {
    if (!running) return;
    running.controller.abort();
    running.button.textContent = running.title;
    for (const button of [mic, output, all]) button.disabled = false;
    running = null;
    meter.hidden = true;
  }
  function cancel() {
    if (running) {
      finish();
      results.hidden = true;
      status('Проверка остановлена.');
    }
    panel.dispatchEvent(new Event('suspendAudioTest'));
  }
  const visibility = new MutationObserver(() => { if (panel.hidden) cancel(); });
  visibility.observe(panel, {attributes:true, attributeFilter:['hidden']});
  signal.addEventListener('abort', () => { visibility.disconnect(); cancel(); }, {once:true});
  for (const select of panel.querySelectorAll('select')) select.addEventListener('change', () => {
    cancel();
    results.hidden = true;
  });
  panel.querySelector('[data-record]')?.addEventListener('click', () => { if (running) cancel(); },true);
  for (const button of [mic, output, all]) button.addEventListener('click', async () => {
    if (running) { cancel(); return; }
    if (state.outputSwitchBusy || state.micSwitchBusy) {
      status('Дождись переключения устройства.','warn');
      return;
    }
    cancel();
    status('');
    results.hidden = true;
    const check = {controller:new AbortController(), button, title:button.textContent};
    running = check;
    const local = check.controller.signal;
    for (const item of [mic, output, all]) item.disabled = item !== button;
    button.textContent = 'Остановить проверку';
    try {
      if (button === output) {
        status('Сейчас прозвучат три тихие ноты.');
        await playOutputTest(null,local);
      } else if (button === all) {
        await checkAudioDevices({button, list:results, signal:local, state, openMicrophone, playOutputTest, showToast, version, cancellable:true});
      } else {
        status('Скажи пару слов за 3 секунды. Запись не ведётся.');
        await measureMicrophone({state, openMicrophone, signal:local, report(tone, text, level, rms) {
          if (local.aborted) return;
          if (tone === 'busy') {
            meter.hidden=false;
            const db = Math.max(-60, Math.min(0, Math.round(20*Math.log10(rms))));
            meter.querySelector('meter').value = (60+db)*100/60;
            meter.querySelector('span').textContent = 'До обработки · ' + (db===-60?'тишина':db+' дБ');
          } else status(text,tone==='good'?'good':'warn');
        }});
      }
    } finally {
      if (running === check) {
        finish();
        if (button !== output) void refreshDevices().catch(()=>{});
      }
    }
  });
}

export async function checkAudioDevices({button,list,signal,state,openMicrophone,playOutputTest,showToast,version,cancellable=false}) {
  if (!list || button.disabled || signal.aborted) return;
  if (!cancellable) button.disabled = true;
  list.hidden = false;
  list.replaceChildren();
  const row = title => {
    const item = document.createElement('li');
    const name = document.createElement('b'), detail = document.createElement('span');
    name.textContent = title;
    item.append(name, detail);
    list.append(item);
    const update = (status,copy) => { item.dataset.state = status; detail.textContent = copy; };
    update('busy','Проверяем…');
    return update;
  };
  try {
    await measureMicrophone({state,openMicrophone,signal,report:row('Микрофон')});
    if (signal.aborted) return;
    const output = row('Наушники и колонки');
    const played = await playOutputTest(null,signal);
    if (signal.aborted) return;
    if (played) output('good','Тестовый сигнал воспроизведён. Если его не слышно, проверь выход и громкость.');
    else output('bad','Не удалось воспроизвести сигнал. Проверь аудиовыход и повтори тест.');
    const net = row('Связь с сервером');
    const start = performance.now();
    try {
      const response = await fetch('/api/ready',{cache:'no-store', signal:AbortSignal.any([signal,AbortSignal.timeout(5000)])});
      const ms = Math.round(performance.now() - start);
      if (response.ok) net(ms>300?'warn':'good','Сервер ответил за '+ms+' мс.');
      else net('bad','Сервер не готов. Повтори проверку позже.');
    } catch {
      if (signal.aborted) return;
      net('bad','Сервер не отвечает. Проверь сеть и адрес сервера.');
    }
    if (signal.aborted) return;
    const links = [...state.peers.values()];
    if (links.length) {
      const ready = links.filter(link => link.pc?.connectionState === 'connected');
      const direct = ready.filter(link => link.route === 'direct').length;
      const relay = ready.filter(link => link.route === 'turn').length;
      const unknown = links.length - direct - relay;
      const details = ['Напрямую — '+direct, 'через TURN — '+relay];
      if (unknown) details.push('пока неизвестно — '+unknown);
      row('Маршрут голоса')(unknown ? 'warn':'good',details.join(', ')+'.');
    }
    if (state.versionMismatch) row('Версия')('warn','Сервер обновлён. Проверь наличие обновлений приложения.');
    const summary = [...list.querySelectorAll('li')].map(li => li.querySelector('b').textContent+' — '+li.querySelector('span').textContent);
    const item = document.createElement('li');
    item.className = 'check-all-copy';
    const copy = document.createElement('button');
    copy.className = 'secondary-button';
    copy.type = 'button';
    copy.textContent = 'Скопировать результат';
    item.append(copy);
    list.append(item);
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(['VEYNELO '+version,...summary].join('\n'));
        showToast('Результат проверки скопирован','good');
      } catch { showToast('Не удалось скопировать. Выдели текст проверки вручную.','warn'); }
    };
  } finally { if (!cancellable) button.disabled = false; }
}

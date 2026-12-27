// Explicit local microphone test: no upload, no peer connection, no room mute changes.
export function microphonePeakHint(peak){if(!Number.isFinite(peak))return '';if(peak>=.98)return 'Пик близок к перегрузу. Уменьши громкость микрофона и повтори запись.';if(peak===0)return 'Звук не обнаружен. Проверь устройство и повтори запись.';if(peak<.02)return 'Сигнал тихий. Говори ближе к микрофону и повтори запись.';return `Пик входного сигнала: ${Math.round(Math.min(1,peak)*100)}%.`;}
export async function recordMicrophonePair(stream, {duration = 6000, signal} = {}) {
  const raw = stream.voxoraProcessing?.raw;
  if (!raw?.getAudioTracks().some(t => t.readyState === 'live')) throw Error('Исходный звук недоступен. Перезапусти проверку.');
  if (typeof MediaRecorder === 'undefined') throw Error('Запись для сравнения не поддерживается этим браузером. Используй прослушивание ниже.');
  signal?.throwIfAborted();
  const recorders = [new MediaRecorder(raw), new MediaRecorder(stream)];
  let timer;
  const abort = () => { for (const recorder of recorders) if (recorder.state !== 'inactive') recorder.stop(); };
  try {
    const results = recorders.map(recorder => new Promise((resolve, reject) => {
      const chunks = [];
      recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      recorder.onerror = e => { reject(e.error || Error('Не удалось записать звук')); abort(); };
      recorder.onstop = () => resolve(new Blob(chunks, {type: recorder.mimeType}));
    }));
    signal?.addEventListener('abort', abort, {once: true});
    for (const recorder of recorders) recorder.start();
    timer = setTimeout(abort, duration);
    const blobs = await Promise.all(results);
    signal?.throwIfAborted();
    if (blobs.some(blob => !blob.size)) throw Error('Запись пустая. Проверь микрофон и повтори.');
    return blobs;
  } finally { clearTimeout(timer); signal?.removeEventListener('abort', abort); abort(); }
}

export function mountMicComparison(host, {openMicrophone, routeOutput, registerOutput, processingEnabled = () => true}) {
  const section = document.createElement('section'); section.className = 'mic-comparison';
  section.innerHTML = `<h4>Сравнить обработку</h4><p>Запиши 6 секунд речи и шума клавиатуры. Обе версии записываются одновременно. Проверка локальная; потери сети не моделируются. Слушай в наушниках.</p><div class="device-actions"><button type="button" class="secondary-button" data-record>Записать 6 секунд</button><button type="button" class="secondary-button" data-cancel hidden>Отменить</button></div><p role="status" data-status>Запись останется только в памяти и удалится при закрытии.</p><div class="device-actions"><button type="button" class="secondary-button" data-play="0" disabled>Без обработки</button><button type="button" class="secondary-button" data-play="1" disabled>После обработки</button><button type="button" class="secondary-button" data-stop disabled>Остановить</button></div>`;
  host.append(section);
  const level=document.createElement('p');level.dataset.micPeak='';level.setAttribute('role','status');section.append(level);
  const record = section.querySelector('[data-record]'), cancel = section.querySelector('[data-cancel]'), status = section.querySelector('[data-status]');
  const play = [...section.querySelectorAll('[data-play]')], stop = section.querySelector('[data-stop]');
  const audio = new Audio(); audio.volume = .65;
  const unregister = registerOutput?.(audio);
  let urls = [], stream = null, controller = null, closed = false, revision = 0, playbackRevision = 0, meterTimer=0,meterSource=null;
  const stopPlayback = () => { playbackRevision++; audio.pause(); audio.removeAttribute('src'); audio.load(); stop.disabled = true; play.forEach(b => b.setAttribute('aria-pressed', 'false')); };
  const clear = () => { stopPlayback(); urls.forEach(url => URL.revokeObjectURL(url)); urls = []; play.forEach(b => b.disabled = true); };
  const stopMeter=()=>{clearInterval(meterTimer);meterTimer=0;try{meterSource?.disconnect();}catch{}meterSource=null;};
  const release = () => { stopMeter();stream?.getTracks().forEach(t => t.stop()); stream = null; };
  cancel.onclick = () => { revision++; controller?.abort(); release(); record.disabled = false; cancel.hidden = true; status.textContent = 'Запись отменена.'; };
  record.onclick = async () => {
    const op = ++revision; clear();level.textContent='';record.disabled = true; cancel.hidden = false;
    controller = new AbortController(); const signal = controller.signal;
    status.textContent = 'Подключаем микрофон…';
    let acquired;
    try {
      acquired = await openMicrophone(undefined, {signal});
      if (closed || op !== revision) { acquired.getTracks().forEach(t => t.stop()); return; }
      stream = acquired; status.textContent = 'Записываем 6 секунд — говори обычным голосом…';
      let peak=NaN;const context=acquired.voxoraProcessing?.context,raw=acquired.voxoraProcessing?.raw;
      if(context&&raw){const analyser=context.createAnalyser();analyser.fftSize=512;meterSource=context.createMediaStreamSource(raw);meterSource.connect(analyser);const samples=new Float32Array(512);peak=0;meterTimer=setInterval(()=>{if(closed||op!==revision)return;analyser.getFloatTimeDomainData(samples);for(const value of samples)peak=Math.max(peak,Math.abs(value));level.textContent=`Пик входного сигнала: ${Math.round(Math.min(1,peak)*100)}%.`;},100);}
      const blobs = await recordMicrophonePair(acquired, {signal});
      if (closed || op !== revision) return;
      level.textContent=microphonePeakHint(peak);
      urls = blobs.map(blob => URL.createObjectURL(blob)); play.forEach(b => b.disabled = false);
      status.textContent = processingEnabled() ? 'Готово. Сравни одну и ту же фразу до и после обработки. Можно записать заново.' : 'Готово. Шумоподавление выключено — записи могут звучать одинаково. Включи его в настройках «Голос» и повтори.';
    } catch (error) { if (!closed && op === revision) status.textContent = error.message || 'Не удалось записать микрофон.'; }
    finally {
      if(op===revision)stopMeter();
      acquired?.getTracks().forEach(t => t.stop());
      if (op === revision) { stream = null; record.disabled = false; cancel.hidden = true; }
    }
  };
  play.forEach(button => button.onclick = async () => {
    stopPlayback(); const op = revision, playback = playbackRevision;
    try {
      await routeOutput?.(audio);
      if (closed || op !== revision || playback !== playbackRevision || !urls[Number(button.dataset.play)]) return;
      audio.src = urls[Number(button.dataset.play)]; await audio.play();
      if (closed || op !== revision || playback !== playbackRevision) return;
      button.setAttribute('aria-pressed', 'true'); stop.disabled = false;
    } catch (error) { if (!closed) status.textContent = 'Не удалось воспроизвести: ' + error.message; }
  });
  stop.onclick = stopPlayback; audio.onended = stopPlayback;
  const suspend = () => {
    if (!cancel.hidden) cancel.click();
    stopPlayback();
  };
  host.addEventListener('suspendAudioTest', suspend);
  return () => { closed = true; host.removeEventListener('suspendAudioTest',suspend); revision++; controller?.abort(); release(); clear(); unregister?.(); section.remove(); };
}

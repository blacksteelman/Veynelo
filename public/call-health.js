// Reports are local snapshots. Only these event types, fixed labels, numbers and
// numeric versions can leave the session via the explicit Copy action.
const events = new Map([
  ['signalingDrops', 'Прервалась связь с комнатой'],
  ['signalingStaleRecoveries', 'Сервер перестал отвечать'],
  ['signalingRecoveries', 'Связь с комнатой восстановлена'],
  ['iceRestarts', 'Повторное соединение для голоса'],
  ['hardRebuilds', 'Перезапуск голосового соединения'],
  ['mediaStalls', 'Прервался входящий звук'],
  ['outboundStalls', 'Прервался исходящий звук'],
  ['micRecoveries', 'Переподключение микрофона'],
  ['playbackRestarts', 'Перезапуск воспроизведения'],
]);
const faults = new Set(['signalingDrops','signalingStaleRecoveries','mediaStalls','outboundStalls']);
const version = v => typeof v === 'string' && /^\d{1,4}\.\d{1,4}\.\d{1,5}$/.test(v) ? v : '—';
const clock = t => new Date(t).toLocaleTimeString('ru-RU',{hour12:false});
const measured = v => Number.isFinite(v) && v >= 0;
const units = (v,unit='мс') => measured(v) ? v+' '+unit : '—';
const sum = list => list.reduce((a,b)=>a+b,0);
const avg = list => Math.round(sum(list)/list.length);

export function recordCallEvent(state, name, at=Date.now()) {
  if (!events.has(name) || !Number.isFinite(at)) return;
  const journal=state.callEvents ||= [];
  journal.push({name,at});
  if (journal.length>24) journal.shift();
  if (faults.has(name)) state.lastCallFault=at;
}

export function callHealth(state, clientVersion) {
  const inCall=state.phase==='room', joining=state.phase==='joining';
  const alive=inCall ? state.signalingOnline : state.healthOk;
  const status=joining ? 'Подключение' : inCall
    ? (alive ? 'На связи' : state.signalingPaused ? 'Сервер не отвечает' : state.signalingHadError || state.signalingRestarting ? 'Восстановление связи' : 'Подключение')
    : alive ? 'Сервер доступен' : state.healthChecked ? 'Сервер не ответил' : 'Проверка сервера';
  const links=inCall ? [...state.peers.values()].filter(l=>l.pc?.connectionState==='connected') : [];
  const values=key=>links.map(l=>l[key]).filter(measured);
  const traffic=key=>{
    const data=values(key);
    return data.length && data.length===links.length ? units(sum(data),'Кбит/с') : '—';
  };
  const mic=state.localTrack;
  const input=state.micPermission==='denied' ? 'Доступ запрещён'
    : !inCall ? (state.previewActive ? 'Идёт проверка' : 'Вне звонка')
    : mic?.readyState!=='live' ? 'Не подключён'
    : state.deafened || state.muted || !mic.enabled ? 'Выключен'
    : mic.muted ? 'Нет сигнала с устройства' : state.speaking ? 'Передаёт голос' : 'Включён';
  const incoming=links.some(l=>l.rxFlowing===true);
  const output=state.deafened ? 'Звук выключен' : incoming ? 'Поступает звук' : links.length ? 'Нет данных' : 'Нет собеседников';
  const route=type=>links.filter(l=>l.route===type).length;
  const latency={balanced:'Баланс',low:'Минимальная',stable:'Стабильная'};
  const transport={auto:'Авто',relay:'TURN','direct-prefer':'Приоритет прямой связи'};
  const codecs=[...new Set(links.map(l=>l.codec).filter(x=>typeof x==='string' && /^(opus|pcmu|pcma|g722|isac)$/i.test(x)))];
  const rows=[
    ['Сервер',status],['Микрофон',input],['Входящий звук',output],
    ['Последний сбой звонка',state.lastCallFault ? clock(state.lastCallFault) : 'Не было'],
    ['Сбои приложения',state.runtimeErrors?.length || 0],
    ['Задержка туда и обратно',units(avg(values('rttMs')))],
    ['Джиттер, максимум',units(Math.max(...values('jitterMs')))],
    ['Буфер джиттера',units(avg(values('jitterBufferMs')))],
    ['Потери, максимум',units(Math.max(...values('lossPct')),'%')],
    ['Потери у собеседников',units(Math.max(...values('remoteLossPct')),'%')],
    ['Маскировка пропусков речи',units(Math.max(...values('concealedPct')),'%')],
    ['Заданный буфер',units(avg(values('appliedPlayoutMs')))],
    ['Отправка / приём',traffic('txKbps')+' / '+traffic('rxKbps')],
    ['Напрямую / через TURN',route('direct')+' / '+route('turn')],
    ['Кодек',codecs.join(', ') || '—'],
    ['Режим связи',Object.hasOwn(transport,state.connectionMode) ? transport[state.connectionMode] : '—'],
    ['Режим задержки',Object.hasOwn(latency,state.latencyMode) ? latency[state.latencyMode] : '—'],
    ['Восстановлений связи',Number.isSafeInteger(state.sessionMetrics?.signalingRecoveries) ? state.sessionMetrics.signalingRecoveries : '—'],
    ['Клиент / сервер',version(clientVersion)+' / '+version(state.serverVersion)]
  ];
  const hint=inCall && state.signalingPaused ? 'Проверь сеть и нажми «Повторить» в комнате.' : !alive ? (inCall ? 'Если связь не вернётся, проверь сеть и нажми «Восстановить связь».' : 'Проверь сеть и адрес сервера.')
    : state.micPermission==='denied' ? 'Разреши доступ к микрофону в настройках системы или браузера.'
    : !inCall ? 'Замеры голоса появятся во время разговора.'
    : state.deafened ? 'Включи наушники, чтобы слышать собеседников.'
    : links.some(l=>l.quality==='poor') ? 'Голос может прерываться. Проверь сеть.'
    : links.length ? 'Прочерк означает, что измерения пока нет.' : 'Для замера связи нужен собеседник в комнате.';
  return {status,alive,rows,hint};
}

export function callReport(state,clientVersion) {
  const {rows}=callHealth(state,clientVersion);
  const log=(state.callEvents || []).slice(-24).filter(e=>events.has(e.name) && Number.isFinite(e.at));
  return ['VEYNELO · Диагностика связи',...rows.map(([k,v])=>k+' — '+v),
    ...(!log.length ? [] : ['','События звонка',...log.map(e=>clock(e.at)+'  '+events.get(e.name))])
  ].join('\n');
}

export function mountCallHealth(wrap,state,clientVersion) {
  const section=wrap.querySelector('.settings-section.diagnostics');
  const grid=section.querySelector('[data-live-network]');
  const badge=section.querySelector('.mini-status');
  const hint=section.querySelector('[data-call-hint]');
  let timer;
  function refresh() {
    if (!wrap.isConnected) return stop();
    if (document.hidden || section.hidden) return;
    const {status,alive,rows,hint:advice}=callHealth(state,clientVersion);
    if (hint.textContent!==advice) hint.textContent=advice;
    if (badge.textContent!==status) badge.textContent=status;
    const tone='mini-status '+(alive?'ok':'bad');
    if (badge.className!==tone) badge.className=tone;
    // Skip unmeasurable voice fields in the lobby. The report still lists all fields.
    const visible=rows.filter(([key,value])=>key!=='Сервер' && (state.phase==='room' ||
      ['Микрофон','Последний сбой звонка','Сбои приложения','Клиент / сервер'].includes(key)));
    while (grid.children.length>visible.length) grid.lastChild.remove();
    visible.forEach(([key,value],i)=>{
      let row=grid.children[i];
      if (!row) {
        row=document.createElement('div');
        const label=document.createElement('span');
        label.textContent=key;
        row.append(label,document.createElement('b'));
        grid.append(row);
      }
      if (row.firstChild.textContent!==key) row.firstChild.textContent=key;
      if (row.lastChild.textContent!==String(value)) row.lastChild.textContent=value;
    });
  }
  function update() {
    clearInterval(timer);
    if (!section.hidden && !document.hidden && wrap.isConnected) {
      refresh();
      timer=setInterval(refresh,1500);
    }
  }
  function stop() {
    clearInterval(timer);
    observer.disconnect();
    document.removeEventListener('visibilitychange',update);
  }
  const observer=new MutationObserver(update);
  observer.observe(section,{attributes:true,attributeFilter:['hidden']});
  document.addEventListener('visibilitychange',update);
  update();
  return {stop,refresh};
}

export function previewReport(trigger,text) {
  const dialog=document.createElement('dialog');
  dialog.dataset.callReport='';
  dialog.setAttribute('aria-labelledby','call-report-title');
  dialog.innerHTML='<h3 id="call-report-title">Отчёт о связи</h3>'+
    '<p>Здесь только состояние звука, замеры и события звонка. Отчёт остаётся на этом устройстве.</p>'+
    '<textarea readonly aria-label="Содержимое отчёта" wrap="soft"></textarea>'+
    '<p role="status"></p><footer><button type="button" data-report-close>Закрыть</button>'+
    '<button type="button" data-report-copy>Скопировать</button></footer>';
  const field=dialog.querySelector('textarea');
  field.value=text;
  dialog.querySelector('[data-report-copy]').onclick=async()=>{
    const feedback=dialog.querySelector('[role=status]');
    try {
      await navigator.clipboard.writeText(text);
      feedback.textContent='Отчёт скопирован.';
    } catch {
      field.focus();
      field.select();
      feedback.textContent='Скопировать автоматически не удалось. Текст выделен для копирования.';
    }
  };
  const close=()=>{
    dialog.close();
    dialog.remove();
    if (trigger?.isConnected) trigger.focus({preventScroll:true});
  };
  dialog.querySelector('[data-report-close]').onclick=close;
  dialog.oncancel=e=>{e.preventDefault();close();};
  dialog.onkeydown=e=>e.stopPropagation();
  document.body.append(dialog);
  dialog.showModal();
  field.setSelectionRange(0,0);
  field.scrollTop=0;
}

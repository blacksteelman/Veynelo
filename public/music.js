import {browserSession,extensionOrigin} from './next/music-source.js';
export {browserTrack} from './next/music-source.js';
import {musicMarkup, positionAt, safeCover} from './music-card.js';
export {musicMarkup, musicService} from './music-card.js';

const desktopKey='veynelo-music-preferences-v2';
const webKey='veynelo-extension-status-v1';
const esc = text => String(text ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const validId = id => typeof id === 'string' && id.length > 0 && id.length <= 64;
export function musicPreferences(raw) {
  const names={};
  for (const [id,value] of Object.entries(raw?.names || {}).slice(0,64)) {
    if (validId(id) && typeof value === 'string' && !Object.hasOwn(Object.prototype,id)) names[id]=value.slice(0,80);
  }
  return {enabled:raw?.enabled === true,cover:raw?.cover !== false,progress:raw?.progress !== false,
    hidePaused:raw?.hidePaused !== false,auto:raw?.auto !== false,source:validId(raw?.source)?raw.source:'',
    excluded:Array.isArray(raw?.excluded)?[...new Set(raw.excluded.filter(validId))].slice(0,32):[], names};
}
function storedPrefs(storeKey) {
  try {return musicPreferences(JSON.parse(localStorage.getItem(storeKey)));} catch {return musicPreferences();}
}
export function shareable(track,prefs,sources=[]) {
  if (!prefs.enabled || (!prefs.auto && !prefs.source) || !track?.title || track.status === 'stopped' || (prefs.hidePaused && track.status === 'paused')) return null;
  const sourceId=track.sourceId||sources.find(s=>s.id===track.source||s.name===track.source)?.id;
  if(!sourceId&&(!prefs.auto||prefs.excluded.length))return null;
  if((sourceId&&(prefs.excluded.includes(sourceId)||(!prefs.auto&&sourceId!==prefs.source)))||
     (track.source&&prefs.excluded.includes(track.source)))return null;
  const field=(item,max)=>typeof item==='string'?item.trim().slice(0,max):'';
  const title=field(track.title,120);
  if(!title)return null;
  const clean={service:field(track.service,32)||'other',source:field(track.source,80),title,
    artist:field(track.artist,140),status:track.status==='paused'?'paused':'playing'};
  if(track.album)clean.album=field(track.album,140);
  if (prefs.progress) {
    if (Number.isSafeInteger(track.durationMs) && track.durationMs>0) clean.durationMs=track.durationMs;
    if (Number.isSafeInteger(track.positionMs) && track.positionMs>=0) {clean.positionMs=track.positionMs;clean.sampledAt=track.sampledAt || Date.now();}
  }
  if (prefs.cover && safeCover(track.cover)) clean.cover=track.cover;
  return clean;
}
const toggle=(key,title,copy='')=>`<label class="toggle-row"><span><b>${title}</b>${copy?`<small>${copy}</small>`:''}</span><input type="checkbox" role="switch" data-music-pref="${key}"><i></i></label>`;
export const musicSettings = `<div class="feature-body music-preferences" data-music-settings>
  ${toggle('enabled','Показывать, что я слушаю','Разрешить VEYNELO брать трек из плеера Windows и показывать его участникам комнаты.')}
  <p class="feature-footnote music-capability" data-music-capability></p>
  <div class="music-preview" data-music-preview></div>
  <section class="vn-music-extension" data-music-web hidden>
    <b>Расширение для Chrome и Edge</b>
    <span>Поддерживаются Яндекс Музыка и Звук. Расширение передаёт только название, исполнителя и сервис.</span>
    <a href="/music-extension.zip" download>Скачать расширение VEYNELO</a>
    <details><summary>Как подключить</summary>
      <p>Распакуй архив. На странице расширений открой режим разработчика и загрузи папку через «Загрузить распакованное расширение». Перезагрузи вкладки VEYNELO и плеера.</p>
    </details>
  </section>
  <fieldset data-music-options hidden><legend>В музыкальной карточке</legend>
    ${toggle('cover','Обложка альбома')}${toggle('progress','Прогресс и время')}${toggle('hidePaused','Скрывать на паузе')}
  </fieldset>
  <fieldset data-music-source-options hidden><legend>Источник музыки</legend>
    ${toggle('auto','Выбирать плеер автоматически','Когда открыто несколько плееров, VEYNELO выбирает активный.')}
    <label class="feature-field" data-music-manual hidden>Плеер<select data-music-source></select></label>
    <details><summary>Исключённые приложения</summary><p class="feature-footnote">Отметь плееры, музыку из которых хочешь скрыть.</p><div data-music-exclusions></div></details>
  </fieldset>
  <p class="feature-footnote" data-music-result role="status"></p>
</div>`;

export function createMusic({api,state,auth,memberKey}) {
  const desktop=window.voxoraDesktop, supported=Boolean(desktop?.configureMusic && desktop?.onMusicChanged);
  const browser=!desktop?.desktop&&!supported&&extensionOrigin(location.origin)&&Boolean(globalThis.crypto?.randomUUID);
  const storeKey=browser?webKey:desktopKey;
  let retry=0,clock=0,probe=0,attempts=0,reading=null,clearPending=false,problem='',extension='idle';
  let prefs=storedPrefs(storeKey), sources=[], track=null, available=true, configuring=false, configSeq=0;
  let listener=null, lastError='', currentPeer='', lastSent=undefined, uploaded=null;
  let busy=false, pending=false, heartbeat=false, syncTicket=0, configQueue=Promise.resolve();
  const call=(action,body)=>api('/api/music/'+action,{memberKey:memberKey(),...body},{signal:AbortSignal.timeout(12_000)});
  function setTrack(value) {
    if(track===value)return;
    if(track&&value) {
      const same=['service','source','artist','title','album','status','cover','durationMs'].every(k=>track[k]===value[k]);
      const position=positionAt(value);
      const previous=positionAt(track);
      // A native player may report a clock update every second. The local time
      // label advances independently, so publish only actual changes or seeks.
      if(same&&(previous===position||previous!==null&&position!==null&&Math.abs(previous-position)<1400))return;
    }
    track=value; syncTicket++;
    window.dispatchEvent(new CustomEvent('veynelo-own-music'));
    schedule();
  }
  function accept(snapshot) {
    if (!snapshot || configuring) return;
    available=snapshot.available !== false;
    sources=Array.isArray(snapshot.sources)?snapshot.sources.filter(s=>validId(s?.id) && typeof s.name === 'string'):[];
    setTrack(available?shareable(snapshot.track,prefs,sources):null);
    listener?.();
  }
  function configure() {
    const seq=++configSeq;
    if(browser){
      reading?.abort();reading=null;
      clearTimeout(probe);probe=0;
      extension='idle';
      setTrack(null);
      if(!prefs.enabled)schedule(true);
      else void readBrowser();
      listener?.();
      return;
    }
    configuring=true; setTrack(null); listener?.();
    if(!prefs.enabled&&clearPending)schedule(true);
    const options={enabled:prefs.enabled,cover:prefs.cover,progress:prefs.progress,hidePaused:prefs.hidePaused,
      source:prefs.auto?'':prefs.source || 'unselected',excluded:prefs.excluded};
    configQueue=configQueue.then(async()=>{
      if (seq!==configSeq) return;
      try {
        const snapshot=await desktop.configureMusic(options);
        if (seq===configSeq) {configuring=false; lastError='';accept(snapshot);}
      } catch {
        if (seq===configSeq) {configuring=false;available=false;lastError='Связь с Windows прервана. Попробуй снова открыть музыкальную активность.';listener?.();}
      }
    });
    return configQueue;
  }
  function session() {return state.phase==='room' && state.signalingOnline && state.selfId ? auth() : null;}
  async function readBrowser() {
    if(!browser||reading||!prefs.enabled||!session())return;
    clearTimeout(probe);probe=0;
    const controller=reading=new AbortController();
    const peer=session().peerId;
    const result=await browserSession(controller.signal);
    if(controller.signal.aborted||reading!==controller)return;
    reading=null;
    if(!prefs.enabled||session()?.peerId!==peer)return;
    extension=result.available?'ready':'missing';
    probe=setTimeout(()=>{probe=0;void readBrowser();},result.available?5000:20000);
    // The browser extension has no cover, clock, process identifier or URL.
    const item=result.track;
    setTrack(item?{...item,status:'playing',source:item.service==='yandex'?'Яндекс Музыка':'Звук'}:null);
    listener?.();
  }
  function leave(){
    clearTimeout(clock);clearTimeout(probe);clearTimeout(retry);
    reading?.abort();reading=null;
    clock=probe=retry=attempts=0;
    currentPeer='';pending=heartbeat=clearPending=false;
    uploaded=null;lastSent=undefined;problem='';
    if(browser){track=null;extension='idle';syncTicket++;}
  }
  async function publish(force) {
    const credentials=session();
    if (!credentials) return;
    if (currentPeer!==credentials.peerId) {currentPeer=credentials.peerId; lastSent=undefined; uploaded=null;clearPending=false;}
    const ticket=syncTicket, current=track;
    const stillCurrent=()=>session()?.peerId===credentials.peerId && syncTicket===ticket;
    if (!current && !clearPending && (lastSent===null || lastSent===undefined) && !state.participants?.get(credentials.peerId)?.music) return;
    // Native changes drive updates. Only the occasional heartbeat and a reconnect refresh the clock.
    if (!force && lastSent===current && !clearPending) return;
    let payload=null;
    if (current) {
      const {cover,sampledAt,...fields}=current;
      if (fields.positionMs!=null) fields.positionMs=positionAt(current);
      if (!cover) uploaded=null;
      if (cover && uploaded?.cover!==cover) {
        try {const {artworkId}=await call('artwork',{...credentials,data:cover});
          if (!stillCurrent()) return;
          if (/^[a-f0-9]{48}$/.test(artworkId)) uploaded={cover,artworkId};
        } catch {if (!stillCurrent()) return;}
      }
      if (cover && uploaded?.cover===cover) fields.artworkId=uploaded.artworkId;
      payload=fields;
    } else uploaded=null;
    // If the reply is lost the server may still have published the card.
    // Remember to clear it even when the user has already turned sharing off.
    if(payload)clearPending=true;
    const result=await call('local',{...credentials,track:payload});
    if(!result?.ok)throw Error('Не удалось синхронизировать статус.');
    if(currentPeer===credentials.peerId)clearPending=false;
    // Even when consent changed during this request, the next queued operation must clear this track.
    if (currentPeer===credentials.peerId) lastSent=current;
    if (stillCurrent() && result?.artworkMissing && payload?.artworkId) {uploaded=null; lastSent=undefined;}
  }
  function schedule(force=false) {
    if(!supported&&!browser)return;
    if(browser&&prefs.enabled&&!reading&&!probe)void readBrowser();
    clearTimeout(retry);retry=0;
    heartbeat ||= force;pending=true;
    if (busy) return;
    busy=true;
    (async()=>{
      try {
        while (pending) {
          const forceSync=heartbeat; pending=false; heartbeat=false;
          try {
            await publish(forceSync);
            if(session()) {
              attempts=0;
              if(problem){problem='';listener?.();}
            }
          } catch {
            if(session()&&!pending){
              problem=track?'Не удалось показать трек. Попробуем снова.':'Сервер не подтвердил снятие статуса. Повторяем запрос.';
              listener?.();
              retry=setTimeout(()=>schedule(true),Math.min(25000,1200*2**Math.min(5,attempts++)));
            }
          }
        }
      } finally {
        busy=false;
        clearTimeout(clock);
        if(!retry&&track&&session())clock=setTimeout(()=>schedule(true),25000);
      }
    })();
  }
  if (supported) {
    desktop.onMusicChanged(accept);
    if (prefs.enabled) configure();
  }
  if(supported||browser){
    window.addEventListener('storage',e=>{if (e.key===storeKey || e.key===null) {prefs=storedPrefs(storeKey);configure();}});
  }
  function mount(container) {
    const field=key=>container.querySelector(`[data-music-${key}]`);
    let previewBefore, sourceBefore='', exclusionBefore='';
    function paint() {
      for(const input of container.querySelectorAll('[data-music-pref]')) input.checked=prefs[input.dataset.musicPref];
      const enable=container.querySelector('[data-music-pref="enabled"]');
      enable.disabled=!supported&&!browser;
      if(!supported&&!browser){enable.checked=false;enable.closest('label').hidden=true;}
      field('web').hidden=!browser;
      if(browser)enable.closest('label').querySelector('small').textContent='Делиться названием и исполнителем с участниками текущей комнаты.';
      const showOptions = supported && prefs.enabled;
      field('options').hidden = field('source-options').hidden = !showOptions;
      const capability = field('capability');
      capability.textContent = browser?
        (!prefs.enabled?'Показ выключен. Запросов к расширению нет.':
         !session()?'Показ включится после входа в голосовую комнату.':
         extension==='missing'?'Расширение не отвечает. Проверь установку в этом браузере.':
         extension==='idle'?'Проверяем связь с расширением…':
         track?'Участникам комнаты видна эта карточка.':'Расширение подключено. Ждём трек в плеере.')
        : !supported ? (desktop ? 'Для определения музыки обнови Windows-клиент VEYNELO. Здесь видна музыка других участников.' : 'Для показа своего трека открой приложение VEYNELO для Windows. Музыку участников комнаты видно и в браузере.')
        : !prefs.enabled ? 'Поддерживаются Spotify, Яндекс Музыка, Звук, Apple Music и другие плееры с медиасессией Windows.'
        : !available ? 'Windows пока не предоставила медиасессии.'
        : track ? 'Так выглядит твоя карточка для участников комнаты.'
        : 'Включи трек в музыкальном приложении или браузере.';
      if (previewBefore!==track) {field('preview').innerHTML=musicMarkup(track,esc,true); previewBefore=track;}
      const options=new Map(sources.map(s=>[s.id,s.name]));
      for(const id of [...prefs.excluded,prefs.source].filter(Boolean)) if(!options.has(id)) options.set(id,prefs.names[id] || 'Сохранённый плеер');
      const select=field('source'), manual=field('manual'); manual.hidden=prefs.auto;
      const items=Array.from(options);
      const sourceHtml='<option value="">Выбери плеер</option>'+items.filter(([id])=>!prefs.excluded.includes(id)).map(([id,name])=>`<option value="${esc(id)}">${esc(name)}</option>`).join('');
      if (sourceHtml!==sourceBefore) {select.innerHTML=sourceHtml;sourceBefore=sourceHtml;}
      select.value=prefs.source;
      const ex=items.map(([id,name])=>`<label><input type="checkbox" data-music-exclude="${esc(id)}" ${prefs.excluded.includes(id)?'checked':''}> ${esc(name)}</label>`).join('') || '<p class="feature-footnote">Запусти плеер, чтобы он появился здесь.</p>';
      if (ex!==exclusionBefore) {field('exclusions').innerHTML=ex;exclusionBefore=ex;}
      field('result').textContent=lastError||problem;
    }
    function change(event) {
      const input=event.target;
      if (!supported&&!browser || browser&&input.dataset.musicPref!=='enabled') return;
      const next=musicPreferences(prefs);
      if (input.dataset.musicPref) next[input.dataset.musicPref]=input.checked;
      else if(input.matches('[data-music-source]')) next.source=input.value;
      else if(input.matches('[data-music-exclude]')) {
        const id=input.dataset.musicExclude;
        if(input.checked && !next.excluded.includes(id)) next.excluded.push(id);
        else next.excluded=next.excluded.filter(ex=>ex!==id);
        if(next.excluded.includes(next.source)) next.source='';
      } else return;
      const saved=new Set([...next.excluded,next.source]);
      next.names=Object.fromEntries([...saved].filter(Boolean).map(id=>[id,sources.find(s=>s.id===id)?.name || prefs.names[id] || 'Сохранённый плеер']));
      try {localStorage.setItem(storeKey,JSON.stringify(next)); lastError='';}
      catch {lastError='Не удалось сохранить настройки на устройстве.'; if(next.enabled) {paint();return;}}
      prefs=next; configure();paint();
    }
    listener=paint;container.addEventListener('change',change);paint();
    if (supported && prefs.enabled && !available) configure();
    return ()=>{container.removeEventListener('change',change);if(listener===paint)listener=null;};
  }
  return {mount,current:()=>track,sync:schedule,leave};
}

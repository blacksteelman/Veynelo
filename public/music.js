import {musicMarkup, positionAt, safeCover} from './music-card.js';
export {musicMarkup, musicService} from './music-card.js';

const storeKey = 'veynelo-music-preferences-v2';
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
function storedPrefs() {
  try {return musicPreferences(JSON.parse(localStorage.getItem(storeKey)));} catch {return musicPreferences();}
}
function shareable(track,prefs) {
  if (!prefs.enabled || (!prefs.auto && !prefs.source) || !track?.title || track.status === 'stopped' || (prefs.hidePaused && track.status === 'paused')) return null;
  const clean = {service:track.service,source:track.source,title:track.title,artist:track.artist || '',status:track.status === 'paused'?'paused':'playing'};
  if (track.album) clean.album = track.album;
  if (prefs.progress) {
    if (Number.isSafeInteger(track.durationMs) && track.durationMs>0) clean.durationMs=track.durationMs;
    if (Number.isSafeInteger(track.positionMs) && track.positionMs>=0) {clean.positionMs=track.positionMs;clean.sampledAt=track.sampledAt || Date.now();}
  }
  if (prefs.cover && safeCover(track.cover)) clean.cover=track.cover;
  return clean;
}
const toggle=(key,title,copy='')=>`<label class="toggle-row"><span><b>${title}</b>${copy?`<small>${copy}</small>`:''}</span><input type="checkbox" data-music-pref="${key}"><i></i></label>`;
export const musicSettings = `<div class="feature-body music-preferences" data-music-settings>
  ${toggle('enabled','Показывать, что я слушаю','Разрешить VEYNELO брать трек из плеера Windows и показывать его участникам комнаты.')}
  <p class="feature-footnote music-capability" data-music-capability></p>
  <div class="music-preview" data-music-preview></div>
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
  let prefs=storedPrefs(), sources=[], track=null, available=true, configuring=false, configSeq=0;
  let listener=null, lastError='', currentPeer='', lastSent=undefined, uploaded=null;
  let busy=false, pending=false, heartbeat=false, syncTicket=0, configQueue=Promise.resolve();
  const call=(action,body)=>api('/api/music/'+action,{memberKey:memberKey(),...body},{signal:AbortSignal.timeout(12_000)});
  function setTrack(value) {
    if (JSON.stringify(track)===JSON.stringify(value)) return;
    track=value; syncTicket++;
    window.dispatchEvent(new CustomEvent('veynelo-own-music'));
    schedule();
  }
  function accept(snapshot) {
    if (!snapshot || configuring) return;
    available=snapshot.available !== false;
    sources=Array.isArray(snapshot.sources)?snapshot.sources.filter(s=>validId(s?.id) && typeof s.name === 'string'):[];
    setTrack(shareable(snapshot.track,prefs));
    listener?.();
  }
  function configure() {
    const seq=++configSeq;
    configuring=true; setTrack(null); listener?.();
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
  async function publish(force) {
    const credentials=session();
    if (!credentials) return;
    if (currentPeer!==credentials.peerId) {currentPeer=credentials.peerId; lastSent=undefined; uploaded=null;}
    const ticket=syncTicket, current=track;
    const stillCurrent=()=>session()?.peerId===credentials.peerId && syncTicket===ticket;
    if (!current && (lastSent===null || lastSent===undefined) && !state.participants?.get(credentials.peerId)?.music) return;
    // Native changes drive updates. Only the occasional heartbeat and a reconnect refresh the clock.
    if (!force && lastSent===current) return;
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
    const result=await call('local',{...credentials,track:payload});
    // Even when consent changed during this request, the next queued operation must clear this track.
    if (currentPeer===credentials.peerId) lastSent=current;
    if (stillCurrent() && result?.artworkMissing && payload?.artworkId) {uploaded=null; lastSent=undefined;}
  }
  function schedule(force=false) {
    if (!supported) return;
    heartbeat ||= force;pending=true;
    if (busy) return;
    busy=true;
    (async()=>{
      try {
        while (pending) {
          const forceSync=heartbeat; pending=false; heartbeat=false;
          try {await publish(forceSync);} catch {/* Stay in the voice call. Retry on the next heartbeat. */}
        }
      } finally {busy=false;}
    })();
  }
  if (supported) {
    desktop.onMusicChanged(accept);
    if (prefs.enabled) configure();
    setInterval(() => { if (state.phase === 'room' && prefs.enabled) schedule(true); }, 25_000);
    window.addEventListener('storage',e=>{if (e.key===storeKey || e.key===null) {prefs=storedPrefs();configure();}});
  }
  function mount(container) {
    const field=key=>container.querySelector(`[data-music-${key}]`);
    let previewBefore, sourceBefore='', exclusionBefore='';
    function paint() {
      for(const input of container.querySelectorAll('[data-music-pref]')) input.checked=prefs[input.dataset.musicPref];
      container.querySelector('[data-music-pref="enabled"]').disabled=!supported;
      const showOptions = supported && prefs.enabled;
      field('options').hidden = field('source-options').hidden = !showOptions;
      const capability = field('capability');
      capability.textContent = !supported ? (desktop ? 'Для определения музыки обнови Windows-клиент VEYNELO. Здесь видна музыка других участников.' : 'Для показа своего трека открой приложение VEYNELO для Windows. Музыку участников комнаты видно и в браузере.')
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
      field('result').textContent=lastError;
    }
    function change(event) {
      const input=event.target;
      if (!supported) return;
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
  return {mount,current:()=>track,sync:schedule};
}

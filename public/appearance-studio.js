import {portraitSampler,studioDial} from './next/portrait-sampler.js';
import {icon as glyph} from './next/icons.js';
import {initials} from './next/portrait.js';
import {motionLabels,reveal} from './next/move.js';
import {normalizeRoomDesign,normalizeDesign,applyDesign,saveDesign,DESIGN_PRESETS,ATMOSPHERES,bannerData,palettes} from './design.js';
import {bindDropZone} from './ui-hints.js';
import {roomTile,roomMarkLabel} from './brand.js';
import {AVATAR_FRAMES,VOICE_STYLES} from './avatar-visuals.js';
import {openAvatarCrop,cropNote} from './avatar-crop.js';
// Profile & appearance studio. One live preview (the real Avatar component of the
// current user) stays visible on every tab; every change previews immediately,
// Save commits, Cancel/Escape restore the saved state, Reset touches styling only.
const FRAME_COPY={none:['Без рамки','Только фото'],line:['Линия','Тонкий нейтральный контур'],soft:['Акцент','Линия цвета акцента'],gold:['Двойная','Две тонкие линии'],crystal:['Пунктир','Штриховой контур'],cyber:['Скобки','Четыре дуги по углам'],royal:['Свечение','Линия с мягким светом']};
const VOICE_COPY={reactive:['Живое кольцо','Толщина следует за голосом'],quiet:['Спокойное','Ровное кольцо, без движения'],off:['Без кольца','Только статус «говорит»'],wave:['Волны','Круги расходятся от фото'],scan:['Дуга','Две дуги вращаются вокруг'],particles:['Эквалайзер','Столбики под фото']};
const ACCENT_NAMES={violet:'Авто — цвет по имени',blue:'Синий',cyan:'Бирюзовый',green:'Зелёный',amber:'Янтарный',rose:'Розовый'};
const PERFORMANCE_COPY={auto:'Авто',full:'Максимум',balanced:'Баланс',eco:'Экономный'};
const MODE_COPY=[['dark','Тёмная'],['light','Светлая'],['system','Как в системе']];
const SURFACE_NAMES={glass:'Стекло',midnight:'Полночь',oled:'OLED',graphite:'Графит',aurora:'Аврора',olive:'Олива',zone:'Зона',neon:'Неон',terminal:'Терминал',hearth:'Очаг',slate:'Сланец',warm:'Тёплая',ink:'Чернильная'};
const STYLE_DEFAULTS={accent:'violet',frame:'line',motion:'reactive',performance:'auto',focus:true};

export function openAppearanceStudio(ctx,focus=''){
  const {state,esc,icon,avatarMarkup,avatarFileToData,pushProfile,avatarStorage,changeRoom,applyAppearance,saveAppearancePrefs,renderRoom,renderLobby,showToast,resolvedPerformanceMode,PROFILE_ACCENTS,ROOM_EMBLEMS}=ctx;
  const existing=document.querySelector('.profile-studio-bg');
  if(existing){existing.querySelector('#applyAppearanceButton')?.focus();return;}
  const ownerSession=state.selfId;
  const canStyleRoom=state.phase==='room'&&state.selfId===state.roomOwnerId;
  const original={name:state.name,accent:state.uiAccent,frame:state.avatarFrame,motion:state.avatarMotion,avatarData:state.avatarData,performance:state.performanceMode,focus:state.focusSpeaker,roomMood:state.roomMood,roomEmblem:state.roomEmblem,design:{...state.design},roomDesign:{...state.roomDesign}};
  const draft={...original,design:{...original.design},roomDesign:{...original.roomDesign},tab:focus==='avatar'||focus==='profile'?'profile':focus==='room'&&canStyleRoom?'room':'interface',sampleVoice:false};
  const wrap=document.createElement('div');wrap.className='modal-bg profile-studio-bg';
  let returnFocus = document.activeElement;
  while (returnFocus?.shadowRoot?.activeElement) returnFocus = returnFocus.shadowRoot.activeElement;
  let applied=false,saving=false,avatarRequest=0,avatarMessage='';
  const avatarHint = 'PNG, JPG, WebP или GIF до 20 МБ. Можно перетащить на предпросмотр.';
  const reportAvatar = message => {
    avatarMessage = message;
    const status = wrap.querySelector('[data-avatar-status]');
    if (status) status.textContent = message || avatarHint;
  };
  const photos=portraitSampler(wrap);
  const profileOf=(over={})=>({frame:draft.frame,accent:draft.accent,motion:draft.motion,avatarData:'',...over});
  const live=()=>state.phase==='room'&&state.selfId&&state.localTrack?.readyState==='live';
  // Preview visuals do not publish samples or touch the microphone graph.
  const previewPeer=(extra={})=>({
    id:'studio-preview',name:draft.name||'Ты',muted:live()&&!draft.sampleVoice&&state.muted,
    voiceLevel:live()&&!draft.sampleVoice?state.voiceLevel:0,
    previewSpeaking:draft.sampleVoice||Boolean(live()&&!state.muted&&state.speaking),
    profile:profileOf(),...extra
  });
  const sample=(id,profile,speaking)=>avatarMarkup({id:'studio-sample-'+id,name:draft.name||'Ты',
    previewSpeaking:speaking,voiceLevel:0,profile:profileOf(profile)},'studio-sample');
  const pressed=v=>`aria-pressed="${v}"`;

  const previewMarkup=()=>`<div class="studio-scene" data-atmosphere="${draft.design.intensity===0?'void':draft.design.atmosphere}" style="--ambient-strength:${draft.design.intensity/100}">
      <button type="button" class="studio-hero avatar-drop-target" aria-label="Загрузить или заменить фото">${studioDial()}${avatarMarkup(previewPeer(),'studio-hero-avatar')}<span class="studio-drop-copy">${icon('image')}Фото</span></button>
      <b class="studio-hero-name">${esc(draft.name||'Твоё имя')}</b>
      <span class="studio-hero-state">${draft.sampleVoice?'Пример индикатора':live()?(state.muted?'Микрофон выключен':'Кольцо реагирует на голос'):'Так тебя видят в комнате'}</span>
    </div>
    <veynelo-profile-music></veynelo-profile-music>
    <div class="studio-row-preview" aria-hidden="true">${avatarMarkup(previewPeer({id:'studio-row'}),'studio-row-avatar')}<span><b>${esc(draft.name||'Твоё имя')}</b><small>${draft.sampleVoice?'Пример речи':'В голосовом канале'}</small></span></div>
    <label class="studio-switch"><input type="checkbox" data-sample-voice ${draft.sampleVoice?'checked':''}><i></i><span>Пример индикатора речи</span></label>`;

  const profileMarkup=()=>`<section class="studio-section">
      <label class="studio-field"><span>Имя в комнате</span><input id="studioProfileName" maxlength="28" value="${esc(draft.name)}" placeholder="Как тебя называть" autocomplete="nickname"></label>
      <div class="studio-photo"><button type="button" id="uploadAvatar" class="studio-button">${icon('image')}<span>${draft.avatarData?'Заменить фото':'Загрузить фото'}</span></button>${draft.avatarData?'<button type="button" id="removeAvatar" class="studio-link">Убрать фото</button>':''}<input id="avatarFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden>
        <small data-avatar-status role="status">${esc(avatarMessage || avatarHint)}</small></div>
    </section>
    <section class="studio-section"><h4>Рамка</h4><div class="studio-options three">${AVATAR_FRAMES.map(frame=>`<button type="button" class="studio-option" data-frame-pick="${frame}" title="${FRAME_COPY[frame][1]}" ${pressed(draft.frame===frame)}>${sample('frame-'+frame,{frame},false)}<b>${FRAME_COPY[frame][0]}</b><small>${FRAME_COPY[frame][1]}</small></button>`).join('')}</div></section>
    <section class="studio-section"><h4>Акцент<span data-accent-caption></span></h4><div class="studio-accents" role="radiogroup" aria-label="Цвет акцента">${PROFILE_ACCENTS.map(accent=>`<button type="button" class="studio-accent accent-${accent}" data-accent-pick="${accent}" role="radio" aria-checked="${draft.accent===accent}" aria-label="${ACCENT_NAMES[accent]||accent}" title="${ACCENT_NAMES[accent]||accent}"><i></i></button>`).join('')}</div></section>
    <section class="studio-section"><h4>Когда ты говоришь</h4><div class="studio-options three">${VOICE_STYLES.map(motion=>`<button type="button" class="studio-option" data-motion-pick="${motion}" title="${VOICE_COPY[motion][1]}" ${pressed(draft.motion===motion)}>${sample('voice-'+motion,{motion},true)}<b>${VOICE_COPY[motion][0]}</b><small>${VOICE_COPY[motion][1]}</small></button>`).join('')}</div>
      <p class="studio-note" data-style-caption></p></section>`;

  const d=()=>draft.design;
  const interfaceMarkup=()=>`<section class="studio-section"><h4>Тема</h4><div class="studio-segmented" role="radiogroup" aria-label="Тема">${MODE_COPY.map(([id,title])=>`<button type="button" role="radio" data-design-mode="${id}" aria-checked="${d().mode===id}">${title}</button>`).join('')}</div><select data-design="mode" hidden>${MODE_COPY.map(([id,title])=>`<option value="${id}" ${d().mode===id?'selected':''}>${title}</option>`).join('')}</select></section>
    <section class="studio-section"><h4>Палитра</h4><div class="studio-presets">${Object.entries(DESIGN_PRESETS).map(([id,preset])=>`<button type="button" data-design-preset="${id}" style="--swatch:${preset.accent};--sample:${palettes[preset.surface][1]}"><i></i><b>${preset.label}</b></button>`).join('')}<label class="studio-color" title="Свой цвет акцента"><input type="color" data-design="accent" value="${d().accent}" aria-label="Свой цвет акцента" aria-describedby="studioColorHint"><span>Свой цвет</span></label></div><p id="studioColorHint" class="studio-color-hint" hidden></p></section>
    <section class="studio-section"><h4>Атмосфера</h4><div class="studio-options four">${ATMOSPHERES.map(([id,title,hint])=>`<button type="button" class="studio-option" data-ambient-pick="${id}" ${pressed(d().atmosphere===id)}><span class="ambient-sample" data-atmosphere="${id}" style="--ambient-strength:1"></span><b>${title}</b><small>${hint}</small></button>`).join('')}</div>
      <label class="studio-range"><span>Интенсивность</span><output data-design-value="intensity">${d().intensity}%</output><input aria-label="Интенсивность атмосферы" type="range" min="0" max="100" data-design="intensity" value="${d().intensity}" ${d().atmosphere==='void'?'disabled':''}></label></section>
    <section class="studio-section"><h4>Поведение</h4>
      <label class="studio-toggle vn-motion-choice"><span><b>Движение интерфейса</b><small>Системное ограничение движения имеет приоритет.</small></span><select data-design="motionMode">${Object.entries(motionLabels).map(([value,title])=>`<option value="${value}">${title}</option>`).join('')}</select></label>
      <label class="studio-toggle"><span><b>Выделять говорящего</b><small>Активный говорящий заметнее в списке</small></span><input id="focusToggle" type="checkbox" ${draft.focus?'checked':''}><i></i></label>
      <label class="studio-toggle"><span><b>Оформление комнаты</b><small>Принимать общий акцент и обложку, которые задал хозяин</small></span><input type="checkbox" data-design="followRoom" ${d().followRoom?'checked':''}><i></i></label>
      <div class="studio-inline"><span><b>Эффекты</b><small data-performance-status>${esc(PERFORMANCE_COPY[resolvedPerformanceMode(draft.performance)]||'')} сейчас</small></span><div class="studio-segmented small">${Object.entries(PERFORMANCE_COPY).map(([id,title])=>`<button type="button" data-performance-pick="${id}" ${pressed(draft.performance===id)}>${title}</button>`).join('')}</div></div></section>
    <details class="studio-section studio-details"><summary>Тонкая настройка</summary>
      <div class="studio-grid"><label class="studio-field"><span>Поверхности</span><select data-design="surface">${Object.entries(SURFACE_NAMES).map(([v,t])=>`<option value="${v}" ${d().surface===v?'selected':''}>${t}</option>`).join('')}</select></label>
      <label class="studio-field"><span>Плотность</span><select data-design="density">${[['comfortable','Свободная'],['balanced','Обычная'],['dense','Плотная']].map(([v,t])=>`<option value="${v}" ${d().density===v?'selected':''}>${t}</option>`).join('')}</select></label>
      <label class="studio-range"><span>Текст</span><output data-design-value="textSize">${d().textSize} px</output><input aria-label="Размер текста" type="range" min="12" max="18" data-design="textSize" value="${d().textSize}"></label>
      <label class="studio-range"><span>Скругления</span><output data-design-value="radius">${d().radius} px</output><input aria-label="Скругления" type="range" min="4" max="24" data-design="radius" value="${d().radius}"></label></div>
      <div class="studio-photo"><button type="button" class="studio-button" data-design-export>Экспорт стиля</button><button type="button" class="studio-button" data-design-import>Импорт стиля</button><input data-design-file type="file" accept="application/json,.json" hidden><small>Только оформление — без имени, фото и данных комнаты.</small></div>
    </details>`;

  const room=()=>normalizeRoomDesign(draft.roomDesign);
  const roomMarkup=()=>`<section class="studio-section"><h4>Знак комнаты</h4><div class="studio-emblems vx-mark-grid">${ROOM_EMBLEMS.map(mark=>`<button type="button" class="vx-mark-choice" data-studio-emblem="${esc(mark)}" ${pressed(draft.roomEmblem===mark)} aria-label="${esc(roomMarkLabel(mark))}">${roomTile({id:state.roomId,title:state.roomTitle,emblem:mark},{size:'m'})}<small>${esc(roomMarkLabel(mark))}</small></button>`).join('')}</div></section>
    <section class="studio-section"><h4>Обложка и описание</h4><div class="room-cover-preview"><span>ПРЕДПРОСМОТР КОМНАТЫ</span><p></p></div>
      <div class="studio-photo"><button type="button" class="studio-button" data-banner-upload>Загрузить обложку</button><button type="button" class="studio-link" data-banner-remove>Убрать обложку</button><input type="file" accept="image/png,image/jpeg,image/webp" data-banner-file hidden><small>PNG, JPG или WebP до 20 МБ, сжимается автоматически.</small></div>
      <label class="studio-field"><span>Описание</span><textarea maxlength="160" rows="2" data-room-design="description" placeholder="О чём здесь общаемся?">${esc(room().description)}</textarea></label>
      <div class="studio-grid"><label class="studio-field"><span>Общий акцент</span><input type="color" data-room-design="accent" value="${room().accent||d().accent}"></label><label class="studio-range"><span>Положение обложки</span><input type="range" min="0" max="100" data-room-design="position" value="${room().position}"></label><label class="studio-range"><span>Затемнение</span><input type="range" min="20" max="80" data-room-design="dim" value="${room().dim}"></label></div>
      <p class="studio-note">Сохраняется на сервере и сразу меняется у всех участников.</p></section>`;

  const tabs=[['profile','Аватар'],['interface','Оформление'],...(canStyleRoom?[['room','Комната']]:[])];
  if(!tabs.some(([id])=>id===draft.tab))draft.tab='profile';
  wrap.innerHTML=`<section class="profile-studio" role="dialog" aria-modal="true" aria-labelledby="studioTitle">
    <header class="studio-head"><h3 id="studioTitle">${glyph('swatch')}Студия</h3><nav class="studio-tabs" role="tablist" aria-label="Разделы">${tabs.map(([id,title])=>`<button type="button" role="tab" id="vn-tab-${id}" aria-controls="vnStudioForm" data-studio-tab="${id}">${title}</button>`).join('')}</nav><button type="button" id="closeAppearance" class="studio-close" aria-label="Закрыть"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button></header>
    <div class="studio-body"><aside class="studio-preview" aria-label="Предпросмотр"></aside><div class="studio-content" id="vnStudioForm" role="tabpanel"></div></div>
    <footer class="studio-actions"><div class="studio-reset"><button type="button" id="resetAppearance" class="studio-link" title="Тема, фон, рамка, акцент и кольцо речи. Имя и фото не изменятся.">Сбросить оформление</button><small>Тема, фон, рамка, акцент и кольцо речи. Имя и фото не изменятся.</small></div><p class="studio-note studio-save-status" role="status" hidden></p><div class="studio-commit"><button type="button" id="cancelAppearance" class="studio-button">Отмена</button><button type="button" id="applyAppearanceButton" class="studio-primary">${icon('check')}<span>Сохранить</span></button></div></footer>
  </section>`;
  const content=wrap.querySelector('.studio-content'),preview=wrap.querySelector('.studio-preview');
  const saveStatus = wrap.querySelector('.studio-save-status');
  const showSaveStatus = message => {
    saveStatus.hidden = !message;
    saveStatus.textContent = message;
  };

  const previewTheme=()=>{
    const root=document.documentElement;
    root.dataset.accent=draft.accent;root.dataset.fx=resolvedPerformanceMode(draft.performance);root.classList.toggle('focus-speaker',draft.focus);
    applyDesign(draft.design,canStyleRoom?draft.roomDesign:state.roomDesign,state.phase==='room');
  };
  const renderPreview=()=>{
    const example=document.activeElement?.matches('[data-sample-voice]');
    const music=preview.querySelector('veynelo-profile-music');
    preview.innerHTML=previewMarkup();
    if(music)preview.querySelector('veynelo-profile-music')?.replaceWith(music);
    preview.toggleAttribute('data-sample',draft.sampleVoice);
    if(live()&&!draft.sampleVoice){
      preview.querySelectorAll('[data-avatar-peer]').forEach(el=>el.dataset.avatarPeer=state.selfId);
      ctx.syncLevels?.(state.selfId);
    }
    bindPreview();photos(draft.avatarData);
    if(example)preview.querySelector('[data-sample-voice]')?.focus({preventScroll:true});
  };
  let detailsOpen=false;
  const renderTab=()=>{
    const previousDetails=content.querySelector('.studio-details');
    if(previousDetails)detailsOpen=previousDetails.open;
    wrap.dataset.editorTab=draft.tab;
    content.setAttribute('aria-labelledby','vn-tab-'+draft.tab);
    wrap.querySelectorAll('[data-studio-tab]').forEach(el=>{const active=el.dataset.studioTab===draft.tab;el.setAttribute('aria-selected',String(active));el.tabIndex=active?0:-1;});
    content.innerHTML=draft.tab==='room'?roomMarkup():draft.tab==='interface'?interfaceMarkup():profileMarkup();content.scrollTop=0;
    const details=content.querySelector('.studio-details');
    if(details)details.open=detailsOpen;
    bindContent();syncControls();photos(draft.avatarData);reveal(content);
  };
  const syncControls=()=>{
    wrap.querySelectorAll('[data-frame-pick]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.framePick===draft.frame)));
    wrap.querySelectorAll('[data-motion-pick]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.motionPick===draft.motion)));
    for(const el of content.querySelectorAll('[data-accent-pick]')){
      const chosen=el.dataset.accentPick===draft.accent;
      el.setAttribute('aria-checked',String(chosen));el.tabIndex=chosen?0:-1;
    }
    const caption=content.querySelector('[data-style-caption]');
    if(caption)caption.textContent=VOICE_COPY[draft.motion][1]+'. В режиме уменьшенного движения индикатор статичный.';
    const color=content.querySelector('[data-accent-caption]');
    if(color)color.textContent=ACCENT_NAMES[draft.accent];
    wrap.querySelectorAll('[data-performance-pick]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.performancePick===draft.performance)));
    wrap.querySelectorAll('[data-design-mode]').forEach(el=>{
      const on=el.dataset.designMode===d().mode;
      el.setAttribute('aria-checked',String(on));el.tabIndex=on?0:-1;
    });
    wrap.querySelectorAll('[data-ambient-pick]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.ambientPick===d().atmosphere)));
    wrap.querySelectorAll('[data-studio-emblem]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.studioEmblem===draft.roomEmblem)));
    wrap.querySelectorAll('[data-design]').forEach(el=>{const key=el.dataset.design;if(el.type==='checkbox')el.checked=Boolean(d()[key]);else if(String(el.value)!==String(d()[key]))el.value=d()[key];});
    wrap.querySelectorAll('[data-design-value]').forEach(el=>{const key=el.dataset.designValue;el.textContent=`${d()[key]}${key==='intensity'?'%':' px'}`;});
    const intensity=wrap.querySelector('[data-design=intensity]');if(intensity)intensity.disabled=d().atmosphere==='void';
    
    wrap.querySelectorAll('[data-design-preset]').forEach(el=>{
      const preset=DESIGN_PRESETS[el.dataset.designPreset];
      // Custom colour or spacing changes the preset but keeps its surface selected.
      el.setAttribute('aria-current',String(d().surface===preset.surface));
      el.setAttribute('aria-pressed',String(['surface','accent','density','textSize','radius'].every(key=>d()[key]===preset[key])));
    });
    const hint=wrap.querySelector('#studioColorHint');
    if(hint){
      const fixed=d().surface==='terminal'||d().surface==='olive';
      hint.hidden=!fixed;
      hint.textContent=fixed?'У этой палитры фиксированный акцент. Свой цвет можно применить через «Тонкая настройка → Поверхности».':'';
    }
    const status=wrap.querySelector('[data-performance-status]');
    if(status)status.textContent=PERFORMANCE_COPY[resolvedPerformanceMode(draft.performance)]+' сейчас';
    updateCover();
  };
  // Profile changes re-render only what shows the avatar; controls keep focus.
  const profileChanged=()=>{
    renderPreview();
    for(const el of content.querySelectorAll('.studio-option .studio-sample')){
      const {framePick:frame,motionPick:motion}=el.closest('button').dataset;
      const holder=document.createElement('div');
      holder.innerHTML=sample(frame?'frame-'+frame:'voice-'+motion,frame?{frame}:{motion},!frame);
      el.replaceWith(holder.firstElementChild);
    }
    photos(draft.avatarData);syncControls();
  };
  const designChanged=()=>{
    syncControls();
    const scene=preview.querySelector('.studio-scene');
    if(scene){
      scene.dataset.atmosphere=draft.design.intensity===0?'void':draft.design.atmosphere;
      scene.style.setProperty('--ambient-strength',draft.design.intensity/100);
    }
    previewTheme();
  };
  const setDesign=patch=>{draft.design=normalizeDesign({...draft.design,...patch});designChanged();};
  function updateCover(){const el=wrap.querySelector('.room-cover-preview');if(!el)return;const value=room();el.style.backgroundImage=value.banner?`linear-gradient(rgba(8,10,16,${value.dim/100}),rgba(8,10,16,.8)),url("${value.banner}")`:'none';el.style.backgroundPosition=`center ${value.position}%`;el.querySelector('p').textContent=value.description||'Описание комнаты не задано';}

  const loadAvatar = async file => {
    if (!file || saving) return;
    const request = ++avatarRequest;
    const current = () => wrap.isConnected && request === avatarRequest;
    const previousMessage = avatarMessage;
    const upload = wrap.querySelector('#uploadAvatar');
    const restoreUploadFocus = document.activeElement === upload;
    wrap.classList.add('avatar-processing');
    if (upload) upload.disabled = true;
    reportAvatar('Обрабатываем изображение…');
    try {
      const picked = await openAvatarCrop(file);
      if (!current()) return;
      if (!picked) { reportAvatar(previousMessage); return; }
      const avatarData = await avatarFileToData(picked.file);
      if (!current()) return;
      draft.avatarData = avatarData;
      reportAvatar(picked.animated ? cropNote(picked.animated) : 'Фото готово. Нажми «Сохранить», чтобы применить.');
      if (draft.tab === 'profile') renderTab();
      profileChanged();
    } catch (error) {
      if (current()) reportAvatar(error.message || 'Не удалось загрузить фото');
    } finally {
      if (current()) {
        wrap.classList.remove('avatar-processing');
        const button = wrap.querySelector('#uploadAvatar');
        if (button) {
          button.disabled = false;
          if (restoreUploadFocus) button.focus({preventScroll:true});
        }
      }
    }
  };
  function bindPreview(){
    const hero=preview.querySelector('.studio-hero');
    hero?.addEventListener('click',()=>{if(!wrap.querySelector('#avatarFile')){draft.tab='profile';renderTab();}wrap.querySelector('#avatarFile')?.click();});
    bindDropZone(hero,{onFile:loadAvatar,notify:showToast,hint:'Отпусти — это станет аватаром',accept:['image/png','image/jpeg','image/webp','image/gif']});
    preview.querySelector('[data-sample-voice]')?.addEventListener('change',e=>{draft.sampleVoice=e.target.checked;renderPreview();});
  }
  function bindContent(){
    const q=s=>content.querySelector(s),qa=s=>content.querySelectorAll(s);
    q('#studioProfileName')?.addEventListener('input',e=>{draft.name=String(e.target.value||'').slice(0,28);preview.querySelectorAll('.studio-hero-name,.studio-row-preview b').forEach(el=>el.textContent=draft.name.trim()||'Твоё имя');
      for(const el of wrap.querySelectorAll('.avatar-initials'))el.textContent=initials(draft.name||'Ты');
    });
    q('#uploadAvatar')?.addEventListener('click',()=>q('#avatarFile')?.click());
    q('#avatarFile')?.addEventListener('change',e=>loadAvatar(e.target.files?.[0]));
    q('#removeAvatar')?.addEventListener('click',()=>{avatarRequest++;wrap.classList.remove('avatar-processing');draft.avatarData='';avatarMessage='';renderTab();profileChanged();});
    qa('[data-frame-pick]').forEach(el=>el.addEventListener('click',()=>{draft.frame=el.dataset.framePick;profileChanged();}));
    qa('[data-motion-pick]').forEach(el=>el.addEventListener('click',()=>{draft.motion=el.dataset.motionPick;profileChanged();}));
    qa('[data-accent-pick]').forEach(el=>el.addEventListener('click',()=>{draft.accent=el.dataset.accentPick;profileChanged();}));
    content.querySelector('.studio-accents')?.addEventListener('keydown',e=>{const step={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[e.key];if(!step)return;e.preventDefault();const i=(PROFILE_ACCENTS.indexOf(draft.accent)+step+PROFILE_ACCENTS.length)%PROFILE_ACCENTS.length;draft.accent=PROFILE_ACCENTS[i];profileChanged();content.querySelector(`[data-accent-pick="${draft.accent}"]`)?.focus();});
    q('.studio-segmented[role=radiogroup]')?.addEventListener('keydown',event=>{
      const controls=qa('[data-design-mode]');
      const i=[...controls].indexOf(event.target);
      const step={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[event.key];
      if(i<0||!step)return;
      event.preventDefault();const b=controls[(i+step+controls.length)%controls.length];
      b.click();b.focus({preventScroll:true});
    });
    qa('[data-design-mode]').forEach(el=>el.addEventListener('click',()=>setDesign({mode:el.dataset.designMode})));
    qa('[data-ambient-pick]').forEach(el=>el.addEventListener('click',()=>setDesign({atmosphere:el.dataset.ambientPick,intensity:el.dataset.ambientPick!=='void'&&d().intensity===0?40:d().intensity})));
    qa('[data-design]').forEach(el=>el.addEventListener('input',()=>{const key=el.dataset.design;const patch={[key]:el.type==='checkbox'?el.checked:el.value};if(key==='motionMode')patch.motion=el.value!=='disabled';if(key==='intensity'&&Number(el.value)===0)patch.atmosphere='void';setDesign(patch);}));
    qa('[data-design-preset]').forEach(el=>el.addEventListener('click',()=>setDesign(DESIGN_PRESETS[el.dataset.designPreset])));
    qa('[data-performance-pick]').forEach(el=>el.addEventListener('click',()=>{draft.performance=el.dataset.performancePick;syncControls();previewTheme();}));
    q('#focusToggle')?.addEventListener('change',e=>{draft.focus=e.target.checked;previewTheme();});
    q('[data-design-export]')?.addEventListener('click',()=>{const url=URL.createObjectURL(new Blob([JSON.stringify({format:'voxora-style',version:1,design:normalizeDesign(draft.design)},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='voxora-style.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
    q('[data-design-import]')?.addEventListener('click',()=>q('[data-design-file]').click());
    q('[data-design-file]')?.addEventListener('change',async event=>{try{const file=event.target.files[0];if(!file)return;if(file.size>8192)throw new Error('Файл стиля слишком большой.');const data=JSON.parse(await file.text());if(data.format!=='voxora-style'||data.version!==1||!data.design||typeof data.design!=='object')throw new Error('Это не файл стиля VEYNELO.');if(!wrap.isConnected)return;setDesign(normalizeDesign(data.design));showToast('Стиль загружен в предпросмотр. Нажми «Сохранить».','good');}catch(error){showToast(error.message||'Не удалось прочитать стиль','warn');}finally{event.target.value='';}});
    qa('[data-studio-emblem]').forEach(el=>el.addEventListener('click',()=>{draft.roomEmblem=el.dataset.studioEmblem;syncControls();}));
    qa('[data-room-design]').forEach(el=>el.addEventListener('input',()=>{draft.roomDesign=normalizeRoomDesign({...draft.roomDesign,[el.dataset.roomDesign]:el.value});updateCover();previewTheme();}));
    q('[data-banner-upload]')?.addEventListener('click',()=>q('[data-banner-file]').click());
    const loadBanner=async file=>{if(!file)return;const button=q('[data-banner-upload]');if(button){button.disabled=true;button.textContent='Обработка…';}try{const data=await bannerData(file);if(!wrap.isConnected)return;draft.roomDesign={...draft.roomDesign,banner:data};updateCover();previewTheme();}catch(error){showToast(error.message,'warn');}finally{if(button){button.disabled=false;button.textContent='Загрузить обложку';}}};
    q('[data-banner-file]')?.addEventListener('change',async event=>{await loadBanner(event.target.files[0]);event.target.value='';});
    bindDropZone(q('.room-cover-preview'),{onFile:loadBanner,notify:showToast,hint:'Отпусти — это станет обложкой',accept:['image/png','image/jpeg','image/webp']});
    q('[data-banner-remove]')?.addEventListener('click',()=>{draft.roomDesign={...draft.roomDesign,banner:''};updateCover();previewTheme();});
  }

  const restore=()=>{if(!applied){state.name=original.name;applyAppearance();}};
  const close=()=>{
    if(saving){showToast('Сохраняем изменения. Дождись ответа сервера.','neutral');return;}
    restore();document.removeEventListener('keydown',onKey);wrap.remove();if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true});
  };
  const onKey=e=>{
    if(e.defaultPrevented||[...document.querySelectorAll('.modal-bg')].at(-1)!==wrap)return;
    if(e.key==='Escape'){e.preventDefault();close();return;}
    if(e.key!=='Tab')return;
    const controls=[...wrap.querySelectorAll('button,input,select,textarea,summary,[tabindex]')].filter(el=>!el.disabled&&el.tabIndex>=0&&el.getClientRects().length);
    const first=controls[0],last=controls.at(-1);
    if(e.shiftKey&&(document.activeElement===first||!wrap.contains(document.activeElement))){e.preventDefault();last?.focus();}
    else if(!e.shiftKey&&(document.activeElement===last||!wrap.contains(document.activeElement))){e.preventDefault();first?.focus();}
  };
  const nav=wrap.querySelector('.studio-tabs');
  nav.querySelectorAll('[data-studio-tab]').forEach(el=>el.addEventListener('click',()=>{draft.tab=el.dataset.studioTab;renderTab();}));
  nav.addEventListener('keydown',event=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
    const all=[...nav.querySelectorAll('button')],current=all.indexOf(document.activeElement);if(current<0)return;
    event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?all.length-1:(current+(event.key==='ArrowLeft'?-1:1)+all.length)%all.length;
    draft.tab=all[next].dataset.studioTab;renderTab();all[next].focus();
  });
  wrap.querySelector('#closeAppearance').addEventListener('click',close);
  wrap.querySelector('#cancelAppearance').addEventListener('click',close);
  wrap.querySelector('#resetAppearance').addEventListener('click',()=>{
    Object.assign(draft,{...STYLE_DEFAULTS,design:normalizeDesign()});renderTab();profileChanged();designChanged();
    showToast('Оформление сброшено в предпросмотре. Имя и фото не изменились. Нажми «Сохранить», чтобы применить.','neutral');
  });
  wrap.querySelector('#applyAppearanceButton')?.addEventListener('click', async e => {
      if(saving)return;
      if(wrap.classList.contains('avatar-processing')){showSaveStatus('Дождись обработки аватара перед сохранением.');return;}
      showSaveStatus('');
      saving=true;
      const controls=[...wrap.querySelectorAll('button,input,select,textarea')].map(control=>({control,disabled:control.disabled}));
      controls.forEach(({control})=>control.disabled=true);
      wrap.setAttribute('aria-busy','true');
      const button=e.currentTarget; button.disabled = true; button.classList.add('saving');
      const label=button.querySelector('span');if(label)label.textContent='Сохраняем…';
      let roomUpdated = false;
      const signal=AbortSignal.timeout(20000);
      try {
        if (canStyleRoom && (draft.roomEmblem !== original.roomEmblem || JSON.stringify(draft.roomDesign)!==JSON.stringify(original.roomDesign))) {
          if(ownerSession!==state.selfId)throw Error('Комната сменилась. Открой оформление заново.');
          const saved=await changeRoom({mood:draft.roomMood,emblem:draft.roomEmblem,design:draft.roomDesign});
          if(!saved)throw Error('Настройки комнаты не подтверждены. Проверь подключение и права.');
          roomUpdated=true;
        }
        const changed=['name','avatarData','frame','motion','accent'].some(k=>draft[k]!==original[k]);
        state.name=changed ? String(draft.name||'').trim().slice(0,28)||original.name||(state.phase==='room'?'Гость':'') : original.name; state.uiAccent=draft.accent; state.avatarFrame=draft.frame; state.avatarMotion=draft.motion; state.avatarData=draft.avatarData; state.performanceMode=draft.performance; state.focusSpeaker=draft.focus;
        state.design=normalizeDesign(draft.design);
        applyAppearance();
        // The palette belongs to this device. It must still save when
        // signalling is recovering, without reposting the name or avatar.
        if (changed) {
          await pushProfile({signal});
          if(draft.avatarData!==original.avatarData)await avatarStorage(state.avatarData||'');
          localStorage.setItem('voxora-name', state.name);
        }
        saveAppearancePrefs();saveDesign(state.design);applied=true;
        if(changed||roomUpdated||draft.focus!==original.focus){
          if (state.phase === 'room') renderRoom(); else renderLobby();
        }
        document.removeEventListener('keydown',onKey);
        wrap.remove();
        const dest=returnFocus?.isConnected?returnFocus:document.getElementById(returnFocus?.id);
        dest?.focus({preventScroll:true});
        showToast(roomUpdated ? 'Профиль и общий стиль комнаты сохранены' : 'Профиль VEYNELO сохранён', 'good');
      } catch (error) {
        state.name=original.name; state.uiAccent=original.accent; state.avatarFrame=original.frame; state.avatarMotion=original.motion; state.avatarData=original.avatarData; state.performanceMode=original.performance; state.focusSpeaker=original.focus;
        state.design={...original.design};applyAppearance();previewTheme();
        const message=signal.aborted?'Сервер не ответил вовремя. Проверь связь и повтори сохранение.':
          error.name==='QuotaExceededError'?'На устройстве мало места. Освободи место и повтори сохранение.':
          error.name==='SecurityError'?'Хранилище недоступно. Разреши сохранение данных сайта и попробуй снова.':
          error.message || 'Не удалось сохранить оформление';
        showSaveStatus(roomUpdated ? `Комната обновлена. Профиль не сохранён. ${message}` : message);
      } finally {
        saving=false;
        if(wrap.isConnected){
          controls.forEach(({control,disabled})=>control.disabled=disabled);
          wrap.removeAttribute('aria-busy');button.classList.remove('saving');
          if(label)label.textContent='Сохранить';
          if (!saveStatus.hidden) button.focus({preventScroll:true});
        }
      }
    });
  document.body.appendChild(wrap);document.addEventListener('keydown',onKey);
  wrap.addEventListener('mousedown',e=>{if(e.target===wrap)close();});
  renderPreview();renderTab();previewTheme();
  if(focus==='avatar')requestAnimationFrame(()=>wrap.querySelector('#uploadAvatar')?.focus());
  else wrap.querySelector('[data-studio-tab][aria-selected="true"]')?.focus();
}

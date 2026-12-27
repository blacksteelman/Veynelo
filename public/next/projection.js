import {encoderNote} from './encoder-guide.js';
import {reviewMarkup,processMarkup,bindCaptureReview} from './capture-review.js';
import {bindCamera,cameraAvailable} from './camera.js';
import {bindSegments,segments} from './segments.js';
import {icon} from './icons.js';
import {escapeText as esc} from './controls.js';

const modes=[
  ['screen','Универсальный',1080,60,'detail'],
  ['text','Работа и текст',1080,30,'detail'],
  ['gamepad','Игры',1080,60,'motion'],
  ['speed','Быстрое движение',720,60,'motion'],
  ['leaf','Экономия',720,30,'detail'],
  ['zoom','Высокая чёткость',1440,60,'detail'],
];
const cameraModes=[
  ['video','Видеозвонок',720,30,'motion'],
  ['leaf','Экономия',480,30,'motion'],
  ['zoom','Студия',1080,30,'detail'],
  ['speed','Движение',720,60,'motion']
];
function presets(entries,type){
  return `<div class="screen-presets" data-profiles="${type}" data-slot="toggle-group">
    ${entries.map(([glyph,label,h,fps,hint])=>`<button type="button" data-${type}-preset="${h},${fps},${hint}" aria-pressed="false">
      <span data-icon="inline-start">${icon(glyph)}</span><span><b>${label}</b><small>${h}p · ${fps} кадр/с</small></span>${icon('check')}
    </button>`).join('')}
  </div>`;
}
const option = ([value,name]) => `<option value="${value}">${esc(name)}</option>`;
const select = (name,title,entries) => `<label class="feature-field" data-slot="field"><span>${title}</span>
  <span class="vn-pick-one"><select data-screen-${name}>${entries.map(option).join('')}</select>${icon('chevron')}</span></label>`;
function toggle(label,description,attr,disabled=false) {
  return `<label class="toggle-row" data-slot="field" ${attr==='system-audio'?'data-system-row hidden':''}>
    <div><b>${label}</b><span>${description}</span></div>
    <input data-${attr} type="checkbox" role="switch" ${disabled?'disabled':''}><i aria-hidden="true"></i>
  </label>`;
}
export function projectionForm({desktop,capability,codecs,heights}) {
  const selectable=Boolean(capability?.applicationAudio&&desktop?.getApplicationAudioWindows);
  const audio=desktop
    ? toggle('Звук приложения',capability?.applicationAudio ? (desktop.getApplicationAudioWindows?
        'Выбери окно для звука отдельно от источника видео.' : 'Передаётся звук выбранного окна.') :
        'Захват звука доступен с Windows 11 или Windows Server 20348.','share-audio',!capability?.applicationAudio)
    : toggle('Передавать звук','Разреши звук выбранной вкладки в окне браузера.','share-audio')+
      toggle('Разрешить звук системы или окна','Если браузер поддерживает этот режим, зрители могут услышать звонок и уведомления.','system-audio');
  return `<div class="feature-body vn-projection">
    <fieldset class="vn-profiles"><legend>Профиль передачи <span data-vn-manual hidden>Вручную</span></legend>
      ${presets(modes,'screen')}
      ${presets(cameraModes,'camera')}
    </fieldset>
    <div class="vn-source-fields">
      <fieldset data-slot="field-group">
        <legend>Качество видео</legend>
        <div class="screen-config-grid">
          ${select('quality','Разрешение',heights.map(h=>[h,h===2160?'2160p · 4K':h+'p']))}
          ${select('fps','Частота кадров',[30,60,120].map(f=>[f,'до '+f+' кадр/с']))}
          ${select('priority','Приоритет',[['detail','Детали'],['motion','Плавность']])}
          ${select('codec','Кодек',codecs.map(([name])=>[name,({auto:'Авто',H264:'H.264',H265:'HEVC'})[name]||name]))}
        </div>
        <p class="vn-codec-note"></p>
      </fieldset>
      <fieldset data-slot="field-group" class="vn-camera-device">
        <legend>Устройство</legend>
        <div class="screen-config-grid">
          ${select('camera','Камера',[['','По умолчанию']])}
        </div>
        <p id="vnCameraNote" role="status">Микрофон звонка работает отдельно.</p>
      </fieldset>
      <fieldset data-slot="field-group" class="vn-display-audio"><legend>Аудио</legend>${audio}${selectable?processMarkup():''}</fieldset>
    </div>
  </div>
  ${reviewMarkup()}
  <footer class="screen-setup-actions">
    <output aria-live="polite" data-vn-cap></output>
    <span class="vn-private-review">${icon('lock')} Только у тебя</span>
    <div class="vn-capture-actions">
      <button type="button" data-screen-review class="vn-button" hidden>Предпросмотр</button>
      <button type="button" data-screen-start class="vn-button" data-tone="primary">Выбрать и показать ${icon('arrow')}</button>
    </div>
  </footer>`;
}

export function setupProjection({view,profile,codec,calculate,encoders,onStart,onPreview,onCamera,windows,cleanup,valid,replaceCamera=false}) {
  const root=view.wrap;
  const pick=name=>root.querySelector(`[data-screen-${name}]`);
  const audio=root.querySelector('[data-share-audio]');
  const system=root.querySelector('[data-system-audio]');
  audio.onchange=()=>{
    if (!system) return;
    system.closest('label').hidden=!audio.checked;
    if (!audio.checked) system.checked=false;
  };
  const fields={quality:profile.height,fps:profile.fps,priority:profile.priority,codec};
  for (const [key,value] of Object.entries(fields)) {
    const control=pick(key);
    if ([...control.options].some(o=>o.value===String(value))) control.value=String(value);
  }
  const modal=root.querySelector('.screen-options-modal');
  const available=Boolean(onCamera&&cameraAvailable());
  let camera=replaceCamera;
  if(available&&!replaceCamera){
    root.querySelector('h3').insertAdjacentHTML('afterend',segments('vnSourceKind','Источник видео',
      [['display','Экран','screen'],['camera','Камера','video']],'display'));
  }
  const tabs=root.querySelector('#vnSourceKind');
  const remembered={camera:{quality:720,fps:30,priority:'motion',codec:'auto'}};
  const read=()=>({
    source:camera?'camera':'display',
    ...(camera?{deviceId:pick('camera').value}:{}),
    quality:Number(pick('quality').value),fps:Number(pick('fps').value),
    priority:pick('priority').value,codec:pick('codec').value,
    audio:!camera&&audio.checked,systemAudio:!camera&&audio.checked && Boolean(system?.checked)
  });
  const presets=[...root.querySelectorAll('[data-screen-preset],[data-camera-preset]')];
  const preset=b=>b.dataset.screenPreset||b.dataset.cameraPreset;
  const device=pick('camera');
  device.setAttribute('aria-describedby','vnCameraNote');
  const selector=bindCamera(device,root.querySelector('#vnCameraNote'),()=>review.sync());
  let query=0;
  function show() {
    if (!root.isConnected) return;
    const opts=read(),out=calculate(opts);
    for (const b of presets) {
      const match=camera===b.hasAttribute('data-camera-preset')&&[opts.quality,opts.fps,opts.priority].join(',')===preset(b);
      b.setAttribute('aria-pressed',String(match));
    }
    root.querySelector('[data-vn-manual]').hidden=presets.some(b=>b.getAttribute('aria-pressed')==='true');
    const rate=+(out.bitrate/1e6).toFixed(1);
    const note=root.querySelector('.vn-codec-note');
    const current=++query;
    note.textContent=encoderNote(out,opts.codec,encoders.peek(out));
    void encoders.check(out).then(info=>{
      if(root.isConnected&&current===query)note.textContent=encoderNote(out,opts.codec,info);
    });
    root.querySelector('[data-vn-cap]').innerHTML=`<b>${out.width} × ${out.height} · ${out.fps} кадр/с</b>
      <small>До ${String(rate).replace('.',',')} Мбит/с на участника</small>`;
  }
  presets.forEach(b=>b.onclick=()=>{
    const [size,fps,hint]=preset(b).split(',');
    pick('quality').value=size;
    pick('fps').value=fps;
    pick('priority').value=hint;
    show();
  });
  for (const key of Object.keys(fields)) pick(key).addEventListener('change',show);
  function change(source){
    if(!review.idle())return;
    const values=remembered[camera?'camera':'display']={};
    for(const key of Object.keys(fields))values[key]=pick(key).value;
    camera=source==='camera';
    modal.classList.toggle('with-camera',camera);
    for(const [key,value] of Object.entries(remembered[source]))pick(key).value=String(value);
    selector.enable(camera);
    review.reset();
    show();
  }
  if(replaceCamera){
    modal.classList.add('with-camera');
    selector.enable(true);
  }
  const review=bindCaptureReview({view,read,onPreview,onStart,onCamera,windows,selector,valid,replaceCamera,
    cleanup(){selector.enable(false);cleanup();}});
  bindSegments(tabs,change);
  show();
}

export function playerButtons(slot) {
  const names=[
    ['fullscreen',slot.classList.contains('screen-expanded')?'smaller':'expand','На весь экран'],
    ['mini','pip','Мини-плеер'],['draw','draw','Указка'],
    ['more-toggle','more','Ещё'],['fit','zoom'],['pip','pip'],['economy','leaf'],['source-change','switchSource'],['camera','video'],
    ['region','crop'],['marks-allow','pen'],['shot','snap'],['shot-chat','chat'],['popout','front']
  ];
  for (const [name,glyph,short] of names) {
    const button=slot.querySelector(`[data-screen-${name}]`);
    if (!button) continue;
    if (button.querySelector('svg')) continue;
    const label=button.textContent.trim();
    if (!label) continue;
    if (button.closest('[data-screen-more]')) button.setAttribute('role','menuitem');
    button.title=label;
    button.setAttribute('aria-label',label);
    button.innerHTML=icon(glyph)+`<span>${esc(short && label.length>=short.length && name==='draw'?short:label)}</span>`;
  }
}

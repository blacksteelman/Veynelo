import {icon} from './icons.js';
import {escapeText as esc} from './controls.js';

const modes=[
  ['text','Работа и текст',1080,30,'detail'],
  ['gamepad','Игры',1080,60,'motion'],
  ['speed','Быстрое движение',720,60,'motion'],
  ['leaf','Экономия',720,30,'detail'],
  ['zoom','Высокая чёткость',1440,60,'detail'],
];
const option = ([value,name]) => `<option value="${value}">${esc(name)}</option>`;
const select = (name,title,entries) => `<label class="feature-field" data-slot="field"><span>${title}</span>
  <select data-screen-${name}>${entries.map(option).join('')}</select></label>`;
function toggle(label,description,attr,disabled=false) {
  return `<label class="toggle-row" data-slot="field" ${attr==='system-audio'?'data-system-row hidden':''}>
    <div><b>${label}</b><span>${description}</span></div>
    <input data-${attr} type="checkbox" role="switch" ${disabled?'disabled':''}><i aria-hidden="true"></i>
  </label>`;
}
export function projectionForm({desktop,capability,codecs,heights}) {
  const audio=desktop
    ? toggle('Звук приложения',capability?.applicationAudio ? (desktop.getApplicationAudioWindows?
        'После выбора видео укажи отдельное окно для звука.' : 'Передаётся звук выбранного окна.') :
        'Захват звука доступен с Windows 11 или Windows Server 20348.','share-audio',!capability?.applicationAudio)
    : toggle('Передавать звук','Разреши звук выбранной вкладки в окне браузера.','share-audio')+
      toggle('Разрешить звук системы или окна','Если браузер поддерживает этот режим, зрители могут услышать звонок и уведомления.','system-audio');
  return `<div class="feature-body vn-projection">
    <fieldset class="vn-profiles"><legend>Профиль передачи</legend>
      <div class="screen-presets" data-slot="toggle-group">
        ${modes.map(([glyph,label,h,fps,hint])=>`<button type="button" data-screen-preset="${h},${fps},${hint}" aria-pressed="false">
           <span data-icon="inline-start">${icon(glyph)}</span><span><b>${label}</b><small>${h}p · ${fps} кадр/с</small></span>${icon('check')}
        </button>`).join('')}
      </div>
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
      <fieldset data-slot="field-group" class="vn-display-audio"><legend>Аудио</legend>${audio}</fieldset>
    </div>
  </div>
  <footer class="screen-setup-actions">
    <output aria-live="polite" data-vn-cap></output>
    <button type="button" data-screen-start class="vn-button" data-tone="primary">Выбрать источник ${icon('arrow')}</button>
  </footer>`;
}

export function setupProjection({view,profile,codec,calculate,encoders,onStart}) {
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
  const read=()=>({
    quality:Number(pick('quality').value),fps:Number(pick('fps').value),
    priority:pick('priority').value,codec:pick('codec').value,
    audio:audio.checked,systemAudio:audio.checked && Boolean(system?.checked)
  });
  const presets=[...root.querySelectorAll('[data-screen-preset]')];
  function show() {
    if (!root.isConnected) return;
    const opts=read(),out=calculate(opts);
    for (const b of presets) {
      const match=[opts.quality,opts.fps,opts.priority].join(',')===b.dataset.screenPreset;
      b.setAttribute('aria-pressed',String(match));
    }
    const rate=+(out.bitrate/1e6).toFixed(1);
    const note=root.querySelector('.vn-codec-note');
    note.textContent=opts.codec==='auto'?
      'WebRTC выберет совместимый кодек. Частота и размер зависят от нагрузки и источника.' :
      encoders[opts.codec]===false ? 'Возможно программное кодирование. При перегрузке снизим частоту кадров.' :
      'Кодек должен поддерживаться у зрителя. Фактический режим виден в статистике.';
    root.querySelector('[data-vn-cap]').innerHTML=`<b>${out.width} × ${out.height} · ${out.fps} кадр/с</b>
      <small>До ${String(rate).replace('.',',')} Мбит/с на участника</small>`;
  }
  presets.forEach(b=>b.onclick=()=>{
    const [size,fps,hint]=b.dataset.screenPreset.split(',');
    pick('quality').value=size;
    pick('fps').value=fps;
    pick('priority').value=hint;
    show();
  });
  for (const key of Object.keys(fields)) pick(key).addEventListener('change',show);
  pick('start').onclick=()=>{
    const options=read();
    view.close();
    onStart(options);
  };
  show();
}

export function playerButtons(slot) {
  const names=[
    ['fullscreen',slot.classList.contains('screen-expanded')?'smaller':'expand','На весь экран'],
    ['mini','pip','Мини-плеер'],['draw','draw','Указка'],['pause',slot.classList.contains('screen-paused')?'play':'pause',null],
    ['more-toggle','more','Ещё'],['fit','zoom'],['pip','pip'],['economy','leaf'],['source-change','switchSource'],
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

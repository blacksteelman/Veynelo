const styles = `
.voice-rail{
  --voice-line:var(--vx-line,rgba(255,255,255,.1));--voice-button:rgba(255,255,255,.06);
  --voice-hover:rgba(255,255,255,.12);--voice-focus:var(--vx-accent,#ff9c62);
  --voice-good:#3dd68c;--voice-warn:var(--vx-danger,#f05c6c);
  box-sizing:border-box;flex:none;min-width:0;display:grid;gap:7px;padding:9px 8px 8px;
  margin:4px 6px;border:1px solid var(--voice-line);border-radius:12px;
  background:var(--vx-raised,rgba(255,255,255,.04))
}
.voice-rail>.voice-rail-info{display:grid;grid-template-columns:28px minmax(0,1fr);gap:2px 7px;min-width:0;align-items:center}
.voice-rail-info>.voice-rail-emblem{
  display:grid;grid-row:1/3;place-items:center;width:28px;height:28px;border-radius:8px;
  color:var(--voice-focus);background:color-mix(in srgb,var(--voice-focus) 15%,transparent)
}
.voice-rail-emblem svg{width:16px;height:16px}
.voice-rail-info>b,.voice-rail-info>[data-voice-link]{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.voice-rail-info>b{font-size:14px;font-weight:700;line-height:1.2}
.voice-rail-info>[data-voice-link]{font-size:12px;line-height:1.35;color:var(--voice-status,currentColor)}
.voice-rail-info>[data-voice-link]::before{
  content:"";display:inline-block;width:6px;height:6px;margin-right:5px;vertical-align:1px;
  border-radius:50%;background:var(--voice-dot,currentColor)
}
.voice-rail-info>span[data-tone="good"]{--voice-dot:var(--voice-good)}
.voice-rail-info>span[data-tone="retry"]{--voice-dot:#d99236}
.voice-rail>.voice-rail-controls{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}
.voice-rail .voice-rail-controls>button,.voice-rail>.voice-rail-solo{
  box-sizing:border-box;min-width:0;margin:0;border:1px solid var(--voice-line);
  border-radius:8px;background:var(--voice-button);color:inherit;touch-action:manipulation
}
.voice-rail .voice-rail-controls>button{display:grid;place-items:center;align-content:center;gap:3px;height:46px;padding:0 2px}
.voice-rail-controls [data-voice-icon]{display:grid;place-items:center;pointer-events:none}
.voice-rail-controls small{max-width:100%;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:600 12px/1.1 system-ui,sans-serif}
.voice-rail button:not(:disabled):hover{background:var(--voice-hover)}
.voice-rail button:focus-visible{outline:2px solid var(--voice-focus);outline-offset:1px}
.voice-rail button:disabled{opacity:.52}
.voice-rail .voice-rail-controls>button:is([aria-pressed="true"],[data-voice-leave]){color:var(--voice-warn)}
.voice-rail .voice-rail-controls>button[aria-pressed="true"]{background:color-mix(in srgb,var(--voice-warn) 11%,var(--voice-button))}
.voice-rail-controls svg{display:block;width:20px;height:20px;pointer-events:none}
.voice-rail>.voice-rail-solo:not([hidden]){
  display:flex;align-items:center;justify-content:space-between;gap:6px;
  width:100%;padding:5px 8px;font-size:11px;text-align:left
}
.voice-rail [hidden]{display:none!important}
.voice-rail-solo>[data-voice-solo-name]{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.voice-rail-solo>[data-voice-solo-name]::before{content:"Только "}
.voice-rail-solo svg{display:block;width:14px;height:14px;pointer-events:none}
.voice-rail-solo>.voice-rail-solo-icon{display:none}
.voice-rail-solo>.voice-rail-solo-action{flex:none;font-weight:650}
@media (min-width:901px){
  html.vx-nav-folded .andu-channels>.voice-rail{padding:5px;margin-inline:4px}
  html.vx-nav-folded .andu-channels .voice-rail-controls{grid-template-columns:1fr}
  html.vx-nav-folded .andu-channels .voice-rail-controls small{display:none}
  html.vx-nav-folded .andu-channels .voice-rail-controls>button{height:34px}
  html.vx-nav-folded .andu-channels .voice-rail-info{display:none}
  html.vx-nav-folded .andu-channels .voice-rail>.voice-rail-solo:not([hidden]){justify-content:center}
  html.vx-nav-folded .andu-channels .voice-rail-solo>:is([data-voice-solo-name],.voice-rail-solo-action){display:none}
  html.vx-nav-folded .andu-channels .voice-rail-solo>.voice-rail-solo-icon{display:block}
}
`;

export function voiceRailMarkup(icon) {
  return '<section class="voice-rail" aria-label="Текущий звонок">' +
    '<style>' + styles + '</style>' +
    '<div class="voice-rail-info"><span class="voice-rail-emblem" aria-hidden="true">' + icon('headphones') + '</span><b data-voice-room></b><span data-voice-link role="status"></span></div>' +
    '<button type="button" class="voice-rail-solo" data-voice-solo hidden><span data-voice-solo-name></span>' +
      '<span class="voice-rail-solo-action">Слушать всех</span><span class="voice-rail-solo-icon" aria-hidden="true">' + icon('headphones') + '</span></button>' +
    '<div class="voice-rail-controls">' +
      '<button type="button" data-voice-mic aria-label="Микрофон"><span data-voice-icon aria-hidden="true">' + icon('mic') + '</span><small>Микр.</small></button>' +
      '<button type="button" data-voice-sound aria-label="Звук участников"><span data-voice-icon aria-hidden="true">' + icon('headphones') + '</span><small>Звук</small></button>' +
      '<button type="button" data-voice-leave aria-label="Выйти из комнаты" title="Выйти из комнаты"><span data-voice-icon aria-hidden="true">' + icon('leave') + '</span><small>Выйти</small></button>' +
    '</div></section>';
}

function connection(state) {
  const others = Math.max(0, state.participants.size - 1);
  let connected = 0;
  let weak = false;
  for (const [id, link] of state.peers) {
    if (id === state.selfId || !state.participants.has(id) || link.pc?.connectionState !== 'connected') continue;
    connected++;
    weak ||= link.quality === 'poor';
  }

  if (!state.signalingOnline && state.signalingPaused) return ['retry', 'Сервер недоступен'];
  if (!state.signalingOnline) return ['retry', state.signalingRestarting ? 'Ждём запуска сервера' : 'Сервер переподключается'];
  if (!others) return ['wait', 'Ожидание участников'];
  if (connected < others) return ['wait', 'Подключение ' + connected + ' из ' + others];
  return weak ? ['retry', 'Слабая связь'] : ['good', 'Связь установлена'];
}

export function bindVoiceRail(root, state, {icon, canSpeak, toggleMic, holdMic, toggleSound, clearSolo, leave}) {
  const room = root.querySelector('[data-voice-room]');
  const link = root.querySelector('[data-voice-link]');
  const mic = root.querySelector('[data-voice-mic]');
  const sound = root.querySelector('[data-voice-sound]');
  const solo = root.querySelector('[data-voice-solo]');
  const soloName = solo.querySelector('[data-voice-solo-name]');
  solo.addEventListener('click', () => {
    clearSolo();
    sound.focus({preventScroll: true});
  });
  let heldBy = null;

  function release() {
    if (heldBy === null) return;
    heldBy = null;
    holdMic(false);
  }

  function press(source) {
    if (!state.ptt || state.deafened || !canSpeak() || heldBy !== null) return false;
    heldBy = source;
    holdMic(true);
    return true;
  }

  mic.addEventListener('click', () => {
    if (!state.ptt && !state.deafened && canSpeak()) toggleMic();
  });
  mic.addEventListener('pointerdown', event => {
    if (event.button === 0 && press(event.pointerId)) mic.setPointerCapture(event.pointerId);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    mic.addEventListener(type, event => { if (heldBy === event.pointerId) release(); });
  }
  mic.addEventListener('keydown', event => {
    if (!state.ptt || !['Space', 'Enter'].includes(event.code)) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) press(event.code);
  });
  mic.addEventListener('keyup', event => {
    if (heldBy !== event.code) return;
    event.stopPropagation();
    release();
  });
  mic.addEventListener('blur', release);
  sound.addEventListener('click', toggleSound);
  root.querySelector('[data-voice-leave]').addEventListener('click', leave);

  function updateButton(button, active, label, glyph) {
    const pressed = String(active);
    if (button.getAttribute('aria-pressed') !== pressed) button.setAttribute('aria-pressed', pressed);
    if (button.title !== label) {
      button.title = label;
      button.setAttribute('aria-label', label);
    }
    const mark = button.querySelector('[data-voice-icon]');
    if (mark.dataset.glyph !== glyph) {
      mark.dataset.glyph = glyph;
      mark.innerHTML = icon(glyph);
    }
  }

  return function refresh() {
    const name = state.roomTitle || state.roomId;
    if (room.textContent !== name) room.title = room.textContent = name;
    const [tone, status] = connection(state);
    if (link.dataset.tone !== tone) link.dataset.tone = tone;
    if (link.textContent !== status) link.textContent = status;
    const rtts = [...state.peers.values()].map(l => l.rttMs).filter(v => Number.isFinite(v) && v > 0);
    const titleText = rtts.length ? `${status} · ${Math.max(...rtts)} мс` : status;
    if (link.title !== titleText) link.title = titleText;
    const focused = state.participants.get(state.voiceSoloId);
    solo.hidden = !focused;
    if (focused && soloName.textContent !== focused.name) {
      soloName.textContent = focused.name;
      solo.title = 'Слышно только: ' + focused.name + '. Нажми, чтобы слушать всех';
      solo.setAttribute('aria-label', solo.title);
    }
    const locked = state.deafened || !canSpeak();
    mic.disabled = locked;
    updateButton(mic, state.muted, state.deafened ? 'Верни звук, чтобы включить микрофон' :
      locked ? 'Микрофон недоступен в режиме слушателя' :
      state.ptt ? 'Удерживай, чтобы говорить' : state.muted ? 'Включить микрофон' : 'Выключить микрофон', state.muted ? 'micOff' : 'mic');
    updateButton(sound, state.deafened, state.deafened ? 'Вернуть звук' : 'Отключить звук участников', state.deafened ? 'volumeOff' : 'headphones');
  };
}
export function bindCallToolbar(toolbar) {
  toolbar?.addEventListener('keydown', event => {
    if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key) || event.altKey || event.ctrlKey || event.metaKey) return;
    const buttons = [...toolbar.querySelectorAll(':scope > button:not(:disabled)')]
      .filter(button => button.getClientRects().length > 0);
    const index = buttons.indexOf(event.target);
    if (index < 0) return;
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
      : (index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
    event.preventDefault();
    event.stopPropagation();
    buttons[next].focus({preventScroll:true});
  });
}


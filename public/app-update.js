// Desktop auto-update card (bottom corner). 13.0: the update is obligatory.
//  • at start the app updates before it opens (desktop/update-gate.mjs) — this card is for an app that has been open
//    for a long time when a new version appears;
//  • while it downloads the call goes on; when it is ready it is installed at once if the person is not in a room,
//    and right after they leave the room if they are — a conversation is never interrupted. There is no «позже».
// Pure, unit-tested: what to do with a ready update.
export function readyAction({inRoom = false, waitedMs = 0, grace = 5000} = {}) { return inRoom ? 'wait' : waitedMs >= grace ? 'install' : 'countdown'; }
export function installAppUpdateCard({desktop = globalThis.voxoraDesktop, icon = () => '', inRoom = () => false, toast = () => {}, grace = 5000} = {}) {
  if (!desktop?.onUpdateState) return null;
  let card = null, last = null, readySince = 0, timer = 0, installing = false, shown = '';
  const esc = v => String(v ?? '').replace(/[&<>"']/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[ch]));
  function paint(html, key, state) { if (!card) { card = document.createElement('section'); card.className = 'app-update-card'; card.setAttribute('role', 'status'); card.setAttribute('aria-live', 'polite'); document.body.append(card); }
    card.dataset.state = state; if (shown !== key) { shown = key; card.innerHTML = html; } }
  async function install() { if (installing) return; installing = true; clearInterval(timer); timer = 0; const ok = await Promise.resolve(desktop.installUpdate()).catch(() => false); if (!ok) { installing = false; readySince = Date.now(); watch(); } }
  function step() {
    const s = last; if (!s || s.status !== 'ready') return;
    const act = readyAction({inRoom: Boolean(inRoom()), waitedMs: Date.now() - readySince, grace});
    if (act === 'wait') { readySince = Date.now();   // the countdown starts when the person leaves the room
      return paint(`<span class="app-update-mark">${icon('spark')}</span><div><b>VEYNELO ${esc(s.version)} готова</b><small>Поставится сразу после выхода из комнаты — разговор не прервётся.${s.notes ? ' ' + esc(s.notes) : ''}</small></div>`, 'wait' + s.version, 'ready'); }
    paint(`<span class="app-update-mark">${icon('spark')}</span><div><b>VEYNELO ${esc(s.version)} готова</b><small>${esc(s.notes || 'Обновление обязательно.')} Перезапускаю приложение — это займёт несколько секунд.</small></div>`, 'go' + s.version, 'ready');
    if (act === 'install') install();
  }
  const watch = () => { if (!timer) timer = setInterval(step, 1000); };
  function render(s) {
    last = s;
    if (!s || (s.status !== 'downloading' && s.status !== 'ready')) { clearInterval(timer); timer = 0; card?.remove(); card = null; shown = ''; return; }
    if (s.status === 'downloading') { const pct = Math.round((s.progress || 0) * 100);
      shown = ''; return paint(`<span class="app-update-mark">${icon('refresh')}</span><div><b>Скачиваем VEYNELO ${esc(s.version)}</b><small>${pct}% · можно продолжать разговор</small><i class="app-update-bar"><em style="width:${pct}%"></em></i></div>`, 'dl' + pct, 'downloading'); }
    if (!readySince) readySince = Date.now();
    step(); watch();
  }
  desktop.onUpdateState(render);
  desktop.getUpdateState?.().then(render).catch(() => {});
  // why the app opened without updating (the update failed, or the installer did not manage twice)
  desktop.getUpdateNote?.().then(note => { if (note) toast(note, 'warn'); }).catch(() => {});
  return {render};
}

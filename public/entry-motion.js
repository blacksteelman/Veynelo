// Entrances (12.0): the first screen after the launch splash comes in with one short movement, and joining a room
// shows its name for a second. «Терминал» and «Зона» keep their own door / location entrance (terminal-world.js).
// Nothing here blocks input, and nothing plays with animations off, in the economy mode or with reduced motion.

// Pure, unit-tested: which entrance to play.
export function entranceFor({design = '', motion = 'on', fx = '', reduced = false, wasInRoom = false, inRoom = false, first = false} = {}) {
  if (motion === 'off' || fx === 'eco' || reduced) return '';
  if (first) return 'first';
  if (inRoom && !wasInRoom) return design === 'terminal' || design === 'zone' ? '' : 'room';
  return '';
}

export function installEntryMotion({doc = document} = {}) {
  const root = doc.documentElement, app = doc.getElementById('app'); if (!app) return null;
  const facts = () => ({design: root.dataset.design, motion: root.dataset.motion, fx: root.dataset.fx || '', reduced: Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches)});
  let first = true, inRoom = false, goneTimer = 0;
  function roomCard() {
    if (root.classList.contains('vx15')) return;
    const title = (doc.querySelector('.room-header h1,.room-header h2,.room-header .room-title')?.textContent || '').trim().slice(0, 60);
    if (!title) return;
    const el = doc.createElement('div'); el.className = 'vx-room-enter'; el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<div><i></i><b></b><small>Входим в комнату</small></div>'; el.querySelector('b').textContent = title;
    doc.body.append(el); setTimeout(() => el.remove(), 750);
  }
  function check() {
    if (first) {
      if (app.querySelector('.vx-boot') || !app.children.length) return;
      first = false; inRoom = Boolean(doc.querySelector('#leave'));
      if (entranceFor({...facts(), first: true})) { root.classList.add('vx-first'); setTimeout(() => root.classList.remove('vx-first'), 800); }
      return;
    }
    const now = Boolean(doc.querySelector('#leave'));
    // The room is redrawn now and then (its controls disappear for a moment): only a real absence counts as leaving.
    if (!now) { if (inRoom && !goneTimer) goneTimer = setTimeout(() => { goneTimer = 0; if (!doc.querySelector('#leave')) inRoom = false; }, 1500); return; }
    if (goneTimer) { clearTimeout(goneTimer); goneTimer = 0; }
    if (entranceFor({...facts(), wasInRoom: inRoom, inRoom: true}) === 'room' && !doc.querySelector('.modal-bg')) roomCard();
    inRoom = true;
  }
  new MutationObserver(check).observe(app, {childList: true, subtree: true});
  check();
  return {check};
}

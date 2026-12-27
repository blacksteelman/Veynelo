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
    // Keep the room name in its header, even on a fast reconnect.
    // A second title overlay hid both the field hint and the invite button.
    const tile=doc.getElementById('roomCenterHeader');
    if(tile?.animate)tile.animate([{scale:'.93'},{scale:'1'}],{duration:160,easing:'ease-out'});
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
  new MutationObserver(check).observe(app, {childList: true});
  check();
  return {check};
}

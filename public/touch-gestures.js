// 14.0 К2: gestures on the phone. Sideways in a room — the channels (from the left) and the people (from the right);
// down on the top of a window — close it. The very edges of the screen are left to the system (back / forward in the browser).
export const EDGE_GUARD = 24, SWIPE_MIN = 70, SWIPE_OFF_AXIS = 45, SWIPE_MS = 700, PULL_MIN = 90;
// what a finished horizontal move means; open = '' | 'channels' | 'members'
export function swipeIntent({dx = 0, dy = 0, dt = 0, startX = 0, width = 390, open = ''} = {}) {
  if (dt > SWIPE_MS || Math.abs(dx) < SWIPE_MIN || Math.abs(dy) > SWIPE_OFF_AXIS) return '';
  if (startX < EDGE_GUARD || startX > width - EDGE_GUARD) return '';      // the system's own gesture
  if (dx > 0) return open === 'members' ? 'close' : open === '' ? 'channels' : '';
  return open === 'channels' ? 'close' : open === '' ? 'members' : '';
}
export function pullIntent({dx = 0, dy = 0, dt = 0, scrolled = 0} = {}) { return dt <= SWIPE_MS && dy >= PULL_MIN && Math.abs(dx) <= SWIPE_OFF_AXIS && scrolled <= 0 ? 'close' : ''; }
const BUSY = 'input,textarea,select,[contenteditable],.field-person,.field-pop,[draggable=true],.volume-row,input[type=range],.screen-player,video,.vox-chat-messages,.channel-messages';
export function installTouchGestures({doc = document, win = window, inRoom = () => false, openPanel = () => '', setPanel = () => {}} = {}) {
  let start = null;
  doc.addEventListener('touchstart', e => {
    if (e.touches.length !== 1) { start = null; return; }
    const t = e.touches[0], target = e.target, modal = target.closest?.('.modal-bg .modal'), head = modal && target.closest('header');
    start = {x: t.clientX, y: t.clientY, at: Date.now(), modal: head ? modal : null, busy: !head && Boolean(target.closest?.(BUSY)), inModal: Boolean(modal)};
  }, {passive: true});
  doc.addEventListener('touchend', e => {
    const s = start; start = null; if (!s || !e.changedTouches.length) return;
    const t = e.changedTouches[0], dx = t.clientX - s.x, dy = t.clientY - s.y, dt = Date.now() - s.at;
    if (s.modal) { if (pullIntent({dx, dy, dt, scrolled: s.modal.scrollTop}) === 'close') (s.modal.querySelector('#closeModal,[data-close],header button[aria-label="Закрыть"],header button[aria-label^="Закрыть"]') || s.modal.querySelector('header button'))?.click(); return; }
    if (s.busy || s.inModal || !inRoom() || win.innerWidth > 760) return;
    const intent = swipeIntent({dx, dy, dt, startX: s.x, width: win.innerWidth, open: openPanel()});
    if (intent) setPanel(intent === 'close' ? '' : intent);
  }, {passive: true});
  doc.addEventListener('touchcancel', () => { start = null; }, {passive: true});
}

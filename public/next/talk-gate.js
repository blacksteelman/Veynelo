// Keys, mouse and touch can overlap. Only the last release closes a live
// microphone. Each physical source owns one hold and a release is idempotent.
export function talkGate({enabled, open, close}) {
  const held = new Set();
  function press(source) {
    if (!enabled() || held.has(source)) return false;
    if (!held.size && !open()) return false;
    held.add(source);
    return true;
  }
  function release(source) {
    if (!held.delete(source)) return false;
    if (!held.size) close(true);
    return true;
  }
  function reset() {
    held.clear();
    close(false);
  }
  return {press, release, reset, clear: () => held.clear()};
}

const plain = e => !(e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.isComposing);
const controls = 'button,summary,a[href],input,select,textarea,audio[controls],video[controls],' +
  '[role=button],[role=switch],[role=slider],[role=menuitem],[role=tab],[role=checkbox],[role=option]';

// Empty is an intentional unbinding. A focused control owns its Space key.
// Don't turn a system shortcut or text input into a microphone command.
export function talkShortcut(event, binding) {
  if (!binding || binding !== event.code || !plain(event) || event.repeat || event.defaultPrevented) return false;
  const target = event.target;
  if (target?.isContentEditable || target?.closest?.('input,textarea,select,[role=textbox],[role=searchbox]')) return false;
  return binding !== 'Space' || !target?.closest?.(controls);
}

// Release in capture, before a newly focused widget can swallow the keyup.
// Always make the last decision against current room and permission state.
export function watchReleases(root, gate) {
  root.addEventListener('keyup', e => {
    if (gate.release(e.code)) e.preventDefault();
  }, true);
  for (const type of ['pointerup','pointercancel']) {
    root.addEventListener(type, e => gate.release(e.pointerId), true);
  }
}

// A focused microphone is a genuine hold control even when the shortcut is
// unassigned. Other controls retain their standard Space / Enter behaviours.
export function bindTalkButton(button, gate, active, {capture = false} = {}) {
  if (!button) return;
  const focusedHolds=new Set();
  // A pointer click must not leave an implicit Space hold on the microphone
  // (especially after the user has turned off the global in-window shortcut).
  button.addEventListener('click', event => {
    if(event.detail>0 && !focusedHolds.size && button.ownerDocument?.activeElement===button)button.blur();
  });
  button.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !active() || !gate.press(event.pointerId)) return;
    if (capture) {
      try { button.setPointerCapture(event.pointerId); }
      catch { gate.release(event.pointerId); }
    }
  });
  button.addEventListener(capture ? 'lostpointercapture' : 'pointerleave',
    event => gate.release(event.pointerId));
  button.addEventListener('keydown', event => {
    if (!active() || !['Space','Enter','NumpadEnter'].includes(event.code)) return;
    event.preventDefault();
    event.stopPropagation();
    if (plain(event) && !event.repeat && gate.press(event.code)) focusedHolds.add(event.code);
  });
  button.addEventListener('keyup',event=>focusedHolds.delete(event.code));
  button.addEventListener('blur', () => {
    for (const key of focusedHolds) gate.release(key);
    focusedHolds.clear();
  });
}

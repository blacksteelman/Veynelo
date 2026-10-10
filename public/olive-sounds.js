// «Олива»: the whole interface answers like an old game menu — a tick under the pointer, a thunk on a press,
// a sweep when a window opens or closes, a detent on a slider. All of it is synthesized (theme-sounds.js);
// nothing here is a recording. Works through the shadow roots of the new screens (composedPath).

// what counts as "a thing one can press" for the menu sounds
export const PRESSABLE = 'button,a[href],[role=button],[role=tab],[role=menuitem],[role=option],summary,select,input[type=checkbox],input[type=radio],label.toggle-row';
// pure: which cue an event on this element asks for ('' — none)
export function cueFor(type, el) {
  if (!el || el.disabled || el.getAttribute?.('aria-disabled') === 'true') return '';
  if (type === 'over') return 'theme-hover';
  if (type === 'press') return el.matches?.('[role=tab],[data-settings-tab],.h15-tabs button') ? 'theme-tab' : 'theme-select';
  if (type === 'slide') return 'theme-hover';
  return '';
}
export function installOliveSounds({tone, doc = document, on = () => doc.documentElement.dataset.design === 'olive'} = {}) {
  const pressable = e => { for (const n of e.composedPath?.() || []) { if (n.matches?.(PRESSABLE)) return n; if (n === doc) break; } return null; };
  let under = null, slideAt = 0;
  doc.addEventListener('pointerover', e => { if (!on() || e.pointerType === 'touch') return; const el = pressable(e); if (el === under) return; under = el; const cue = cueFor('over', el); if (cue) tone(cue); }, {capture: true, passive: true});
  doc.addEventListener('pointerdown', e => { if (!on() || e.button) return; const cue = cueFor('press', pressable(e)); if (cue) tone(cue); }, {capture: true, passive: true});
  doc.addEventListener('keydown', e => { if (!on() || (e.key !== 'Enter' && e.key !== ' ') || e.repeat) return; const el = (e.composedPath?.() || [])[0]; if (el?.matches?.(PRESSABLE)) { const cue = cueFor('press', el); if (cue) tone(cue); } }, {capture: true, passive: true});
  doc.addEventListener('input', e => { if (!on()) return; const el = (e.composedPath?.() || [])[0]; if (el?.type !== 'range') return; const now = performance.now(); if (now - slideAt < 70) return; slideAt = now; tone(cueFor('slide', el)); }, {capture: true, passive: true});
  // a window or a page opens / closes
  const WINDOW = '.modal-bg,.channel-sheet,.o15-shell,.notify-center';
  new MutationObserver(records => {
    if (!on()) return; let up = false, down = false;
    for (const r of records) { for (const n of r.addedNodes) if (n.nodeType === 1 && n.matches?.(WINDOW)) up = true; for (const n of r.removedNodes) if (n.nodeType === 1 && n.matches?.(WINDOW)) down = true; }
    if (up) tone('theme-menu-up'); else if (down) tone('theme-menu-down');
  }).observe(doc.body, {childList: true});
  const app = doc.getElementById('app'); if (app && app !== doc.body) new MutationObserver(records => {
    if (!on()) return; let up = false, down = false;
    for (const r of records) { for (const n of r.addedNodes) if (n.nodeType === 1 && n.matches?.(WINDOW)) up = true; for (const n of r.removedNodes) if (n.nodeType === 1 && n.matches?.(WINDOW)) down = true; }
    if (up) tone('theme-menu-up'); else if (down) tone('theme-menu-down');
  }).observe(app, {childList: true});
}

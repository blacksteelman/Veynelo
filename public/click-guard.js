// A press must not be lost when the screen is redrawn under the finger (12.1).
// The app redraws parts of the page when something changes (a person came in, the server answered, a message arrived).
// If that happens between "button down" and "button up", the browser sees two different elements and sends no click:
// the button "works from the second time". Here: when a press ended on the same spot, no click came and the pressed
// element was replaced by the same button (same id, or same kind, name and text), the click is delivered to the new one.

// Pure, unit-tested: what identifies a button across a redraw.
export function buttonSignature(el) {
  if (!el) return '';
  if (el.id) return '#' + el.id;
  const data = Object.entries(el.dataset || {}).filter(([k]) => k !== 'qaKey').map(([k, v]) => k + '=' + v).sort().join('&');
  const text = String(el.getAttribute?.('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  return [el.tagName, typeof el.className === 'string' ? el.className.trim().split(/\s+/).filter(c => !/^(is-|active|selected|hover)/.test(c)).sort().join('.') : '', data, text].join('|');
}
// Pure, unit-tested: should the lost press be delivered?
export function shouldRedeliver({clicked = false, stillThere = true, moved = 0, held = 0, sameButton = false, disabled = false} = {}) {
  return !clicked && !stillThere && moved <= 6 && held <= 1500 && sameButton && !disabled;
}

const PRESSABLE = 'button,[role=button],a[href],label,summary,[role=tab],[role=menuitem]';
export function installClickGuard({doc = document, onRedeliver = () => {}} = {}) {
  // A retained button also retains its detached panel, its listeners and
  // any media previews. A press exists only until delivery or cancellation.
  let down = null, expiry;
  function release() {
    if (!down) return;
    clearTimeout(expiry);
    down = null;
  }
  doc.addEventListener('pointerdown', e => {
    release();
    if (e.button !== 0 || !e.isPrimary) return;
    const el = e.target?.closest?.(PRESSABLE);
    if (!el) return;
    down = {node: el, pointer: e.pointerId, sig: buttonSignature(el), x: e.clientX, y: e.clientY, at: performance.now()};
    expiry = setTimeout(release, 1501);
  }, true);
  doc.addEventListener('click', release, true);
  doc.addEventListener('pointercancel', e => {
    if (down && e.pointerId === down.pointer) release();
  }, true);
  doc.defaultView?.addEventListener('blur', release);
  doc.addEventListener('pointerup', e => {
    const d = down;
    if (!d || e.pointerId !== d.pointer || e.button !== 0) return;
    const moved = Math.hypot(e.clientX - d.x, e.clientY - d.y), held = performance.now() - d.at, x = e.clientX, y = e.clientY;
    // The click event (if any) comes right after pointerup: look once it had its chance.
    setTimeout(() => {
      if (d !== down) return;
      release();
      const now = doc.elementFromPoint(x, y)?.closest?.(PRESSABLE);
      if (!shouldRedeliver({stillThere: d.node.isConnected, moved, held, sameButton: Boolean(now) && buttonSignature(now) === d.sig, disabled: Boolean(now?.disabled || now?.getAttribute?.('aria-disabled') === 'true')})) return;
      onRedeliver(d.sig); now.click();
    }, 0);
  }, true);
  return {last: () => down};
}

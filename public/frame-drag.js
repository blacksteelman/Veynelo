// 14.0.1: the window's drag strip no longer lies over buttons. It used to be one invisible band across the top 34 px with
// buttons "cut out" by a style rule — and the cut-out did not hold: only the lower part of a header button could be pressed.
// Now the band is built from pieces placed only in the gaps between pressable things, so nothing depends on that rule.
export const PRESSABLE = 'button,a[href],input,select,textarea,summary,label,[role=button],[role=tab],[role=slider],[tabindex]:not([tabindex="-1"]),[contenteditable=true]';
// width: of the window; blockers: [{left, right}] of pressable things that reach into the band. Returns [{left, width}].
export function dragSegments(width, blockers = [], {pad = 6, min = 16} = {}) {
  const spans = blockers.map(b => [Math.max(0, Math.floor(b.left) - pad), Math.min(width, Math.ceil(b.right) + pad)]).filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
  const out = []; let at = 0;
  for (const [a, b] of spans) { if (a - at >= min) out.push({left: at, width: a - at}); at = Math.max(at, b); }
  if (width - at >= min) out.push({left: at, width: width - at});
  return out;
}
export function installFrameDrag({doc = document, win = window, bandHeight = () => 34} = {}) {
  let strip = doc.getElementById('vxFrameDrag');
  if (!strip) { strip = doc.createElement('div'); strip.id = 'vxFrameDrag'; strip.setAttribute('aria-hidden', 'true'); doc.body.append(strip); }
  let last = '', timer = 0;
  const paint = () => {
    timer = 0; const h = bandHeight(), width = win.innerWidth, blockers = [];
    for (const el of doc.querySelectorAll(PRESSABLE)) {
      if (strip.contains(el)) continue; const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || r.top >= h || r.bottom <= 0 || r.right <= 0 || r.left >= width) continue;
      const cs = win.getComputedStyle(el); if (cs.visibility === 'hidden' || cs.pointerEvents === 'none' || cs.display === 'none') continue;
      blockers.push({left: r.left, right: r.right});
    }
    const segs = dragSegments(width, blockers), sig = h + '|' + segs.map(s => s.left + ':' + s.width).join(',');
    if (sig === last) return; last = sig;
    strip.replaceChildren(...segs.map(s => { const d = doc.createElement('i'); d.className = 'vx-drag-seg'; d.style.left = s.left + 'px'; d.style.width = s.width + 'px'; return d; }));
  };
  const soon = () => { if (!timer) timer = setTimeout(paint, 120); };
  win.addEventListener('resize', soon);
  new MutationObserver(soon).observe(doc.body, {childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden', 'style']});
  setInterval(soon, 1500); paint();
  return {paint};
}

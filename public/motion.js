// Short, bounded entrances. Meter updates never restart these animations.
export function motionAllowed(root = document.documentElement) {
  return root.dataset.motion !== 'off' && root.dataset.fx !== 'eco'
    && !root.ownerDocument.hidden
    && !root.ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}
export function animateArrival(elements, {stagger = 35} = {}) {
  for (const [index, element] of Array.from(elements).entries()) {
    if (!element?.animate || !motionAllowed(element.ownerDocument.documentElement)) continue;
    const animation = element.animate(
      [{opacity: 0, translate: '0 8px'}, {opacity: 1, translate: '0 0'}],
      {duration: 260, delay: Math.min(index, 5) * stagger, easing: 'cubic-bezier(.2,.7,.2,1)'}
    );
    animation.id = 'voxora-entry';
  }
}
// One closing gesture for every dialog and popover: the backdrop fades, the panel sinks slightly.
// The real node is removed synchronously (app logic and tests see it closed at once). What fades
// is a frozen copy: computed styles inlined, then every class, id and data hook stripped, so no
// selector in the app can ever find it. Pseudo-elements are not copied; it lives ~170 ms.
const FROZEN = ['display','position','top','right','bottom','left','width','height','min-width','min-height','max-width','max-height',
  'margin-top','margin-right','margin-bottom','margin-left','padding-top','padding-right','padding-bottom','padding-left','box-sizing',
  'flex-grow','flex-shrink','flex-basis','flex-direction','flex-wrap','align-items','align-self','align-content','justify-content','justify-items',
  'row-gap','column-gap','grid-template-columns','grid-template-rows','grid-column','grid-row','overflow-x','overflow-y',
  'color','background-color','background-image','background-size','background-position','background-repeat',
  'border-top','border-right','border-bottom','border-left','border-top-left-radius','border-top-right-radius','border-bottom-left-radius','border-bottom-right-radius',
  'box-shadow','opacity','font-family','font-size','font-weight','font-style','line-height','letter-spacing','text-align','text-transform','text-decoration-line',
  'white-space','text-overflow','overflow-wrap','word-break','visibility','transform','z-index','object-fit','backdrop-filter','fill','stroke','stroke-width','vertical-align','list-style-type'];
function freeze(source) {
  const view = source.ownerDocument.defaultView, ghost = source.cloneNode(true);
  const from = [source, ...source.querySelectorAll('*')], to = [ghost, ...ghost.querySelectorAll('*')], scrolls = [];
  from.forEach((el, i) => {
    const copy = to[i], style = view.getComputedStyle(el);
    for (const prop of FROZEN) copy.style.setProperty(prop, style.getPropertyValue(prop));
    copy.style.setProperty('animation', 'none'); copy.style.setProperty('transition', 'none');
    for (const attr of [...copy.attributes]) if (attr.name === 'class' || attr.name === 'id' || attr.name === 'for' || attr.name.startsWith('data-') || attr.name.startsWith('aria-') || attr.name === 'role' || attr.name === 'name') copy.removeAttribute(attr.name);
    if (el.scrollTop || el.scrollLeft) scrolls.push([copy, el.scrollTop, el.scrollLeft]);
    if ('value' in el && typeof el.value === 'string' && 'value' in copy) copy.value = el.value;
  });
  ghost.inert = true; ghost.setAttribute('aria-hidden', 'true'); ghost.classList.add('vx-ghost'); ghost.style.pointerEvents = 'none';
  return {ghost, scrolls};
}
function fadeGhost(source, {host, panel = el => el, duration = 170} = {}) {
  const {ghost, scrolls} = freeze(source);
  host.append(ghost);
  for (const [el, top, left] of scrolls) { el.scrollTop = top; el.scrollLeft = left; }
  const inner = panel(ghost);
  const fade = ghost.animate([{opacity: 1}, {opacity: 0}], {duration, easing: 'ease', fill: 'forwards'});
  inner?.animate?.([{translate: '0 0', scale: '1'}, {translate: '0 8px', scale: '.985'}], {duration, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards'});
  fade.finished.then(() => ghost.remove(), () => ghost.remove());
  setTimeout(() => ghost.remove(), duration + 250); // windows that paint no frames never finish animations
}
export function fadeOutClone(source, {host = source.parentElement, duration = 160} = {}) {
  if (!host || !source.isConnected || !source.animate || !motionAllowed(source.ownerDocument.documentElement)) return;
  fadeGhost(source, {host, duration});
}
export function installExitMotion(doc = document) {
  const patch = bg => {
    if (bg.__exitMotion) return; bg.__exitMotion = true;
    const native = bg.remove;
    bg.remove = function () {
      if (this.isConnected && this.animate && motionAllowed(doc.documentElement)) {
        try { fadeGhost(this, {host: doc.body, panel: ghost => ghost.firstElementChild}); } catch {}
      }
      return native.call(this);
    };
  };
  const scan = node => { if (node.nodeType === 1 && node.classList.contains('modal-bg')) patch(node); };
  for (const node of doc.body.children) scan(node);
  new doc.defaultView.MutationObserver(records => { for (const r of records) r.addedNodes.forEach(scan); }).observe(doc.body, {childList: true});
}
export function stopEntranceMotion(root = document.documentElement) {
  for (const animation of root.ownerDocument.getAnimations?.() || []) {
    if (animation.id === 'voxora-entry') animation.cancel();
  }
}

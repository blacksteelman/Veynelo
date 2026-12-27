// 14.0 В3: the width of the left panel is changed by dragging its right edge and is remembered; a double click
// returns the usual width. No handle element: the edge itself is the handle (the panel is redrawn often).
export const NAV_DEFAULT = 208, NAV_MIN = 176, NAV_MAX = 360, NAV_FOLDED = 64, NAV_KEY = 'voxora-nav-width';
export function clampNav(px, viewport = 1280) {
  const v = Math.round(Number(px)); if (!Number.isFinite(v)) return NAV_DEFAULT;
  if (v < 130) return NAV_FOLDED;   // dragged past the half: icons only
  return Math.max(NAV_MIN, Math.min(v, NAV_MAX, Math.max(NAV_MIN, Math.round(viewport * .3))));
}
export function nearEdge(x, rect, slack = 5) { return Boolean(rect) && rect.width > 40 && Math.abs(x - rect.right) <= slack; }
export function installNavWidth({doc = document, win = window, storage = localStorage} = {}) {
  const root = doc.documentElement, panel = () => doc.querySelector('.v55-sidebar, .andu-channels');
  const apply = px => {
    for (const key of ['--desk-nav','--vn-nav-user']) {
      if(px===NAV_DEFAULT)root.style.removeProperty(key);
      else if(root.style.getPropertyValue(key)!==px+'px')root.style.setProperty(key,px+'px');
    }
    root.classList.toggle('vx-nav-folded',px===NAV_FOLDED);
  };
  const wide = () => win.innerWidth > 900;
  let saved = NAV_DEFAULT; try { saved = clampNav(storage.getItem(NAV_KEY) || NAV_DEFAULT, Math.max(1280,win.innerWidth)); } catch {}
  const sync = () => apply(wide() ? clampNav(saved, win.innerWidth) : NAV_DEFAULT); sync(); win.addEventListener('resize', sync);
  doc.addEventListener('click',e=>{
    if(!e.target.closest?.('[data-vn-unfold-nav]'))return;
    saved=NAV_DEFAULT;
    try{storage.removeItem(NAV_KEY);}catch{}
    sync();
    doc.querySelector('#vnGoHome,#mainVoiceChannel')?.focus({preventScroll:true});
    win.dispatchEvent(new Event('resize'));
  });
  let drag = null, frame=0, pendingX=0;
  const probe=()=>{
    frame=0;
    if(drag)return;
    const possible=pendingX>=NAV_FOLDED-6&&pendingX<=NAV_MAX+6&&wide();
    const hit=possible&&!doc.querySelector('.modal-bg')&&nearEdge(pendingX,panel()?.getBoundingClientRect());
    root.classList.toggle('vx-nav-edge',Boolean(hit));
  };
  doc.addEventListener('pointermove', e => {
    if (drag) { const px = clampNav(drag.start + (e.clientX - drag.x), win.innerWidth); saved = px; apply(px); return; }
    if(e.pointerType==='touch')return;
    pendingX=e.clientX;
    if((pendingX>NAV_MAX+6||pendingX<NAV_FOLDED-6)&&!root.classList.contains('vx-nav-edge'))return;
    if(!frame)frame=win.requestAnimationFrame(probe);
  }, {passive: true});
  doc.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !wide() || e.clientX > NAV_MAX+6 || doc.querySelector('.modal-bg')) return;
    const rect = panel()?.getBoundingClientRect(); if (!nearEdge(e.clientX, rect)) return;
    e.preventDefault(); drag = {x: e.clientX, start: rect.width}; root.classList.add('vx-nav-drag');
  }, true);
  const stop = () => { if (!drag) return; drag = null; root.classList.remove('vx-nav-drag'); try { storage.setItem(NAV_KEY, String(saved)); } catch {} win.dispatchEvent(new Event('resize')); };
  doc.addEventListener('pointerup', stop, true); doc.addEventListener('pointercancel', stop, true);
  doc.addEventListener('dblclick', e => { if (!root.classList.contains('vx-nav-edge')) return; e.preventDefault(); saved = saved === NAV_FOLDED ? NAV_DEFAULT : NAV_FOLDED; apply(saved); try { if (saved === NAV_DEFAULT) storage.removeItem(NAV_KEY); else storage.setItem(NAV_KEY, String(saved)); } catch {} win.dispatchEvent(new Event('resize')); }, true);
}

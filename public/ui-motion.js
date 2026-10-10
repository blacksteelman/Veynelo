// Small interface motion that CSS alone cannot do: a ripple that starts where the pointer pressed.
// Respects reduced motion, eco mode and the "animations off" setting.
const TARGETS = '.lobby-primary-actions button,.andu-join-button,.round-control,.leave-button,.directory-room,.game-chooser button,.room-center-actions button,.studio-actions button,.invite-button,.primary';
const calm = doc => doc.documentElement.dataset.motion === 'off' || doc.documentElement.dataset.fx === 'eco' || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
export function installRipple(doc = document) {
  doc.addEventListener('pointerdown', event => {
    if (event.button > 0 || calm(doc)) return;
    const target = event.target.closest?.(TARGETS); if (!target || target.disabled) return;
    const box = target.getBoundingClientRect(), size = Math.max(box.width, box.height) * 2.2;
    const ripple = doc.createElement('span'); ripple.className = 'vx-ripple'; ripple.setAttribute('aria-hidden', 'true');
    ripple.style.cssText = `width:${size}px;height:${size}px;left:${event.clientX - box.left - size / 2}px;top:${event.clientY - box.top - size / 2}px`;
    if (getComputedStyle(target).position === 'static') target.style.position = 'relative';
    target.style.overflow = target.style.overflow || 'hidden';
    target.append(ripple); setTimeout(() => ripple.remove(), 650);
  }, {passive: true});
}

// Entering a room: the stage settles in (field zooms from slightly small, dock rises, side panels slide).
export function installSidebarToggle(doc = document) {
  const apply = () => { const shell = doc.querySelector('#app .room-shell'), btn = doc.getElementById('workspaceNavigation'); if (!shell || !btn) return;
    let collapsed = false; try { collapsed = localStorage.getItem('voxora-nav-collapsed') === '1'; } catch {}
    shell.classList.toggle('navigation-collapsed', collapsed); btn.setAttribute('aria-expanded', String(!collapsed));
    btn.title = btn.ariaLabel = collapsed ? 'Показать боковую панель' : 'Свернуть боковую панель'; };
  doc.addEventListener('click', e => { if (!e.target.closest?.('#workspaceNavigation')) return;
    let collapsed = false; try { collapsed = localStorage.getItem('voxora-nav-collapsed') === '1'; localStorage.setItem('voxora-nav-collapsed', collapsed ? '0' : '1'); } catch {}
    apply(); });
  new MutationObserver(apply).observe(doc.getElementById('app') || doc.body, {childList: true});
  apply();
}
export function installRoomEntrance(doc = document) {
  let inRoom = false;
  const check = () => {
    const main = doc.querySelector('#app .room-shell');
    const now = Boolean(main && doc.querySelector('#leave'));
    if (now && !inRoom) { doc.scrollingElement && (doc.scrollingElement.scrollTop = 0); const app = doc.getElementById('app'); if (app) app.scrollTop = 0; }
    if (now && !inRoom && !calm(doc)) { main.classList.add('room-enter'); setTimeout(() => main.classList.remove('room-enter'), 900); }
    inRoom = now;
  };
  new MutationObserver(check).observe(doc.getElementById('app') || doc.body, {childList: true});
  check();
}

// Root state classes instead of html:has(...) selectors: :has on the root re-matches on every DOM change
// anywhere (every chat message, every typed letter), which cost integrated GPUs a lot of style work.
export function installRootState(doc = document) {
  const root = doc.documentElement, app = doc.getElementById('app') || doc.body;
  let stageObserver = null;
  const syncScreen = () => root.classList.toggle('vx-screen-expanded', Boolean(doc.querySelector('#screenStage.screen-expanded')));
  const sync = () => {
    root.classList.toggle('vx-in-room', Boolean(app.querySelector(':scope > .room-shell, .room-shell')));
    const stage = doc.getElementById('screenStage');
    if (stage && stageObserver?.target !== stage) { stageObserver?.disconnect(); stageObserver = new MutationObserver(syncScreen); stageObserver.observe(stage, {attributes: true, attributeFilter: ['class']}); stageObserver.target = stage; }
    syncScreen();
  };
  new MutationObserver(sync).observe(app, {childList: true});
  sync();
}

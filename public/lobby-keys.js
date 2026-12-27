// 14.0 В2: the lobby search from the keyboard — «/» puts the cursor into the search, the arrows walk the rooms,
// Enter opens the first found (or the room under focus), Esc clears the search.
export function stepIndex(index, count, dir) { if (!count) return -1; const next = index + dir; return next < 0 ? -1 : Math.min(count - 1, next); }   // -1 = back to the search field
export function typingTarget(el) { if (!el) return false; const tag = String(el.tagName || '').toLowerCase(); return tag === 'input' || tag === 'textarea' || tag === 'select' || Boolean(el.isContentEditable); }
export function installLobbyKeys({doc = document} = {}) {
  const search = () => doc.querySelector('[data-lobby-directory-search]');
  const rooms = () => [...doc.querySelectorAll('.directory-room[data-directory-room]:not([disabled])')].filter(el => el.offsetParent !== null);
  doc.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const field = search(); if (!field || field.offsetParent === null || doc.querySelector('.modal-bg')) return;
    const active = doc.activeElement, list = rooms();
    if ((e.key === '/' || e.code === 'Slash' && !e.shiftKey) && !typingTarget(active)) { e.preventDefault(); field.focus(); field.select(); return; }
    if (active === field) {
      if (e.key === 'ArrowDown' && list.length) { e.preventDefault(); list[0].focus(); }
      else if (e.key === 'Enter' && list.length) { e.preventDefault(); list[0].click(); }
      else if (e.key === 'Escape' && field.value) { e.preventDefault(); e.stopPropagation(); field.value = ''; field.dispatchEvent(new Event('input', {bubbles: true})); }
      return;
    }
    const at = list.indexOf(active?.closest?.('.directory-room')); if (at < 0) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const next = stepIndex(at, list.length, e.key === 'ArrowDown' ? 1 : -1); (next < 0 ? field : list[next]).focus(); }
  });
}

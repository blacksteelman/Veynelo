// Small interaction helpers: shortcut tooltips and file drop zones with clear feedback.

// Keyboard shortcuts that already exist in the app (see the keydown handler in app.js).
export const SHORTCUTS = Object.freeze([
  ['#mute', 'Микрофон', 'M'],
  ['#deafen', 'Звук в наушниках', 'D'],
  ['.field-avatar.field-self', 'Мои действия · рука', 'H'],
  ['#soundboard', 'Саундборд', 'B'],
  ['#settings', 'Настройки звука', 'S'],
  ['#copy.invite-button', 'Пригласить', 'I'],
  ['#chatToggle', 'Чат', 'Ctrl J'],
  ['.theme-switch', 'Тема', ''],
  ['#appearance,#appearanceRail', 'Оформление', 'A']
]);

// One tooltip for the whole app: appears after a short pause on hover or keyboard focus,
// shows the action and its key, never steals clicks (pointer-events: none).
export function installShortcutHints(doc = document) {
  if (doc.__shortcutHints) return; doc.__shortcutHints = true;
  const tip = doc.createElement('div'); tip.className = 'shortcut-tip'; tip.setAttribute('role', 'tooltip'); tip.id = 'shortcutTip'; tip.hidden = true; doc.body.append(tip);
  let timer = 0, target = null, pending = null;
  const describe = el => {
    if(el.dataset.vnHint)return {label:el.dataset.vnHint,key:el.dataset.vnKey||''};
    for (const [selector, label, key] of SHORTCUTS) if (el.matches(selector)) return {label, key};
    return null;
  };
  const hide = () => { clearTimeout(timer); timer = 0; pending = null; if (target) target.setAttribute('aria-describedby',(target.getAttribute('aria-describedby')||'').replace(/\s*\bshortcutTip\b/,'').trim()); target = null; tip.hidden = true; };
  const show = el => {
    const info = describe(el); if (!info || doc.hidden || !el.isConnected || !el.getClientRects().length) return;
    target = el; tip.innerHTML = `<span></span>${info.key ? '<kbd></kbd>' : ''}`;
    tip.querySelector('span').textContent = info.label; if (info.key) tip.querySelector('kbd').textContent = info.key;
    tip.hidden = false;
    const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, view = doc.documentElement;
    let top = r.top - h - 8; if (top < 8) top = r.bottom + 8;
    const left = Math.max(8, Math.min(view.clientWidth - w - 8, r.left + r.width / 2 - w / 2));
    tip.style.transform = `translate(${Math.round(left)}px,${Math.round(top)}px)`;
    el.setAttribute('aria-describedby', ((el.getAttribute('aria-describedby')||'')+' shortcutTip').trim());
    // A restored focus on the local avatar must not cover the next speaker.
    if (el.matches('.field-self')) timer = setTimeout(hide, 3200);
  };
  const arm = (el, delay) => { if (el === target || el === pending) return; hide(); const match = el && describe(el) ? el : null; if (match) { pending = match; timer = setTimeout(() => { pending = null; show(match); }, delay); } };
  const targets=[...SHORTCUTS.map(([s])=>s),'[data-vn-hint]'].join(',');
  const find=node=>node?.closest?.(targets);
  doc.addEventListener('pointerover', e => { if (e.pointerType === 'touch') return; const el = find(e.target); if (el) arm(el, 480); else if (target || timer) hide(); });
  doc.addEventListener('focusin', e => { const el = find(e.target); if (el && el.matches(':focus-visible')) arm(el, 300); else hide(); });
  for (const type of ['pointerdown', 'keydown', 'scroll', 'focusout']) doc.addEventListener(type, hide, true);
  doc.addEventListener('pointerleave', hide);
  // The field and toolbar can move while the focused button stays mounted.
  doc.addEventListener('visibilitychange', hide);
  doc.defaultView?.addEventListener('resize', hide);
  doc.defaultView?.addEventListener('blur', hide);
}

// Drop zone: highlight while a file is dragged over, say up front if the type is wrong,
// accept only what the matching file input accepts.
export function bindDropZone(zone, {accept = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'], onFile, hint = 'Отпусти, чтобы загрузить', reject = 'Нужна картинка PNG, JPG или WebP', notify = () => {}} = {}) {
  if (!zone || zone.__dropZone) return; zone.__dropZone = true;
  let depth = 0;
  const kind = event => {
    const item = [...(event.dataTransfer?.items || [])].find(i => i.kind === 'file');
    if (!item) return 'none';
    return !item.type || accept.includes(item.type) ? 'ok' : 'bad';
  };
  const clear = () => { depth = 0; zone.classList.remove('drop-ready', 'drop-bad'); zone.removeAttribute('data-drop-hint'); };
  zone.addEventListener('dragenter', event => {
    const k = kind(event); if (k === 'none') return;
    event.preventDefault(); depth++;
    zone.classList.toggle('drop-ready', k === 'ok'); zone.classList.toggle('drop-bad', k === 'bad');
    zone.dataset.dropHint = k === 'ok' ? hint : reject;
  });
  zone.addEventListener('dragover', event => { if (kind(event) === 'none') return; event.preventDefault(); if (event.dataTransfer) event.dataTransfer.dropEffect = kind(event) === 'ok' ? 'copy' : 'none'; });
  zone.addEventListener('dragleave', () => { depth = Math.max(0, depth - 1); if (!depth) clear(); });
  zone.addEventListener('drop', event => {
    event.preventDefault(); const file = event.dataTransfer?.files?.[0]; clear();
    if (!file) return;
    if (file.type && !accept.includes(file.type)) { notify(reject, 'warn'); return; }
    onFile?.(file);
  });
}

// One keyboard contract for every dialog (.modal-bg): Escape closes the top one, Tab cycles inside it, and a dialog
// that opens takes the focus. Dialogs with their own Escape handling keep it (they stop the event before it gets here).
export function installDialogKeys(doc = document) {
  const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
  const top = () => { const all = doc.querySelectorAll('.modal-bg'); return all[all.length - 1] || null; };
  const items = m => [...m.querySelectorAll(FOCUSABLE)].filter(el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
  const CLOSERS = '#closeModal,#closeInvite,#closeAnduInfo,#closeShortcuts,#closeRoomEvents,[data-close],[data-whats-new-ok],.modal-close,button[aria-label="Закрыть"]';
  doc.addEventListener('keydown', e => {
    const m = top(); if (!m) return;
    if (e.key === 'Escape' && !e.defaultPrevented) {
      // A pop-up layered above the dialog (emoji picker, mention list) closes first, by its own handler.
      if (doc.querySelector('.emoji-picker,.chat-mention-picker:not([hidden])')) return;
      e.preventDefault(); const closer = m.querySelector(CLOSERS); if (closer) closer.click(); else m.remove();
      return;
    }
    if (e.key !== 'Tab') return;
    const list = items(m); if (!list.length) return;
    const first = list[0], last = list[list.length - 1], at = doc.activeElement;
    if (!m.contains(at)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
    else if (e.shiftKey && at === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
  });
  new MutationObserver(records => {
    for (const r of records) for (const n of r.addedNodes) {
      if (!n.classList?.contains('modal-bg')) continue;
      setTimeout(() => { if (n.isConnected && !n.contains(doc.activeElement)) { const list = items(n); (n.querySelector('[autofocus]') || list.find(el => !el.matches(CLOSERS)) || list[0])?.focus({preventScroll: true}); } }, 60);
    }
  }).observe(doc.body, {childList: true});
}

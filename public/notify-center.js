// Notification centre inside the app: what was missed today and yesterday (direct messages, mentions, friend news,
// event reminders, room messages), a way back to each, and «Прочитать всё». Kept on this device for two days.
const STORE = 'voxora-notify-history', KEEP_MS = 48 * 3600000, MAX = 150;
const escHtml = v => String(v ?? '').replace(/[&<>"']/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[ch]));
const KIND_ICON = {dm: 'chat', mention: 'hash', room: 'chat', friend: 'users', event: 'calendar', join: 'login'};
const KIND_LABEL = {dm: 'Личное', mention: 'Упоминание', room: 'Комната', friend: 'Друзья', event: 'Событие', join: 'Комната'};

// Pure helpers (unit-tested).
export function pruneHistory(list, now = Date.now()) {
  return (Array.isArray(list) ? list : []).filter(x => x && typeof x.title === 'string' && Number.isFinite(x.at) && now - x.at < KEEP_MS).slice(-MAX);
}
export function dayLabel(at, now = Date.now()) {
  const days = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86400000);
  return days <= 0 ? 'Сегодня' : days === 1 ? 'Вчера' : 'Раньше';
}
export function groupByDay(list, now = Date.now()) {
  const out = [];
  for (const item of [...list].sort((a, b) => b.at - a.at)) { const label = dayLabel(item.at, now); let group = out.find(g => g.label === label); if (!group) out.push(group = {label, items: []}); group.items.push(item); }
  return out;
}

export function createNotifyCenter({icon = () => '', openItem = () => {}, storage = globalThis.localStorage} = {}) {
  let list = [];
  try { list = pruneHistory(JSON.parse(storage.getItem(STORE) || '[]')); } catch { list = []; }
  const listeners = new Set(), save = () => { try { storage.setItem(STORE, JSON.stringify(list)); } catch {} listeners.forEach(fn => fn()); paintButtons(); };
  const unread = () => list.filter(x => !x.read).length;
  // payload: what goes to the desktop notification; target: where a click should lead ({kind:'channel'|'dm'|'group'|'room', id}).
  function add(payload = {}, target = null) {
    if (payload.test) return;
    const title = String(payload.title || '').slice(0, 120); if (!title) return;
    const body = String(payload.body || '').slice(0, 200), last = list[list.length - 1];
    if (last && last.title === title && last.body === body && Date.now() - last.at < 3000) return;   // the same event announced twice
    list = pruneHistory([...list, {id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), kind: String(payload.kind || 'room'), title, body, at: Date.now(), read: false,
      target: target && typeof target === 'object' ? {kind: String(target.kind || ''), id: String(target.id || '')} : null}]);
    save();
  }
  function markAll() { list = list.map(x => ({...x, read: true})); save(); }
  function markRead(id) { const item = list.find(x => x.id === id); if (item && !item.read) { item.read = true; save(); } return item; }
  function clear() { list = []; save(); }
  // ---- the bell: placed into the existing top bars (lobby and room) ----
  function paintButtons() {
    const n = unread();
    document.querySelectorAll('[data-notify-center]').forEach(b => { b.classList.toggle('has-unread', n > 0); b.querySelector('i').textContent = n ? String(Math.min(99, n)) : ''; b.setAttribute('aria-label', n ? `Центр уведомлений, непрочитанных: ${n}` : 'Центр уведомлений'); });
  }
  function mount() {
    for (const host of document.querySelectorAll('.v55-top-actions, .room-header .room-actions')) {
      if (host.querySelector('[data-notify-center]')) continue;
      const b = document.createElement('button'); b.type = 'button'; b.dataset.notifyCenter = ''; b.className = host.matches('.room-actions') ? 'room-chat-toggle notify-center-button' : 'notify-center-button'; b.title = 'Центр уведомлений — что ты пропустил';
      b.innerHTML = `${icon('bell')}<i aria-hidden="true"></i>`; b.onclick = () => open(b);
      host.prepend(b);
    }
    paintButtons();
  }
  const timeOf = at => new Date(at).toLocaleTimeString('ru-RU', {hour: '2-digit', minute: '2-digit'});
  function open(anchor = null) {
    const existing = document.querySelector('.notify-center'); if (existing) { existing.remove(); return null; }
    const panel = document.createElement('section'); panel.className = 'notify-center'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Центр уведомлений'); panel.tabIndex = -1;
    const draw = () => {
      const groups = groupByDay(list);
      panel.innerHTML = `<header><b>Уведомления</b><span><button type="button" data-nc-all ${unread() ? '' : 'disabled'}>Прочитать всё</button><button type="button" data-nc-clear ${list.length ? '' : 'disabled'} title="Убрать всю историю">Очистить</button><button type="button" data-nc-close aria-label="Закрыть"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button></span></header>
        <div class="notify-center-list">${groups.length ? groups.map(g => `<h4>${g.label}</h4>` + g.items.map(x => `<button type="button" class="notify-center-item ${x.read ? '' : 'is-unread'}" data-nc-item="${escHtml(x.id)}"><span class="notify-center-icon">${icon(KIND_ICON[x.kind] || 'bell')}</span><span class="notify-center-text"><b>${escHtml(x.title)}</b>${x.body ? `<small>${escHtml(x.body)}</small>` : ''}</span><time>${timeOf(x.at)}<em>${KIND_LABEL[x.kind] || ''}</em></time></button>`).join('')).join('')
          : '<p class="notify-center-empty">Пока ничего не пропущено. Здесь собираются личные сообщения, упоминания, заявки в друзья и напоминания о событиях за сегодня и вчера.</p>'}</div>`;
    };
    const previous = document.activeElement;
    const shut = () => { panel.remove(); document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', onKey, true); listeners.delete(draw); previous?.focus?.(); };
    const away = e => { if (!panel.contains(e.target) && !e.target.closest?.('[data-notify-center]')) shut(); };
    const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(); } };
    panel.addEventListener('click', e => {
      if (e.target.closest('[data-nc-close]')) return shut();
      if (e.target.closest('[data-nc-all]')) return markAll();
      if (e.target.closest('[data-nc-clear]')) return clear();
      const row = e.target.closest('[data-nc-item]'); if (!row) return;
      const item = markRead(row.dataset.ncItem); shut(); if (item) openItem(item);
    });
    listeners.add(draw); draw(); document.body.append(panel);
    const r = anchor?.getBoundingClientRect?.();
    if (r && innerWidth > 760) {
      // 15.0: the bell on «Дом» sits at the bottom left — the panel opens towards the free side instead of below the screen
      const up = r.top > innerHeight / 2, left = r.left < innerWidth / 2;
      if (up) { panel.style.top = 'auto'; panel.style.bottom = Math.max(12, Math.round(innerHeight - r.top + 8)) + 'px'; } else panel.style.top = Math.round(r.bottom + 8) + 'px';
      if (left) { panel.style.right = 'auto'; panel.style.left = Math.max(12, Math.round(r.left - 40)) + 'px'; } else panel.style.right = Math.max(12, Math.round(innerWidth - r.right - 40)) + 'px';
    }
    document.addEventListener('pointerdown', away, true); document.addEventListener('keydown', onKey, true); panel.focus();
    return {close: shut};
  }
  const appRoot = document.getElementById('app');
  if (appRoot) new MutationObserver(mount).observe(appRoot, {childList: true, subtree: false});
  setTimeout(mount, 0); setInterval(mount, 2000);   // the top bars are re-rendered by the app: keep the bell there
  return {add, open, markAll, clear, unread, mount, list: () => list, toggle: () => open(document.querySelector('[data-notify-center]'))};
}

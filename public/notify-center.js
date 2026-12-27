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

export function createNotifyCenter({mailbox,icon = () => '', openItem = () => {}, storage = globalThis.localStorage} = {}) {
  if(mailbox)storage=mailbox.current;
  let list = [];
  try { list = pruneHistory(JSON.parse(storage.getItem(STORE) || '[]')); } catch { list = []; }
  let closePanel, redraw;
  const save = () => {
    try { storage.setItem(STORE, JSON.stringify(list)); } catch {}
    redraw?.();
    paintButtons();
  };
  mailbox?.subscribe((next,previous)=>{
    closePanel?.(false);
    storage=next;
    const old=pruneHistory(next.read(STORE,[]));
    list=previous.verified?old:pruneHistory([...old,...list]);
    if(old.length!==list.length)save();else paintButtons();
  });
  function expireHistory() {
    const recent = pruneHistory(list);
    if (recent.length === list.length) return;
    list = recent;
    save();
  }
  const unread = () => list.filter(x => !x.read).length;
  // payload: what goes to the desktop notification; target: where a click should lead ({kind:'channel'|'dm'|'group'|'room', id}).
  function add(payload = {}, target = null) {
    if (payload.test) return;
    expireHistory();
    const title = String(payload.title || '').slice(0, 120); if (!title) return;
    const body = String(payload.body || '').slice(0, 200), last = list[list.length - 1];
    const destination = target && typeof target === 'object'
      ? {kind: String(target.kind || ''), id: String(target.id || '')}
      : null;
    if (destination && ['room','channel','dm','group'].includes(destination.kind) && typeof target.messageId === 'string' && target.messageId) {
      destination.messageId = target.messageId.slice(0, 160);
    }
    const at = Date.now(), kind = String(payload.kind || 'room');
    if (last && last.title === title && last.body === body && last.kind === kind && at - last.at < 3000
        && last.target?.kind === destination?.kind && last.target?.id === destination?.id
        && last.target?.messageId === destination?.messageId) return last.id;
    const id = at.toString(36) + Math.random().toString(36).slice(2, 10);
    list = pruneHistory([...list, {id, kind, title, body, at, read: false, target: destination}], at);
    save();
    return id;
  }
  function markAll() { list = list.map(x => ({...x, read: true})); save(); }
  function markRead(id) { const item = list.find(x => x.id === id); if (item && !item.read) { item.read = true; save(); } return item; }
  function openEntry(id) {
    expireHistory();
    const item = markRead(id);
    if (item) openItem(item);
  }
  function clear() { list = []; save(); }
  // ---- the bell: placed into the existing top bars (lobby and room) ----
  function paintButtons() {
    const n = unread();
    document.querySelectorAll('[data-notify-center]').forEach(b => { b.classList.toggle('has-unread', n > 0); b.querySelector('i').textContent = n ? String(Math.min(99, n)) : ''; b.setAttribute('aria-label', n ? `Центр уведомлений, непрочитанных: ${n}` : 'Центр уведомлений'); });
  }
  function mount() {
    expireHistory();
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
    if (closePanel) { closePanel(); return null; }
    expireHistory();
    const panel = document.createElement('section'); panel.className = 'notify-center'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Центр уведомлений'); panel.tabIndex = -1;
    const draw = () => {
      const active = document.activeElement;
      const restoreFocus = active && active !== panel && panel.contains(active);
      const groups = groupByDay(list);
      panel.innerHTML = `<header><b>Уведомления</b><span><button type="button" data-nc-all ${unread() ? '' : 'disabled'}>Прочитать всё</button><button type="button" data-nc-clear ${list.length ? '' : 'disabled'} title="Убрать всю историю">Очистить</button><button type="button" data-nc-close aria-label="Закрыть"><svg class=vx-g viewBox=0,0,16,16 aria-hidden=true><path d=M3,3l10,10M13,3L3,13></path></svg></button></span></header>
        <div class="notify-center-list">${groups.length ? groups.map(g => `<h4>${g.label}</h4>` + g.items.map(x => `<button type="button" class="notify-center-item ${x.read ? '' : 'is-unread'}" data-nc-item="${escHtml(x.id)}"><span class="notify-center-icon">${icon(KIND_ICON[x.kind] || 'bell')}</span><span class="notify-center-text"><b>${escHtml(x.title)}</b>${x.body ? `<small>${escHtml(x.body)}</small>` : ''}</span><time>${timeOf(x.at)}<em>${KIND_LABEL[x.kind] || ''}</em></time></button>`).join('')).join('')
          : '<p class="notify-center-empty">Пока ничего не пропущено. Здесь собираются личные сообщения, упоминания, заявки в друзья и напоминания о событиях за сегодня и вчера.</p>'}</div>`;
      if (restoreFocus) {
        const replacement = [...panel.querySelectorAll('button:not(:disabled)')].find(button =>
          ['ncItem', 'ncAll', 'ncClear', 'ncClose'].some(key =>
            Object.hasOwn(active.dataset, key) && button.dataset[key] === active.dataset[key]));
        (replacement || panel).focus();
      }
    };
    const previous = anchor || document.activeElement;
    const shut = (restoreFocus = true) => {
      if (closePanel !== shut) return;
      closePanel = redraw = undefined;
      panel.remove();
      document.removeEventListener('pointerdown', away, true);
      document.removeEventListener('keydown', onKey, true);
      if (restoreFocus && previous?.isConnected) previous.focus();
    };
    const away = e => {
      const path = e.composedPath();
      if (!path.includes(panel) && !path.includes(anchor)
          && !path.some(node => node.matches?.('[data-notify-center]'))) shut(false);
    };
    const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(); } };
    panel.addEventListener('click', e => {
      if (e.target.closest('[data-nc-close]')) return shut();
      if (e.target.closest('[data-nc-all]')) return markAll();
      if (e.target.closest('[data-nc-clear]')) return clear();
      const row = e.target.closest('[data-nc-item]'); if (!row) return;
      shut(); openEntry(row.dataset.ncItem);
    });
    closePanel = shut;
    redraw = draw;
    draw();
    document.body.append(panel);
    const r = anchor?.getBoundingClientRect?.();
    if (r && innerWidth > 760) {
      if (r.top > innerHeight / 2) {
        panel.style.top = 'auto';
        panel.style.bottom = Math.max(12, Math.round(innerHeight - r.top + 8)) + 'px';
      } else panel.style.top = Math.round(r.bottom + 8) + 'px';
      if (r.left < innerWidth / 2) {
        panel.style.right = 'auto';
        panel.style.left = Math.max(12, Math.round(r.left - 40)) + 'px';
      } else panel.style.right = Math.max(12, Math.round(innerWidth - r.right - 40)) + 'px';
    }
    document.addEventListener('pointerdown', away, true); document.addEventListener('keydown', onKey, true); panel.focus();
    return {close: shut};
  }
  const appRoot = document.getElementById('app');
  if (appRoot) new MutationObserver(mount).observe(appRoot, {childList: true, subtree: false});
  setTimeout(mount, 0); setInterval(mount, 2000);   // the top bars are re-rendered by the app: keep the bell there
  return {add, open, openEntry, markAll, clear, unread, mount, list: () => list, toggle: () => open(document.querySelector('[data-notify-center]'))};
}

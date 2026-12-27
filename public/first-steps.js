// First steps (12.0): going straight into the last room on launch, and a few one-time hints about things that are
// easy to miss. Everything here is remembered on this device only.
const HINT_STORE = 'voxora-hints-12', AUTOJOIN_KEY = 'voxora-autojoin', AUTOJOIN_DONE = 'voxora-autojoin-done';
const escHtml = v => String(v ?? '').replace(/[&<>"']/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[ch]));

// Pure, unit-tested: which room to enter by itself on launch ('' = none).
export function autojoinPlan({enabled = false, recent = [], name = '', firstRunDone = false, path = '/', done = false, modalOpen = false} = {}) {
  if (!enabled || done || modalOpen || !firstRunDone || !String(name).trim()) return '';
  if (/^\/room\//.test(String(path))) return '';          // an invitation link decides by itself
  const first = recent[0]; const id = String(first?.id || first || '').trim();
  return id;
}

export const HINTS = [
  {id: 'palette', where: 'lobby', text: 'Ctrl+K — быстрый поиск: комнаты, каналы, люди, сообщения и настройки.'},
  {id: 'drop', where: 'room', text: 'Файл или картинку можно перетащить прямо на окно — они уйдут в чат комнаты.'},
  {id: 'person', where: 'room2', text: 'Нажми на человека на поле: громкость, реакции, качество связи и профиль.'},
  {id: 'pointer', where: 'share', text: 'Во время трансляции: «Указка и рисование» под плеером — показывай прямо на картинке.'},
];
// Pure, unit-tested: the hint to show now for the places that are on screen, or null. One hint per `gap` ms, each once.
export function nextHint(places, shown, {now = 0, lastAt = -Infinity, gap = 25000, quiet = false} = {}) {
  if (quiet || now - lastAt < gap) return null;
  return HINTS.find(h => places.includes(h.where) && !shown.includes(h.id)) || null;
}

export function installFirstSteps({doc = document, storage = globalThis.localStorage, session = globalThis.sessionStorage, recentRooms = () => [], name = () => '', toast = () => {}} = {}) {
  const read = () => { try { const v = JSON.parse(storage.getItem(HINT_STORE) || '[]'); return Array.isArray(v) ? v.map(String) : []; } catch { return []; } };
  let lastAt = Date.now() - 25000 + 8000, pending = 0, cancelled = false;   // the first hint not sooner than 8 s after the start
  function places() {
    const out = [];
    if (doc.querySelector('#lobbyJoinByAddress')) out.push('lobby');
    if (doc.querySelector('#leave')) { out.push('room'); if (doc.querySelectorAll('.field-person').length >= 2) out.push('room2'); }
    if (doc.querySelector('.screen-stage')) out.push('share');
    return out;
  }
  function hints() {
    let firstRunDone = false; try { firstRunDone = storage.getItem('voxora-first-run-v2') === '1'; } catch {}
    let off = false, toldInCall = false; try { off = storage.getItem('voxora-hints') === '0'; toldInCall = session.getItem('voxora-hint-in-call') === '1'; } catch {}
    const inCall = Boolean(doc.querySelector('#leave'));
    // Never over a window, a sheet or a menu; in a call — one per session.
    const busy = Boolean(doc.querySelector('.modal-bg,.vx-autojoin,.channel-sheet,.notify-center,.field-pop:not([hidden]),.command-palette'));
    const shown = read(), hint = nextHint(places(), shown, {now: Date.now(), lastAt, quiet: off || !firstRunDone || busy || (inCall && toldInCall)});
    if (!hint) return;
    if (inCall) try { session.setItem('voxora-hint-in-call', '1'); } catch {}
    lastAt = Date.now(); try { storage.setItem(HINT_STORE, JSON.stringify([...shown, hint.id])); } catch {}
    toast(hint.text, 'neutral');
  }
  function autojoin() {
    let enabled = false, done = false, firstRunDone = false;
    try { enabled = storage.getItem(AUTOJOIN_KEY) === '1'; done = session.getItem(AUTOJOIN_DONE) === '1'; firstRunDone = storage.getItem('voxora-first-run-v2') === '1'; } catch {}
    if (cancelled || doc.querySelector('.vx-autojoin') || !doc.querySelector('#lobbyJoinByAddress')) return;
    const room = autojoinPlan({enabled, recent: recentRooms(), name: name(), firstRunDone, path: location.pathname, done, modalOpen: Boolean(doc.querySelector('.modal-bg'))});
    if (!room) return;
    try { session.setItem(AUTOJOIN_DONE, '1'); } catch {}
    const card = doc.createElement('div'); card.className = 'vx-autojoin'; card.setAttribute('role', 'status');
    let left = 3;
    card.innerHTML = `<span data-autojoin-text></span><button type="button" data-autojoin-now>Войти сейчас</button><button type="button" data-autojoin-cancel>Отмена</button>`;
    const textEl = card.querySelector('[data-autojoin-text]');
    const paint = () => { if (textEl) textEl.innerHTML = `Входим в комнату <b>${escHtml(room)}</b> через ${left}…`; };
    const go = () => { clearInterval(timer); card.remove(); const button = [...doc.querySelectorAll('[data-recent-room]')].find(b => b.dataset.recentRoom === room); if (button) button.click(); };
    const timer = setInterval(() => { if (!card.isConnected) { clearInterval(timer); return; } left--; if (left <= 0) go(); else paint(); }, 1000);
    card.addEventListener('click', e => { if (e.target.closest('[data-autojoin-cancel]')) { cancelled = true; clearInterval(timer); card.remove(); } else if (e.target.closest('[data-autojoin-now]')) go(); });
    paint(); doc.body.append(card);
  }
  const tick = () => { pending = 0; autojoin(); hints(); };
  const schedule = () => { if (!pending) pending = setTimeout(tick, 1200); };
  new MutationObserver(schedule).observe(doc.getElementById('app') || doc.body, {childList: true, subtree: true});
  schedule();
  return {
    autojoinEnabled: () => { try { return storage.getItem(AUTOJOIN_KEY) === '1'; } catch { return false; } },
    setAutojoin: on => { try { storage.setItem(AUTOJOIN_KEY, on ? '1' : '0'); } catch {} },
    tick,
  };
}

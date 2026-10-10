// Lobby previews.
// 1) Hovering (or focusing) a room card shows who is inside and how many speak right now.
//    The data is the public catalogue (/api/rooms): names only for rooms without a password,
//    only counts otherwise. It refreshes every 2 s while the preview is open, nothing more.
// 2) While creating a room, a live card shows how it will look in the catalogue.
import {roomTile} from './brand.js';
const closers = new Set();
const initials = name => String(name || '?').trim().split(/\s+/).slice(0, 2).map(part => part[0] || '').join('').toUpperCase() || '?';

export function attachRoomPreview(list, {esc, fetchRooms = () => fetch('/api/rooms', {cache: 'no-store'}).then(r => r.ok ? r.json() : Promise.reject()).then(d => d.rooms || [])}) {
  if (!list || list.__roomPreview) return; list.__roomPreview = true;
  const doc = list.ownerDocument;
  let card = null, roomId = '', timer = 0, poll = 0, pop = null, seq = 0;
  const close = () => { clearTimeout(timer); clearInterval(poll); timer = 0; poll = 0; card?.removeAttribute('aria-describedby'); card = null; roomId = ''; pop?.remove(); pop = null; };
  const render = room => {
    if (!pop || !room) return;
    const people = Array.isArray(room.people) ? room.people : [], speaking = Number(room.speaking) || 0;
    const games = [...new Set(people.map(p => p.activity?.name).filter(Boolean))].slice(0, 2);
    pop.innerHTML = `<header>${roomTile(room,{size:'l',active:Number(room.speaking)>0,lock:room.protected})}<div><b>${esc(room.title)}</b><small>${room.participants} из ${room.maxParticipants}${room.protected ? ' · с паролем' : ''}${room.closed ? ' · вход закрыт' : ''}</small></div></header>
      <p class="room-preview-live ${speaking ? 'is-live' : ''}"><i aria-hidden="true"></i>${room.participants ? speaking ? `${speaking} ${speaking === 1 ? 'говорит' : 'говорят'} сейчас` : 'Сейчас тихо' : 'Пока никого'}</p>
      ${people.length ? `<div class="room-preview-people">${people.slice(0, 6).map(p => `<span class="room-preview-person ${p.speaking ? 'is-speaking' : ''}" title="${esc(p.name)}"><i>${esc(initials(p.name))}</i><small>${esc(p.name)}</small></span>`).join('')}</div>` : room.protected && room.participants ? '<p class="room-preview-note">Участники скрыты паролем</p>' : ''}
      ${games.length ? `<p class="room-preview-note">Играют: ${games.map(esc).join(', ')}</p>` : ''}`;
  };
  const place = () => {
    if (!pop || !card?.isConnected) return close();
    const r = card.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight, vw = doc.documentElement.clientWidth, vh = doc.documentElement.clientHeight;
    let left = r.right + 10; if (left + w > vw - 8) left = r.left - w - 10;
    let top = r.top;
    if (left < 8) { left = Math.max(8, Math.min(vw - w - 8, r.left)); top = r.bottom + 8; }
    top = Math.max(8, Math.min(vh - h - 8, top));
    pop.style.transform = `translate(${Math.round(left)}px,${Math.round(top)}px)`;
  };
  const refresh = async () => {
    const mine = ++seq, id = roomId;
    try { const rooms = await fetchRooms(); if (mine !== seq || id !== roomId) return; const room = rooms.find(x => x.id === id); if (!room) return close(); render(room); place(); } catch {}
  };
  const open = (el, snapshot) => {
    close(); card = el; roomId = el.dataset.directoryRoom;
    pop = doc.createElement('div'); pop.className = 'room-preview'; pop.id = 'roomPreview'; pop.setAttribute('role', 'tooltip');
    doc.body.append(pop); el.setAttribute('aria-describedby', 'roomPreview');
    if (snapshot) { render(snapshot); place(); }
    refresh(); poll = setInterval(refresh, 2000);
  };
  const arm = (el, delay, snapshot) => { if (!el || el === card) return; clearTimeout(timer); timer = setTimeout(() => open(el, snapshot?.()), delay); };
  list.addEventListener('pointerover', e => { if (e.pointerType === 'touch') return; const el = e.target.closest('[data-directory-room]'); if (el && !el.disabled) arm(el, 320); });
  list.addEventListener('pointerleave', close);
  list.addEventListener('focusin', e => { const el = e.target.closest('[data-directory-room]'); if (el && el.matches(':focus-visible')) arm(el, 200); });
  list.addEventListener('focusout', e => { if (!list.contains(e.relatedTarget)) close(); });
  list.addEventListener('click', close);
  // Document-level closing is installed once; the lobby re-renders often.
  closers.add(() => { if (!list.isConnected) { close(); return false; } if (pop) close(); return true; });
  if (!doc.__roomPreviewDoc) {
    doc.__roomPreviewDoc = true;
    const closeAll = () => { for (const fn of [...closers]) if (fn() === false) closers.delete(fn); };
    doc.addEventListener('keydown', e => { if (e.key === 'Escape') closeAll(); });
    doc.addEventListener('scroll', closeAll, true);
  }
  return {close};
}

// A live catalogue card for the room being created.
export function attachCreatePreview(form, {esc, maxParticipants = 6}) {
  if (!form || form.__createPreview) return;
  const title = form.querySelector('#newRoomTitle'); if (!title) return;
  form.__createPreview = true;
  const address = form.querySelector('#room'), password = form.querySelector('#password');
  const box = form.ownerDocument.createElement('div'); box.className = 'create-room-preview'; box.setAttribute('aria-live', 'polite');
  title.closest('label')?.after(box);
  const paint = () => {
    const name = title.value.trim() || 'Новая комната', slug = (address?.value || '').trim() || 'адрес появится сам', locked = Boolean(password?.value);
    box.innerHTML = `<span class="create-room-preview-label">Так комнату увидят в каталоге</span><div class="create-room-preview-card">${roomTile({id:slug,title:name},{size:'m',lock:locked})}<span><b>${esc(name)}</b><small># ${esc(slug)}</small></span><em>${locked ? '🔒 ' : ''}0 / ${maxParticipants}</em></div>`;
  };
  for (const input of [title, address, password]) input?.addEventListener('input', paint);
  paint();
}

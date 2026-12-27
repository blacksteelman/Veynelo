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
  // The directory can be repainted between hover and the delayed preview, or during a poll.
  const currentAnchor = el => {
    if (!list.isConnected || !el) return null;
    const current = list.contains(el) ? el : [...list.querySelectorAll('[data-directory-room]')]
      .find(row => row.dataset.directoryRoom === el.dataset.directoryRoom);
    return current && !current.disabled ? current : null;
  };
  const place = () => {
    card = currentAnchor(card);
    if (!pop || !card) return close();
    if (card.getAttribute('aria-describedby') !== 'roomPreview') card.setAttribute('aria-describedby','roomPreview');
    const r = card.getBoundingClientRect(), gap = 8;
    const vw = doc.documentElement.clientWidth, vh = doc.documentElement.clientHeight;
    const below = vh - r.bottom - 2*gap, above = r.top - 2*gap;
    pop.style.boxSizing = 'border-box';
    pop.style.overflow = 'hidden';
    pop.style.maxWidth = Math.max(0, vw - 2*gap) + 'px';
    pop.style.maxHeight = Math.max(0, vh - 2*gap) + 'px';
    const w = pop.offsetWidth, h = pop.offsetHeight;
    let left = r.right + gap, top = r.top;
    if (left + w > vw - gap) left = r.left - w - gap;
    if (left < gap || (r.width > vw * .5 && Math.max(below, above) >= h)) {
      // Wide directory rows leave no space at the sides. Keep the entry unobscured.
      left = Math.max(gap, Math.min(vw - w - gap, r.left));
      const flip = below < h && above > below;
      const space = flip ? above : below;
      if (space < Math.min(72,h)) return close();
      pop.style.maxHeight = space + 'px';
      top = flip ? r.top - Math.min(space,h) - gap : r.bottom + gap;
    } else top = Math.max(gap, Math.min(vh - h - gap, top));
    pop.style.transform = `translate(${Math.round(left)}px,${Math.round(top)}px)`;
  };
  const refresh = async () => {
    const mine = ++seq, id = roomId;
    if (!currentAnchor(card)) return close();
    try { const rooms = await fetchRooms(); if (mine !== seq || id !== roomId) return; const room = rooms.find(x => x.id === id); if (!room) return close(); render(room); place(); } catch {}
  };
  const open = (el, snapshot) => {
    close(); card = currentAnchor(el); if (!card) return; roomId = card.dataset.directoryRoom;
    pop = doc.createElement('div'); pop.className = 'room-preview'; pop.id = 'roomPreview'; pop.setAttribute('role', 'tooltip');
    doc.body.append(pop); card.setAttribute('aria-describedby', 'roomPreview');
    if (snapshot) { render(snapshot); place(); }
    if (pop) { refresh(); poll = setInterval(refresh, 2000); }
  };
  const arm = (el, delay, snapshot) => { if (!el || el === card) return; clearTimeout(timer); timer = setTimeout(() => open(el, snapshot?.()), delay); };
  list.addEventListener('pointerover', e => { if (e.pointerType === 'touch') return; const el = e.target.closest('[data-directory-room]'); if (el && !el.disabled) arm(el, 320); });
  list.addEventListener('pointerleave', close);
  list.addEventListener('focusin', e => { const el = e.target.closest('[data-directory-room]'); if (el && el.matches(':focus-visible')) arm(el, 200); });
  list.addEventListener('focusout', e => { if (!list.contains(e.relatedTarget)) close(); });
  list.addEventListener('click', close);
  // Document-level closing is installed once; the lobby re-renders often.
  closers.add(() => { if (!list.isConnected) { close(); return false; } close(); return true; });
  if (!doc.__roomPreviewDoc) {
    doc.__roomPreviewDoc = true;
    const closeAll = () => { for (const fn of [...closers]) if (fn() === false) closers.delete(fn); };
    doc.addEventListener('keydown', e => { if (e.key === 'Escape') closeAll(); });
    doc.addEventListener('scroll', closeAll, true);
    doc.defaultView?.addEventListener('resize', closeAll);
  }
  return {close};
}

// A live catalogue card for the room being created.
export function attachCreatePreview(form, {normalizeRoom, maxParticipants = 6}) {
  if (!form || form.__createPreview) return;
  const title = form.querySelector('#newRoomTitle'); if (!title) return;
  form.__createPreview = true;
  const address = form.querySelector('#room'), password = form.querySelector('#password');
  const box = form.querySelector('.create-room-preview');
  const caption = form.querySelector('#roomPreviewCaption');
  const listed = form.querySelector('#newRoomListed');
  const status = form.querySelector('.advanced summary em');
  const paint = () => {
    const slug = normalizeRoom(address.value);
    const name = title.value.trim() || slug || 'Новая комната';
    const locked = Boolean(password.value);
    box.innerHTML = roomTile({id:slug,title:name},{size:'m',lock:locked});
    box.title = name;
    caption.textContent = `${slug ? '# ' + slug : 'Без адреса'} · до ${typeof maxParticipants==='function'?maxParticipants():maxParticipants} чел.`;
    caption.title = caption.textContent;
    status.textContent = [listed.checked?'В каталоге':'Скрыта',locked?'с паролем':'без пароля'].join(' · ');
  };
  form.__paintCreatePreview=paint;
  for (const input of [title, address, password, listed]) input.addEventListener('input', paint);
  paint();
}

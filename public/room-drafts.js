// 13.0 part Е: what was typed in a room's chat is not lost — not on leaving the room, not on restarting the app.
// One unsent text per room, on this device; twenty rooms at most (the oldest goes first).
const KEY = 'voxora-room-drafts', MAX_ROOMS = 20, MAX_LEN = 1000;
const read = storage => { try { const v = JSON.parse(storage.getItem(KEY) || '[]'); return Array.isArray(v) ? v.filter(x => Array.isArray(x) && typeof x[0] === 'string' && typeof x[1] === 'string') : []; } catch { return []; } };
export function loadRoomDraft(roomId, storage = globalThis.localStorage) { const id = String(roomId || ''); if (!id) return ''; return (read(storage).find(x => x[0] === id) || ['', ''])[1].slice(0, MAX_LEN); }
export function saveRoomDraft(roomId, text, storage = globalThis.localStorage) {
  const id = String(roomId || ''); if (!id) return;
  const list = read(storage).filter(x => x[0] !== id), value = String(text || '').slice(0, MAX_LEN);
  if (value.trim()) list.push([id, value]);
  try { if (list.length) storage.setItem(KEY, JSON.stringify(list.slice(-MAX_ROOMS))); else storage.removeItem(KEY); } catch {}
}

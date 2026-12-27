// 14.0 Г3: the view of a room (Поле / Разговор / Сцена / Компактно) is remembered for that room.
export const VIEWS_KEY = 'voxora-room-views', VIEWS_MAX = 60;
export function readViews(raw) { try { const v = JSON.parse(raw || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; } }
// the room just used goes last; the oldest are dropped past the limit
export function rememberView(map, roomId, view, allowed, max = VIEWS_MAX) {
  const id = String(roomId || ''); if (!id || !allowed.includes(view)) return map;
  const next = {}; for (const [k, v] of Object.entries(map)) if (k !== id && allowed.includes(v)) next[k] = v;
  next[id] = view; const keys = Object.keys(next); for (const k of keys.slice(0, Math.max(0, keys.length - max))) delete next[k];
  return next;
}
export function viewFor(map, roomId, allowed, fallback) { const v = map[String(roomId || '')]; return allowed.includes(v) ? v : fallback; }

// 14.0 Ж3: «Не беспокоить» по расписанию — quiet hours every day, may cross midnight (23:00 → 08:00).
const minutes = text => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(text || '')); if (!m) return null; const h = +m[1], min = +m[2]; return h < 24 && min < 60 ? h * 60 + min : null; };
export function inQuietHours(now, {on = false, from = '23:00', to = '08:00'} = {}) {
  if (!on) return false; const a = minutes(from), b = minutes(to); if (a === null || b === null || a === b) return false;
  const t = now.getHours() * 60 + now.getMinutes();
  return a < b ? t >= a && t < b : t >= a || t < b;
}
export function quietHoursNow(storage = globalThis.localStorage, now = new Date()) {
  try { return inQuietHours(now, {on: storage.getItem('voxora-quiet-on') === '1', from: storage.getItem('voxora-quiet-from') || '23:00', to: storage.getItem('voxora-quiet-to') || '08:00'}); } catch { return false; }
}

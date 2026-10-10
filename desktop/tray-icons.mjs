// 14.0 Б2: the tray icon shows what is going on — idle, in a room, microphone off, sound off, no connection, unread.
// Pure: the picture is computed pixel by pixel (no canvas in the main process); main.mjs turns it into a nativeImage.
export const TRAY_STATES = ['idle', 'room', 'muted', 'deaf', 'offline'];
export function trayState({joined = false, muted = false, deafened = false, offline = false} = {}) {
  if (offline) return 'offline';
  if (!joined) return 'idle';
  return deafened ? 'deaf' : muted ? 'muted' : 'room';
}
export function trayTip({state = 'idle', title = '', unread = 0} = {}) {
  const what = {idle: 'VEYNELO', room: `VEYNELO · ${title || 'в комнате'}`, muted: `VEYNELO · ${title || 'в комнате'} · микрофон выключен`, deaf: `VEYNELO · ${title || 'в комнате'} · звук выключен`, offline: 'VEYNELO · нет связи с сервером'}[state] || 'VEYNELO';
  return what + (unread ? ` — новых сообщений: ${unread}` : '');
}
// The mark: six bars, as in the app icon (128-unit grid).
const BARS = [[26, 14], [41, 34], [56, 52], [72, 52], [87, 34], [102, 14]];
// at 16–20 px six bars melt into a blot: four wider-spaced bars keep the "V" readable
const BARS_SMALL = [[31, 20], [53, 50], [75, 50], [97, 20]];
const WARM = [[0xf4, 0xb5, 0x6d], [0xf1, 0xa8, 0x68], [0xee, 0x9a, 0x64], [0xea, 0x8c, 0x62], [0xe6, 0x7f, 0x60], [0xe2, 0x73, 0x5f]];
const BADGE = {room: [0x3d, 0xd6, 0x8c], muted: [0xf0, 0x52, 0x52], deaf: [0xf0, 0x52, 0x52]};
// distance from point p to the segment a–b
const seg = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(px - ax - t * dx, py - ay - t * dy); };
const cover = d => Math.max(0, Math.min(1, .5 - d));     // 1 px soft edge
export function trayBitmap(state = 'idle', size = 32, {unread = false} = {}) {
  const out = Buffer.alloc(size * size * 4), k = 128 / size, badge = BADGE[state], grey = state === 'offline';
  const put = (i, [r, g, b], a) => { if (a <= 0) return; const ia = out[i + 3] / 255, oa = a + ia * (1 - a); out[i] = Math.round((b * a + out[i] * ia * (1 - a)) / oa); out[i + 1] = Math.round((g * a + out[i + 1] * ia * (1 - a)) / oa); out[i + 2] = Math.round((r * a + out[i + 2] * ia * (1 - a)) / oa); out[i + 3] = Math.round(oa * 255); };   // BGRA
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4, ux = (x + .5) * k, uy = (y + .5) * k;
    // tile: rounded square, radius 30
    const qx = Math.max(Math.abs(ux - 64) - 34, 0), qy = Math.max(Math.abs(uy - 64) - 34, 0);
    put(i, [0x17, 0x13, 0x0f], cover((Math.hypot(qx, qy) - 30) / k));
    // bars are drawn thicker than in the big icon so they stay readable at 16 px
    (size <= 20 ? BARS_SMALL : BARS).forEach(([bx, len], n, all) => put(i, grey ? [0x8b, 0x8f, 0x9a] : WARM[all.length === 4 ? [0, 2, 3, 5][n] : n], cover((seg(ux, uy, bx, 38, bx, 38 + len) - (size <= 20 ? 6.5 : 5.5)) / k) * (state === 'deaf' ? .45 : 1)));
    if (badge) { const d = Math.hypot(ux - 98, uy - 98); put(i, [0x17, 0x13, 0x0f], cover((d - 30) / k)); put(i, badge, cover((d - 22) / k)); }
    if (grey) put(i, [0xf0, 0x52, 0x52], cover((seg(ux, uy, 30, 98, 98, 30) - 6) / k));     // a stroke across: no connection
    if (unread) { const d = Math.hypot(ux - 100, uy - 28); put(i, [0x17, 0x13, 0x0f], cover((d - 26) / k)); put(i, [0xff, 0xff, 0xff], cover((d - 18) / k)); }
  }
  return out;
}

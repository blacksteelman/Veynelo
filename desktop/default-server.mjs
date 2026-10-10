// 13.0: the app finds its server by itself.
//  • desktop/default-server.json ({"url": "https://…", "fallback": ["https://…"]}) is written when the installer is
//    built (tools/set-default-server.mjs) — the person who installs it never types an address;
//  • the order of addresses to try on start, the address the server asks to move to, and what an invitation
//    (a link, an address or a room code) means are decided here. Everything in this file is pure and unit-tested.
import fs from 'node:fs';
import path from 'node:path';
import {normalizeRemoteOrigin} from './server-connection.mjs';

const clean = value => { try { return normalizeRemoteOrigin(value); } catch { return ''; } };
export function normalizeDefaultServer(value) {
  const src = value && typeof value === 'object' ? value : {};
  const url = clean(src.url), fallback = [...new Set((Array.isArray(src.fallback) ? src.fallback : []).map(clean).filter(x => x && x !== url))].slice(0, 4);
  return {url, fallback};
}
export function readDefaultServer(dir) {
  try { return normalizeDefaultServer(JSON.parse(fs.readFileSync(path.join(dir, 'default-server.json'), 'utf8'))); } catch { return {url: '', fallback: []}; }
}
// Which addresses to try on start, in order. `local: true` — open the built-in server instead (no address at all,
// or the person chose «работать без сервера»).
//   env        — VOXORA_SERVER_URL (tests, portable set-ups): wins over everything
//   preferred  — the address the person (or an invitation, or the server itself) saved; '' = none
//   chosen     — the person made a choice by hand at least once (12.x installs with a typed address count as chosen)
//   fallbacks  — addresses this app has worked with before / was told about
//   def        — the address built into the installer
export function serverCandidates({env = '', preferred = '', chosen = false, fallbacks = [], def = {url: '', fallback: []}} = {}) {
  const uniq = list => [...new Set(list.map(clean).filter(Boolean))];
  if (clean(env)) return {list: [clean(env)], local: false};
  if (clean(preferred)) return {list: uniq([preferred, ...fallbacks, def.url, ...(def.fallback || [])]), local: false};
  if (chosen) return {list: [], local: true};
  const list = uniq([def.url, ...(def.fallback || []), ...fallbacks]);
  return {list, local: list.length === 0};
}
// The server may say where it lives now (/api/ready → preferredOrigin). The app moves there only when that address
// is a proper one and differs from the current; the old one is kept as a spare.
export function movedTo(current, announced) {
  const next = clean(announced); return next && next !== clean(current) ? next : '';
}
export function rememberFallback(list, origin, max = 4) {
  const o = clean(origin); return o ? [o, ...(Array.isArray(list) ? list : []).map(clean).filter(x => x && x !== o)].slice(0, max) : (Array.isArray(list) ? list : []);
}
// An invitation: voxora://join?server=…&room=…, https://host/room/<id>, https://host/?room=<id>, host/room/<id>,
// a bare address, or a bare room code. Returns {server, room} ('' = "the server I am on") or null.
const ROOM = /^[^\s/?#<>"']{1,48}$/u;
export function parseInvite(text) {
  const raw = String(text || '').trim().replace(/^<|>$/g, ''); if (!raw || raw.length > 600) return null;
  const room = v => { let r = String(v || ''); try { r = decodeURIComponent(r); } catch {} return ROOM.test(r) ? r : ''; };
  if (/^(?:veynelo|voxora):/i.test(raw)) {
    try { const u = new URL(raw), server = clean(u.searchParams.get('server') || ''), r = room(u.searchParams.get('room') || ''); return server || r ? {server, room: r} : null; } catch { return null; }
  }
  if (/^https?:\/\//i.test(raw) || /^[\w.-]+\.[a-z\d-]{1,}(:\d+)?(\/|$)/i.test(raw) || /^\d{1,3}(\.\d{1,3}){3}(:\d+)?(\/|$)/.test(raw)) {
    let u; try { u = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw); } catch { return null; }
    const server = clean(u.origin); if (!server) return null;
    const m = u.pathname.match(/^\/room\/([^/]+)\/?$/);
    return {server, room: room(m ? m[1] : u.searchParams.get('room') || '')};
  }
  const r = room(raw); return r ? {server: '', room: r} : null;
}
export function inviteLink(server, roomId) {
  const s = clean(server); if (!s) return '';
  return `veynelo://join?server=${encodeURIComponent(s)}${roomId ? '&room=' + encodeURIComponent(roomId) : ''}`;
}

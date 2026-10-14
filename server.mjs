#!/usr/bin/env node
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import dgram from 'node:dgram';
import zlib from 'node:zlib';
import net from 'node:net';
import dns from 'node:dns';
import os from 'node:os';
import tls from 'node:tls';
import { fileURLToPath } from 'node:url';
import {normalizeRoomDesign} from './public/design.js';
import {createPresenceStore} from './public/presence-model.js';

function boundedNumber(value, fallback, min, max, integer = true) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  const bounded = Math.max(min, Math.min(max, parsed));
  return integer ? Math.trunc(bounded) : bounded;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const PORT = boundedNumber(process.env.PORT, 8787, 1, 65535);
const HOST = process.env.HOST || '127.0.0.1';
const MAX_ROOM_SIZE = boundedNumber(process.env.MAX_ROOM_SIZE, 12, 2, 12);   // 12.0: was 6
const MAX_TOTAL_PEERS = boundedNumber(process.env.MAX_TOTAL_PEERS, 64, MAX_ROOM_SIZE, 512);
const MAX_ROOMS = boundedNumber(process.env.MAX_ROOMS, 32, 1, 256);
const BODY_LIMIT = 256 * 1024;
const MAX_SCREEN_SHARES = 3;
// «Отошёл»: people who are silent and do not touch the computer for this many minutes move to a room of their own.
// Off (0) unless the server owner turns it on. The app moves itself; the server only announces the rule.
const AFK_MINUTES = boundedNumber(process.env.AFK_MINUTES, 0, 0, 240), AFK_ROOM_ID = 'afk', AFK_ROOM_TITLE = 'Отошёл';
const afkRule = () => (AFK_MINUTES > 0 ? { minutes: AFK_MINUTES, roomId: AFK_ROOM_ID, title: AFK_ROOM_TITLE } : null);
const PROFILE_BODY_LIMIT = 29_000_000;
const AVATAR_DATA_LIMIT = 28_000_000;
const MAX_CUSTOM_SOUND_BYTES = boundedNumber(process.env.MAX_CUSTOM_SOUND_BYTES, 10 * 1024 * 1024, 64 * 1024, 20 * 1024 * 1024);
const CUSTOM_SOUND_BODY_LIMIT = Math.ceil(MAX_CUSTOM_SOUND_BYTES*4/3)+4096;
const MAX_CUSTOM_SOUNDS = boundedNumber(process.env.MAX_CUSTOM_SOUNDS, 24, 1, 100);
const CHAT_HISTORY_LIMIT = boundedNumber(process.env.CHAT_HISTORY_LIMIT, 150, 20, 500);
const CHAT_MESSAGE_LIMIT = boundedNumber(process.env.CHAT_MESSAGE_LIMIT, 1000, 100, 4000);
const PEER_TTL_MS = boundedNumber(process.env.PEER_TTL_MS, 2 * 60 * 60 * 1000, 60_000, 24 * 60 * 60 * 1000);
const SIGNAL_GRACE_MS = boundedNumber(process.env.SIGNAL_GRACE_MS, 45_000, 10_000, 5 * 60_000);
const SSE_HEARTBEAT_MS = boundedNumber(process.env.SSE_HEARTBEAT_MS, 20_000, 1_000, 60_000);
const TURN_TTL_SECONDS = boundedNumber(process.env.TURN_TTL_SECONDS, 3600, 60, 86_400);
const VERSION = '16.0.0';
const STARTED_AT = Date.now();
// A voice server must not go down because one request failed in an unexpected place: log it and keep serving.
process.on('unhandledRejection', (reason) => { console.error('[voxora] unhandled rejection — the request is dropped, the server keeps running:', reason instanceof Error ? reason.stack || reason.message : reason); });
const DEPLOYMENT_TARGET = process.env.REPL_ID ? 'replit' : process.env.NODE_ENV === 'production' ? 'production' : 'local';
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const ROOMS_INDEX = path.join(DATA_DIR, 'rooms.json');
const MAX_SAVED_ROOMS = boundedNumber(process.env.MAX_SAVED_ROOMS, 256, MAX_ROOMS, 2048);
const CUSTOM_SOUNDS_DIR = path.join(DATA_DIR, 'sounds');
const CUSTOM_SOUNDS_INDEX = path.join(CUSTOM_SOUNDS_DIR, 'index.json');
const BUILTIN_STUN = !['0','false','off','no'].includes(String(process.env.BUILTIN_STUN || '1').toLowerCase());
const STUN_PORT = boundedNumber(process.env.STUN_PORT, 3478, 1, 65535);
const STUN_BIND = process.env.STUN_BIND || '0.0.0.0';
const STUN_PUBLIC_HOST = String(process.env.STUN_PUBLIC_HOST || '').trim();

const STUN_URLS = csv(process.env.STUN_URLS);
const TURN_URLS = csv(process.env.TURN_URLS);
const TURN_SECRET = String(process.env.TURN_SECRET || '');

let STATIC_ICE_SERVERS = [];
if (process.env.ICE_SERVERS_JSON) {
  try {
    const parsed = JSON.parse(process.env.ICE_SERVERS_JSON);
    if (Array.isArray(parsed)) STATIC_ICE_SERVERS = parsed;
  } catch {
    console.error('ICE_SERVERS_JSON is not valid JSON; ignoring it.');
  }
}

const peers = new Map();
const rooms = new Map();
// One atomic catalogue commit removes the room and revokes its sound IDs together.
// Archived metadata/files are retained for administrator recovery, never served to clients.
const roomArchives = [];
const archivedSoundIds = new Set();
const joinRate = new Map();
const presence=createPresenceStore({random:()=>crypto.randomBytes(24).toString('hex')});
function presenceDirectory(){
  const visiblePeer=peer=>{const room=rooms.get(peer?.roomId);return room&&room.listed!==false&&!room.password;};
  const peerDetails=peer=>({room:{id:peer.roomId,title:rooms.get(peer.roomId).title},muted:Boolean(peer.muted),deafened:Boolean(peer.deafened),speaking:Boolean(peer.speaking),activity:cleanActivity(peer.activity)});
  const visitors=presence.list(),linked=new Set(visitors.filter(v=>v.status!=='offline').map(v=>v.peerId));
  const people=visitors.map(v=>{const peer=peers.get(v.peerId);return {id:v.id,name:v.name,status:v.status,...(v.status!=='offline'&&visiblePeer(peer)?peerDetails(peer):{room:null,activity:null})};});
  for(const peer of peers.values())if(visiblePeer(peer)&&!linked.has(peer.id))people.push({id:'voice-'+peer.id,name:peer.name,status:'online',...peerDetails(peer)});
  return people;
}

function csv(value) {
  return String(value || '').split(',').map((x) => x.trim()).filter(Boolean);
}
function cleanName(value) {
  return String(value ?? '').replace(/[<>\u0000-\u001F]/g, '').trim().slice(0, 28) || 'Guest';
}
const PROFILE_FRAMES = new Set(['none','line','soft','signature','neon','obsidian','gold','crystal','cyber','royal']);
const PROFILE_ACCENTS = new Set(['violet','blue','cyan','green','amber','rose']);
const PROFILE_MOTIONS = new Set(['reactive','quiet','off','pulse','wave','scan','particles']);
const ROOM_MOODS = new Set(['aurora','nebula','horizon','grid','void']);
// Room marks: '✦' = first letter of the title, the rest are icon ids drawn by the client.
// Same ids as ROOM_ICON_SOURCES in public/brand.js (Lucide icons); '✦' = first letter of the title.
const ROOM_EMBLEMS = new Set(['✦','game','music','film','chat','coffee','code','book','flame','moon','star','heart','rocket',
  'headphones','mic','trophy','swords','palette','camera','plane','dumbbell','pizza','briefcase','school','paw',
  'leaf','sun','crown','ghost','bot','tv','guitar','dice','globe','anchor','zap','shield']);
const LEGACY_ROOM_EMBLEMS = new Map([['☾','moon'],['⚡','flame'],['✧','star'],['◉','✦'],['◆','✦']]);
const SOUNDBOARD_EFFECTS = new Set(['cat','duck','dog','hen','horse','gull','rooster','sheep','airhorn','boing','laser','pop','drum','bell']);
const CUSTOM_SOUND_MIMES = new Map([['audio/mpeg','.mp3'],['audio/ogg','.ogg'],['audio/wav','.wav'],['audio/x-wav','.wav'],['audio/webm','.webm']]);
const customSounds = new Map();
// Chat images live in memory next to the chat history (both vanish on restart). Bounded per image and in total.
const CHAT_IMAGE_BYTES = 4 * 1024 * 1024, CHAT_IMAGES_TOTAL = 128 * 1024 * 1024;
const chatImages = new Map(); let chatImagesBytes = 0;
// A data: URL with a PNG/JPEG/WebP/GIF whose magic bytes match the declared type (no SVG, no disguised files).
function decodeChatImage(dataUrl) {
  const m = /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(dataUrl || ''));
  if (!m) return null;
  const buf = Buffer.from(m[2], 'base64');
  if (!buf.length || buf.length > CHAT_IMAGE_BYTES) return null;
  const sig = buf.subarray(0, 12).toString('hex'), type = m[1];
  const ok = type === 'image/png' ? sig.startsWith('89504e47') : type === 'image/jpeg' ? sig.startsWith('ffd8ff') : type === 'image/gif' ? sig.startsWith('47494638') : sig.startsWith('52494646') && sig.slice(16, 24) === '57454250';
  return ok ? { buf, type } : null;
}
function storeChatImage(roomId, dataUrl, w, h) {
  const decoded = decodeChatImage(dataUrl); if (!decoded) return null;
  const { buf, type } = decoded;
  const id = crypto.randomUUID();
  chatImages.set(id, { buf, type, roomId }); chatImagesBytes += buf.length;
  for (const [key, item] of chatImages) { if (chatImagesBytes <= CHAT_IMAGES_TOTAL) break; chatImages.delete(key); chatImagesBytes -= item.buf.length; }
  const size = v => Math.max(1, Math.min(10000, Math.round(Number(v) || 0)));
  return { id, w: size(w), h: size(h) };
}
function dropChatImage(message) { const id = message?.image?.id; const item = id && chatImages.get(id); if (item) { chatImages.delete(id); chatImagesBytes -= item.buf.length; } }
function cleanChatImage(value) { return value && chatImages.has(String(value.id)) ? { id: String(value.id), w: Number(value.w) || 1, h: Number(value.h) || 1 } : null; }
// Watch together: one shared player per room (a YouTube link or a direct video file), kept in memory.
function cleanWatchUrl(value) {
  let url; try { url = new URL(String(value || '').trim()); } catch { return ''; }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
  return url.href.slice(0, 600);
}
function publicWatch(watch) {
  if (!watch?.url) return null;
  return { url: watch.url, playing: Boolean(watch.playing), position: Math.max(0, Number(watch.position) || 0), updatedAt: Number(watch.updatedAt) || Date.now(), by: cleanName(watch.by) };
}
function cleanChatText(value) {
  return String(value ?? '').normalize('NFKC')
    .replace(/\r/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim()
    .slice(0, CHAT_MESSAGE_LIMIT);
}
// Any single emoji (incl. flags, keycaps, ZWJ sequences, skin tones) can be a reaction.
function isEmojiReaction(value) {
  const v = String(value || '');
  if (!v || v.length > 16) return false;
  if (!/^[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u200d\ufe0f\u20e3#*0-9\u{E0020}-\u{E007F}]+$/u.test(v)) return false;
  if (!/[\p{Extended_Pictographic}\p{Regional_Indicator}\u20e3]/u.test(v)) return false;
  return [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(v)].length === 1;
}
const CHAT_REACTION_KINDS_LIMIT = 20;
function publicReactions(message) {
  const map = message?.reactionMap && typeof message.reactionMap === 'object' ? message.reactionMap : {};
  return Object.keys(map).filter((emoji) => isEmojiReaction(emoji) && Array.isArray(map[emoji]) && map[emoji].length).slice(0, CHAT_REACTION_KINDS_LIMIT)
    .map((emoji) => ({ emoji, peers: map[emoji].slice(0, 40).map((p) => ({ id:String(p.id || ''), name:cleanName(p.name) })) }));
}
function publicChatMessage(message) {
  const reply = message?.replyTo && typeof message.replyTo === 'object' ? {
    id:String(message.replyTo.id || ''),
    name:cleanName(message.replyTo.name),
    text:cleanChatText(message.replyTo.text).slice(0, 180)
  } : null;
  return {
    id: String(message?.id || ''), peerId: String(message?.peerId || ''),
    name: cleanName(message?.name), text: cleanChatText(message?.text),
    at: Number(message?.at || Date.now()), editedAt:Math.max(0, Number(message?.editedAt || 0)),
    replyTo:reply?.id && reply.text ? reply : null,
    image:cleanChatImage(message?.image),
    files:messageFiles(message?.files).map(publicFile).filter(Boolean),
    forwardFrom:message?.forwardFrom ? cleanName(message.forwardFrom) : '',
    reactions:publicReactions(message)
  };
}
function cleanRoomMood(value) { return ROOM_MOODS.has(String(value || '')) ? String(value) : 'aurora'; }
function cleanRoomEmblem(value) { const v = String(value || ''); return ROOM_EMBLEMS.has(v) ? v : (LEGACY_ROOM_EMBLEMS.get(v) || '✦'); }
function cleanSoundboardPolicy(value) { return String(value || '') === 'owner' ? 'owner' : 'everyone'; }
function validAvatarPayload(mime, buffer) {
  if (!Buffer.isBuffer(buffer) || !buffer.length || buffer.length > 20*1024*1024) return false;
  if (mime === 'image/png') return buffer.length > 8 && buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if (mime === 'image/jpeg' || mime === 'image/jpg') return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer.at(-2) === 0xff && buffer.at(-1) === 0xd9;
  if (mime === 'image/gif') return buffer.subarray(0,6).toString('ascii') === 'GIF87a' || buffer.subarray(0,6).toString('ascii') === 'GIF89a';
  if (mime === 'image/webp') return buffer.subarray(0,4).toString('ascii') === 'RIFF' && buffer.subarray(8,12).toString('ascii') === 'WEBP';
  return false;
}
function cleanProfile(value) {
  const src = value && typeof value === 'object' ? value : {};
  const frame = PROFILE_FRAMES.has(String(src.frame || '')) ? String(src.frame) : 'neon';
  const accent = PROFILE_ACCENTS.has(String(src.accent || '')) ? String(src.accent) : 'violet';
  const motion = PROFILE_MOTIONS.has(String(src.motion || '')) ? String(src.motion) : 'pulse';
  let avatarData = String(src.avatarData || '');
  if(/^\/api\/avatars\/[a-f0-9]{64}\.(?:png|jpeg|webp|gif)$/.test(avatarData)){
    return {frame,accent,motion,avatarData:fs.existsSync(path.join(DATA_DIR,'avatars',path.basename(avatarData)))?avatarData:''};
  }
  const match = avatarData.length <= AVATAR_DATA_LIMIT ? avatarData.match(/^data:(image\/(?:png|jpe?g|webp|gif));base64,([A-Za-z0-9+/=]+)$/i) : null;
  let validAvatar = false;
  if (match) {
    const bytes=Buffer.from(match[2],'base64');
    validAvatar=bytes.length<=20*1024*1024&&validAvatarPayload(match[1].toLowerCase(),bytes);
    if(validAvatar&&bytes.length>500_000){
      const dir=path.join(DATA_DIR,'avatars'),ext=match[1].toLowerCase().replace('image/','').replace('jpg','jpeg');
      const name=crypto.createHash('sha256').update(bytes).digest('hex')+'.'+ext;
      fs.mkdirSync(dir,{recursive:true});
      if(!fs.existsSync(path.join(dir,name))){
        const used=fs.readdirSync(dir).reduce((n,file)=>n+fs.statSync(path.join(dir,file)).size,0);
        const quota=boundedNumber(process.env.MAX_AVATAR_STORAGE_MB,512,20,8192)*1024*1024;
        if(used+bytes.length>quota)throw Error('Хранилище аватаров заполнено. Обратись к администратору сервера.');
        fs.writeFileSync(path.join(dir,name),bytes,{flag:'wx'});
      }
      avatarData='/api/avatars/'+name;
    }
  }
  if (!validAvatar) avatarData = '';
  return { frame, accent, motion, avatarData };
}
function cleanRoom(value) {
  const normalized = String(value ?? '').normalize('NFKC').toLowerCase()
    .replace(/[^\p{L}\p{N}_-]+/gu, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '')
    .slice(0, 48);
  return normalized || crypto.randomBytes(5).toString('hex');
}
function cleanRoomTitle(value, fallback = 'Голосовая комната') {
  const title = String(value ?? '').normalize('NFKC')
    .replace(/[<>\u0000-\u001F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 48);
  return title || String(fallback || 'Голосовая комната').slice(0, 48);
}
function isLoopbackAddress(value) {
  const ip = String(value || '').replace(/^::ffff:/, '');
  return ip === '127.0.0.1' || ip === '::1' || ip.startsWith('127.');
}
function clientIp(req) {
  const remote = String(req.socket.remoteAddress || 'unknown');
  // Forwarded headers are trusted only from a reverse proxy on this same machine.
  if (isLoopbackAddress(remote)) {
    const real = String(req.headers['x-real-ip'] || '').trim();
    const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    if (real || forwarded) return String(real || forwarded).slice(0, 96);
  }
  return remote.slice(0, 96);
}
function json(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer'
  });
  res.end(body);
}
function sse(peer, event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  if (peer.sse && !peer.sse.destroyed) {
    peer.sse.write(payload);
  } else {
    peer.queue.push({ event, data });
    // 13.0: a person who has just joined a big room gets an offer and a dozen network candidates from everyone before
    // their event stream is open. With room for 120 the oldest — the offers — fell out, and those links stayed
    // silent until they were asked again seconds later. Now there is room for a full room, and if it still overflows
    // a candidate goes first, never an offer or an answer.
    if (peer.queue.length > 1500) { const spare = peer.queue.findIndex(item => item.event === 'signal' && item.data?.signal?.candidate); peer.queue.splice(spare >= 0 ? spare : 0, 1); }
  }
}
function publicPeer(peer) {
  const room = rooms.get(peer.roomId);
  return {
    id: peer.id,
    name: peer.name,
    // Public hash of the device key (same id as in channels): lets people keep per-person volume across rooms and servers.
    member: String(peer.memberId || ''),
    muted: peer.muted,
    deafened: Boolean(peer.deafened),
    speaking: peer.speaking,
    voiceLevel: Number(peer.voiceLevel || 0),
    role: room?.ownerPeerId === peer.id ? 'owner' : 'member',
    // false only in a «только слушать» room, until the owner gives the word
    canSpeak: room?.ownerPeerId === peer.id || peer.canSpeak !== false,
    profile: cleanProfile(peer.profile),
    activity: cleanActivity(peer.activity),
    screenSharing: Boolean(peer.screenSharing),
    screenAudio: Boolean(peer.screenSharing && peer.screenAudio),
    screenPaused: Boolean(peer.screenSharing && peer.screenPaused),
    screenMarks: peer.screenMarks !== false
  };
}
function publicRoom(room) {
  return {
    listed: room?.listed !== false,
    ownerPeerId: room?.ownerPeerId || '',
    closed: Boolean(room?.closed),
    title: cleanRoomTitle(room?.title || '', 'Голосовая комната'),
    mood: cleanRoomMood(room?.mood),
    design: normalizeRoomDesign(room?.design),
    emblem: cleanRoomEmblem(room?.emblem),
    soundboardPolicy: cleanSoundboardPolicy(room?.soundboardPolicy),
    topic: cleanRoomTopic(room?.topic), limit: roomLimit(room), listenOnly: Boolean(room?.listenOnly),
    createdAt: Number(room?.createdAt || 0)
  };
}
// 12.0: «о чём сейчас», a people limit below the server's one, and «только слушать» for newcomers.
function cleanRoomTopic(value) { return String(value ?? '').normalize('NFKC').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120); }
function roomLimit(room) { const n = Math.round(Number(room?.limit) || 0); return n >= 2 && n < MAX_ROOM_SIZE ? n : MAX_ROOM_SIZE; }
function cleanActivity(value) {
  if (!value || value.enabled !== true) return null;
  const name = String(value.name || '').normalize('NFKC').replace(/[<>\u0000-\u001f\u007f]/g, '').trim().slice(0, 64);
  const automatic=value.source==='automatic',started=Number(value.startedAt),image=String(value.icon||'');
  return name ? { enabled:true, name, source:value.source==='automatic'?'automatic':'manual',startedAt:automatic&&Number.isFinite(started)&&started>0&&started<=Date.now()+60000?started:0,icon:automatic&&image.length<=22050&&/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$/.test(image)?image:'' } : null;
}
function activeRoomCount() { return [...rooms.values()].filter(room => room.peerIds.size > 0).length; }
// 15.0: the picture of a person in a room, for the room list of «Дом». A picture kept on the server already has a
// short address; one that travelled inside the profile is served from memory at /api/peer-avatar/<id> (never for a
// room with a password — its people are not shown at all).
// the cover a room's owner chose, for its scene on «Дом» (not for a room with a password)
function roomCoverRef(id, room) { const b = String(room?.design?.banner || ''); return !room.password && /^data:image\/(?:jpeg|webp|png);base64,/.test(b) ? `/api/room-cover/${encodeURIComponent(id)}?v=${b.length}` : ''; }
function peerAvatarRef(peer) {
  const d = String(peer?.profile?.avatarData || '');
  if (/^\/api\/avatars\/[a-f0-9]{64}\.(?:png|jpeg|webp|gif)$/.test(d)) return d;
  return /^data:image\/(?:png|jpeg|webp|gif);base64,/.test(d) ? `/api/peer-avatar/${peer.id}?v=${d.length}` : '';
}
function roomDirectory() {
  return [...rooms.entries()].filter(([, room]) => room.listed !== false).map(([id, room]) => ({
    id, title:room.title, emblem:room.emblem, participants:room.peerIds.size,
    people:room.password?[]:[...room.peerIds].map(peerId=>peers.get(peerId)).filter(Boolean).map(peer=>({name:peer.name,avatar:peerAvatarRef(peer),accent:String(peer.profile?.accent||'').slice(0,24),speaking:Boolean(peer.speaking&&!peer.muted),sharing:Boolean(peer.screenSharing),activity:peer.activity?{enabled:true,name:peer.activity.name}:null})),
    sharing:[...room.peerIds].map(peerId=>peers.get(peerId)).filter(peer=>peer?.screenSharing).length,
    speaking:[...room.peerIds].map(peerId=>peers.get(peerId)).filter(peer=>peer?.speaking&&!peer.muted).length,
    active:room.peerIds.size > 0, protected:Boolean(room.password), closed:Boolean(room.closed),
    topic:cleanRoomTopic(room.topic), listenOnly:Boolean(room.listenOnly), place:publicPlace(room), nextEvent:nextRoomEvent(id), cover:roomCoverRef(id, room), accent:normalizeRoomDesign(room.design).accent,
    maxParticipants:roomLimit(room)
  })).sort((a,b) => Number(b.active)-Number(a.active) || a.title.localeCompare(b.title, 'ru'));
}
// ---------- 15.0: a room is a place. It remembers who comes here, when it was last alive, and the last lines of the talk
// (text only; a room with a password remembers no lines and names nobody). Kept in the room catalogue.
const PLACE_LINES = 30, PLACE_REGULARS = 12;
function placeOf(room) {
  if (!room.place || typeof room.place !== 'object') room.place = {};
  const p = room.place; p.lastActiveAt = Number(p.lastActiveAt) || 0; p.lastPeople = Number(p.lastPeople) || 0; p.peakNow = Number(p.peakNow) || 0;
  p.regulars = p.regulars && typeof p.regulars === 'object' && !Array.isArray(p.regulars) ? p.regulars : {};
  return p;
}
// 16.0: «who was here» on «Дом» covers the last two hours only, with avatars. A picture that travelled inside a
// profile is kept in memory for that time after the person left (served at /api/peer-avatar/<id> as before).
const RECENT_MS = 2 * 3600000, goneAvatars = new Map();
function placeVisit(room, name, peer = null) {
  const p = placeOf(room), key = cleanName(name), now = Date.now(); p.peakNow = Math.max(p.peakNow, room.peerIds.size);
  if (!key || key === 'Guest') return;
  const r = p.regulars[key] && typeof p.regulars[key] === 'object' ? p.regulars[key] : { visits: 0, at: 0 };
  if (now - (Number(r.at) || 0) > 30 * 60000) r.visits = (Number(r.visits) || 0) + 1;   // coming back within half an hour is the same visit
  r.at = now; r.avatar = peer ? peerAvatarRef(peer) : (r.avatar || ''); p.regulars[key] = r;
  const names = Object.keys(p.regulars); if (names.length > PLACE_REGULARS * 2) for (const n of names.sort((a, b) => p.regulars[a].at - p.regulars[b].at).slice(0, names.length - PLACE_REGULARS)) delete p.regulars[n];
}
function placeEmptied(room) {
  const p = placeOf(room); p.lastActiveAt = Date.now(); p.lastPeople = Math.max(1, p.peakNow); p.peakNow = 0;
  const all = Array.isArray(room.messages) ? room.messages : [], keep = room.password ? [] : all.filter((m) => m.text && !m.image && !(m.files || []).length).slice(-PLACE_LINES);
  for (const m of all) if (!keep.includes(m)) dropChatImage(m);
  room.messages = keep;
  try { saveRoomsIndex(); } catch {}
}
function publicPlace(room) {
  const p = room.place && typeof room.place === 'object' ? room.place : null; if (!p) return null;
  const since = Date.now() - RECENT_MS, recent = room.password ? [] : Object.entries(p.regulars || {}).filter(([, r]) => (Number(r.at) || 0) >= since).sort((a, b) => (b[1].at || 0) - (a[1].at || 0)).slice(0, 6);
  const regulars = recent.map(([name]) => name), regularAvatars = recent.map(([, r]) => String(r.avatar || ''));
  return { lastActiveAt: Number(p.lastActiveAt) || 0, lastPeople: Number(p.lastPeople) || 0, regulars, regularAvatars, lines: room.password ? 0 : (room.messages || []).length };
}
function nextRoomEvent(roomId) { const e = scheduleList().filter((x) => x.roomId === roomId && Number(x.at) > Date.now() - 3600000).sort((a, b) => a.at - b.at)[0]; return e ? { title: cleanRoomTitle(e.title, 'Событие'), at: Number(e.at) || 0 } : null; }
function storedRoom(id, room) {
  return {
    id, title:room.title, mood:room.mood, emblem:room.emblem, listed:room.listed !== false,
    design:normalizeRoomDesign(room.design),
    createdAt:room.createdAt, soundboardPolicy:room.soundboardPolicy, topic:cleanRoomTopic(room.topic), limit:Number(room.limit)||0, listenOnly:Boolean(room.listenOnly),
    place: room.place || null, lines: room.password || room.peerIds?.size ? [] : (room.messages || []).filter((m) => m.text && !m.image && !(m.files || []).length).slice(-PLACE_LINES).map((m) => ({ id: m.id, name: m.name, text: m.text, at: m.at })),
    password:room.password ? {salt:room.password.salt.toString('hex'), hash:room.password.hash.toString('hex')} : null
  };
}
function saveRoomsIndex() {
  const items = [...rooms.entries()].map(([id, room]) => storedRoom(id, room));
  fs.mkdirSync(DATA_DIR, {recursive:true});
  fs.writeFileSync(`${ROOMS_INDEX}.tmp`, JSON.stringify({version:1, rooms:items, archives:roomArchives}, null, 2), {mode:0o600});
  fs.renameSync(`${ROOMS_INDEX}.tmp`, ROOMS_INDEX);
}
function loadRoomsIndex() {
  if (!fs.existsSync(ROOMS_INDEX)) return;
  // A corrupt catalogue must not silently erase password protection on restart.
  const data = JSON.parse(fs.readFileSync(ROOMS_INDEX, 'utf8'));
  if (data.version !== 1 || !Array.isArray(data.rooms) || data.rooms.length > MAX_SAVED_ROOMS) throw new Error('Invalid room catalogue');
  if (data.archives !== undefined && (!Array.isArray(data.archives) || data.archives.length > 256)) throw new Error('Invalid room archive');
  for (const archive of data.archives || []) {
    if (!archive?.room?.id || !Array.isArray(archive.soundIds) || archive.soundIds.some(id => !/^[a-f0-9]{16}$/.test(id))) throw new Error('Invalid archived room');
    roomArchives.push(archive);
    for (const id of archive.soundIds) archivedSoundIds.add(id);
  }
  for (const item of data.rooms) {
    if (!item.id || cleanRoom(item.id) !== item.id || rooms.has(item.id)) throw new Error('Invalid room id in catalogue');
    let password = null;
    if (item.password) {
      if (!/^[a-f0-9]{32}$/.test(item.password.salt) || !/^[a-f0-9]{64}$/.test(item.password.hash)) throw new Error('Invalid room password record');
      password = {salt:Buffer.from(item.password.salt, 'hex'), hash:Buffer.from(item.password.hash, 'hex')};
    }
    rooms.set(item.id, {peerIds:new Set(), password, ownerPeerId:'', closed:false, messages:[],
      title:cleanRoomTitle(item.title, item.id), mood:cleanRoomMood(item.mood), emblem:cleanRoomEmblem(item.emblem),
      design:normalizeRoomDesign(item.design),
      listed:item.listed !== false, createdAt:Number(item.createdAt)||Date.now(), soundboardPolicy:cleanSoundboardPolicy(item.soundboardPolicy),
      topic:cleanRoomTopic(item.topic), limit:Number(item.limit)||0, listenOnly:Boolean(item.listenOnly)});
    { const room = rooms.get(item.id); if (item.place && typeof item.place === 'object') { room.place = item.place; placeOf(room).peakNow = 0; }
      if (!password && Array.isArray(item.lines)) room.messages = item.lines.slice(-PLACE_LINES).map((m) => publicChatMessage({ id: String(m?.id || crypto.randomUUID()), peerId: '', name: m?.name, text: m?.text, at: m?.at })).filter((m) => m.text); }
  }
}
function roomPeers(roomId) {
  const room = rooms.get(roomId);
  if (!room) return [];
  return [...room.peerIds].map((id) => peers.get(id)).filter(Boolean);
}
function broadcast(roomId, event, data, exceptId = '') {
  for (const peer of roomPeers(roomId)) {
    if (peer.id !== exceptId) sse(peer, event, data);
  }
}
function authenticate(body) {
  const peer = peers.get(String(body.peerId || ''));
  if (!peer || !body.token || String(body.token) !== peer.token) return null;
  peer.lastSeen = Date.now();
  return peer;
}
function allowPeerAction(peer, key, limit, windowMs = 60_000) {
  const now = Date.now();
  if (!peer.actionWindows) peer.actionWindows = new Map();
  const recent = (peer.actionWindows.get(key) || []).filter((stamp) => now - stamp < windowMs);
  recent.push(now);
  peer.actionWindows.set(key, recent);
  return recent.length <= limit;
}
function removePeer(peerId) {
  const peer = peers.get(peerId);
  if (!peer) return;
  if (peer.disconnectTimer) clearTimeout(peer.disconnectTimer);
  try { peer.sse?.end(); } catch {}
  peers.delete(peerId);
  if (String(peer.profile?.avatarData || "").startsWith("data:image/") && (String(peer.profile?.avatarData || ''))) { goneAvatars.set(peerId, {data: peer.profile.avatarData, until: Date.now() + RECENT_MS, roomId: peer.roomId}); for (const [k, v] of goneAvatars) if (v.until < Date.now() || goneAvatars.size > 300) goneAvatars.delete(k); }
  presenceChanged(peer.memberId);
  const room = rooms.get(peer.roomId);
  room?.peerIds.delete(peerId);

  let ownerChanged = null;
  if (room && room.peerIds.size > 0 && room.ownerPeerId === peerId) {
    const nextOwner = [...room.peerIds]
      .map((id) => peers.get(id))
      .filter(Boolean)
      .sort((a, b) => a.joinedAt - b.joinedAt)[0];
    if (nextOwner) {
      room.ownerPeerId = nextOwner.id;
      ownerChanged = nextOwner;
    }
  }

  if (room?.peerIds.size === 0) {
    room.ownerPeerId = '';
    room.closed = false;
    placeEmptied(room);   // 15.0: the place keeps its memory (was: the chat was wiped)
  } else if (room) {
    broadcast(peer.roomId, 'room-meta', { room: publicRoom(room) });
    if (ownerChanged) {
      broadcast(peer.roomId, 'owner-changed', {
        ownerPeerId: ownerChanged.id,
        ownerName: ownerChanged.name
      });
    }
  }
  broadcast(peer.roomId, 'peer-left', { peerId });
}
async function readBody(req, limit = BODY_LIMIT) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > limit) throw new Error('Request too large');
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
function passwordRecord(password) {
  if (!password) return null;
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(password).slice(0, 128), salt, 32, { maxmem: 64 * 1024 * 1024 });
  return { salt, hash };
}
function passwordMatches(record, password) {
  if (!record) return !password;
  if (!password) return false;
  const candidate = crypto.scryptSync(String(password).slice(0, 128), record.salt, 32, { maxmem: 64 * 1024 * 1024 });
  return candidate.length === record.hash.length && crypto.timingSafeEqual(candidate, record.hash);
}
function rateLimitJoin(req) {
  const ip = clientIp(req);
  const now = Date.now();
  const windowMs = 60_000;
  const recent = (joinRate.get(ip) || []).filter((t) => now - t < windowMs);
  recent.push(now);
  joinRate.set(ip, recent);
  return recent.length <= 20;
}
function hasTurn(servers) {
  return servers.some((item) => {
    const urls = Array.isArray(item?.urls) ? item.urls : [item?.urls];
    return urls.some((url) => /^turns?:/i.test(String(url || '')));
  });
}
function requestHostname(req) {
  if (STUN_PUBLIC_HOST) return STUN_PUBLIC_HOST;
  const remote = String(req?.socket?.remoteAddress || '');
  const forwardedHost = isLoopbackAddress(remote) ? req?.headers?.['x-forwarded-host'] : '';
  const raw = String(forwardedHost || req?.headers?.host || '').split(',')[0].trim();
  if (!raw) return '';
  try {
    return new URL(`http://${raw}`).hostname;
  } catch {
    return raw.replace(/^\[|\]$/g, '').replace(/:\d+$/, '');
  }
}
function stunUrlForHost(host) {
  if (!host) return '';
  const wrapped = host.includes(':') && !host.startsWith('[') ? `[${host}]` : host;
  return `stun:${wrapped}:${STUN_PORT}`;
}
function makeIceServers(peerId, req = null, ttlSeconds = TURN_TTL_SECONDS) {
  const servers = STATIC_ICE_SERVERS.map((x) => ({ ...x }));
  const stunUrls = [...STUN_URLS];
  if (BUILTIN_STUN) {
    const auto = stunUrlForHost(requestHostname(req));
    if (auto && !stunUrls.includes(auto)) stunUrls.unshift(auto);
  }
  if (stunUrls.length) servers.push({ urls: stunUrls });
  if (TURN_URLS.length && TURN_SECRET) {
    const expires = Math.floor(Date.now() / 1000) + ttlSeconds;
    const username = `${expires}:${peerId}`;
    const credential = crypto.createHmac('sha1', TURN_SECRET).update(username).digest('base64');
    servers.push({ urls: TURN_URLS, username, credential });
  } else {
    const host = requestHostname(req);
    if (turnOfferedTo(host)) { turnLearnHost(host); servers.push({ urls: [`turn:${host}:${STUN_PORT}?transport=udp`], ...turnCredentials(peerId, ttlSeconds) }); }
  }
  return servers;
}
function iceMode(servers) {
  if (hasTurn(servers)) return 'direct+turn-fallback';
  if (servers.length) return 'direct+stun';
  return 'host-only';
}
const staticPayloadCache = new Map();
const COMPRESSIBLE_STATIC = new Set(['.html','.js','.css','.svg','.json','.webmanifest']);
function chooseStaticEncoding(req, ext) {
  if (!COMPRESSIBLE_STATIC.has(ext)) return '';
  const accepted = String(req.headers['accept-encoding'] || '').toLowerCase();
  if (accepted.includes('br')) return 'br';
  if (accepted.includes('gzip')) return 'gzip';
  return '';
}
function staticPayload(filePath, stat, ext, callback) {
  const cached = staticPayloadCache.get(filePath);
  if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) return callback(null, cached);
  fs.readFile(filePath, (error, raw) => {
    if (error) return callback(error);
    const item = { mtimeMs: stat.mtimeMs, size: stat.size, raw, br: null, gzip: null };
    if (COMPRESSIBLE_STATIC.has(ext) && raw.length >= 768) {
      try {
        item.br = zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } });
        item.gzip = zlib.gzipSync(raw, { level: 6 });
      } catch {}
    }
    staticPayloadCache.set(filePath, item);
    callback(null, item);
  });
}
// ---------- Text channels: persistent server-wide chat, stored under DATA_DIR/channels ----------
// Identity without accounts: each device keeps a random 256-bit key; the server only ever stores its hash (memberId),
// which lets people edit/delete their own messages. Channel list: channels.json; messages: <id>.json; pictures: files/.
const CHANNELS_DIR = path.join(DATA_DIR, 'channels'), CHANNEL_FILES_DIR = path.join(CHANNELS_DIR, 'files');
const CHANNEL_MAX = 40, CHANNEL_KEEP = 5000, CHANNEL_PAGE = 50;
const channels = { list: null, retentionDays: boundedNumber(process.env.CHANNEL_RETENTION_DAYS, 180, 1, 3650), messages: new Map(), timers: new Map(), streams: new Map(), windows: new Map() };
function writeJsonAtomic(file, value) { fs.mkdirSync(path.dirname(file), { recursive: true }); const tmp = `${file}.${process.pid}.tmp`; fs.writeFileSync(tmp, JSON.stringify(value)); fs.renameSync(tmp, file); }
function channelList() {
  if (channels.list) return channels.list;
  try {
    const data = JSON.parse(fs.readFileSync(path.join(CHANNELS_DIR, 'channels.json'), 'utf8'));
    channels.list = (Array.isArray(data.channels) ? data.channels : []).filter((c) => /^[a-z0-9-]{2,40}$/.test(String(c?.id))).slice(0, CHANNEL_MAX);
    if (data.retentionDays) channels.retentionDays = boundedNumber(data.retentionDays, 180, 1, 3650);
  } catch { channels.list = [{ id: 'general', name: 'общий', topic: 'Разговоры обо всём', createdAt: Date.now(), createdBy: '' }]; saveChannelList(); }
  return channels.list;
}
function saveChannelList() { writeJsonAtomic(path.join(CHANNELS_DIR, 'channels.json'), { channels: channels.list, retentionDays: channels.retentionDays }); }
function channelMessages(id) {
  if (channels.messages.has(id)) return channels.messages.get(id);
  let list = [];
  try { const raw = JSON.parse(fs.readFileSync(path.join(CHANNELS_DIR, `${id}.json`), 'utf8')); if (Array.isArray(raw)) list = raw; } catch {}
  channels.messages.set(id, list); pruneChannel(id); return list;
}
function pruneChannel(id) {
  const list = channels.messages.get(id) || [], cutoff = Date.now() - channels.retentionDays * 86400000;
  let drop = 0; while (drop < list.length && (list[drop].at < cutoff || list.length - drop > CHANNEL_KEEP)) drop++;
  if (drop) { list.splice(0, drop).forEach(dropChannelFile); saveChannelMessages(id); }
}
function saveChannelMessages(id) {
  clearTimeout(channels.timers.get(id));
  channels.timers.set(id, setTimeout(() => { channels.timers.delete(id); try { writeJsonAtomic(path.join(CHANNELS_DIR, `${id}.json`), channels.messages.get(id) || []); } catch (error) { console.error('channel save failed', id, error.message); } }, 600));
}
function flushChannels() { for (const [id, timer] of channels.timers) { clearTimeout(timer); try { writeJsonAtomic(path.join(CHANNELS_DIR, `${id}.json`), channels.messages.get(id) || []); } catch {} } channels.timers.clear(); }
function channelMember(body) {
  const key = String(body?.memberKey || '');
  if (!/^[a-f0-9]{64}$/.test(key)) return null;
  return { id: 'm-' + crypto.createHash('sha256').update(key).digest('hex').slice(0, 24), name: cleanName(body.name) };
}
function allowMember(member, key, limit, windowMs) {
  const now = Date.now(), k = member.id + ':' + key;
  const recent = (channels.windows.get(k) || []).filter((t) => now - t < windowMs); recent.push(now); channels.windows.set(k, recent);
  if (channels.windows.size > 5000) for (const [kk, v] of channels.windows) if (!v.some((t) => now - t < 600000)) channels.windows.delete(kk);
  return recent.length <= limit;
}
function storeChannelFile(dataUrl, w, h) {
  const decoded = decodeChatImage(dataUrl); if (!decoded) return null;
  const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' }[decoded.type], id = `${crypto.randomUUID()}.${ext}`;
  fs.mkdirSync(CHANNEL_FILES_DIR, { recursive: true }); fs.writeFileSync(path.join(CHANNEL_FILES_DIR, id), decoded.buf);
  const size = (v) => Math.max(1, Math.min(10000, Math.round(Number(v) || 0)));
  return { id, w: size(w), h: size(h) };
}
function dropChannelFile(message) { const id = message?.image?.id; if (id && /^[0-9a-f-]{36}\.(png|jpg|webp|gif)$/.test(id)) fs.rm(path.join(CHANNEL_FILES_DIR, id), { force: true }, () => {}); }
function publicChannel(c) {
  const list = channelMessages(c.id), last = list[list.length - 1];
  return { id: c.id, name: c.name, topic: String(c.topic || ''), createdBy: String(c.createdBy || ''), count: list.length, last: last ? { at: last.at, name: cleanName(last.name), text: cleanChatText(last.text).slice(0, 80) || (last.image ? '🖼 картинка' : (last.files || []).length ? '📎 файл' : '') } : null };
}
function publicChannelMessage(m) {
  const out = publicChatMessage({ ...m, peerId: m.memberId, image: null });
  if (m.image?.id && /^[0-9a-f-]{36}\.(png|jpg|webp|gif)$/.test(m.image.id)) out.image = { id: m.image.id, w: Number(m.image.w) || 1, h: Number(m.image.h) || 1, url: `/api/channels/file/${m.image.id}` };
  out.pinned = Boolean(m.pinned); out.edits = Array.isArray(m.history) ? m.history.length : 0;
  return out;
}
// Live streams: channel events go to every open stream, direct-message and friend events only to the people involved.
// A stream is opened with a one-time ticket (POST /api/channels/ticket with the device key), so the key never sits in a URL.
const streamTickets = new Map();
function channelBroadcast(event, data, onlyMembers = null) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const [res, memberId] of channels.streams) {
    if (onlyMembers && !onlyMembers.has(memberId)) continue;
    try { res.write(payload); } catch { channels.streams.delete(res); }
  }
}
function cleanChannelName(value) { return String(value ?? '').normalize('NFKC').toLocaleLowerCase('ru').replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s+/g, '-').slice(0, 32); }

// One conversation engine for channels and direct messages: paging, search, send, edit, delete, reactions.
async function conversationAction({ req, res, url, action, convId, member, body, broadcast, extra = {}, meta = null }) {
  const messages = channelMessages(convId);
  if (req.method === 'GET' && action === 'pins') return json(res, 200, { messages: messages.filter((x) => x.pinned).slice(-50).map(publicChannelMessage) });
  if (req.method === 'GET' && action === 'history') {
    const message = messages.find((x) => x.id === String(url.searchParams.get('id') || '')); if (!message) return json(res, 404, { error: 'Сообщение не найдено' });
    return json(res, 200, { history: (message.history || []).map((h) => ({ text: cleanChatText(h.text), at: Number(h.at) || 0 })), current: { text: cleanChatText(message.text), at: Number(message.editedAt || message.at) } });
  }
  if (req.method === 'GET' && action === 'messages') {
    const before = Number(url.searchParams.get('before')) || Infinity, limit = boundedNumber(url.searchParams.get('limit') || CHANNEL_PAGE, CHANNEL_PAGE, 1, 100);
    const older = messages.filter((x) => x.at < before), page = older.slice(-limit);
    return json(res, 200, { messages: page.map(publicChannelMessage), more: older.length > page.length, ...(meta ? meta() : {}) });
  }
  if (req.method === 'GET' && action === 'search') {
    const q = cleanChatText(url.searchParams.get('q')).toLocaleLowerCase('ru').slice(0, 80);
    if (q.length < 2) return json(res, 200, { messages: [] });
    const found = messages.filter((x) => messageMatches(x, q)).slice(-50);
    return json(res, 200, { messages: found.map(publicChannelMessage) });
  }
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });
  if (!member) return json(res, 401, { error: 'Нужен ключ устройства' });
  const find = (id) => messages.find((x) => x.id === String(id || ''));
  if (action === 'send') {
    if (!allowMember(member, 'conv-send', 18, 10000)) return json(res, 429, { error: 'Слишком много сообщений подряд' });
    const text = cleanChatText(body.text); let image = null;
    if (body.image) {
      if (!allowMember(member, 'conv-image', 6, 60000)) return json(res, 429, { error: 'Слишком много картинок подряд — подожди минуту' });
      image = storeChannelFile(body.image.data, body.image.w, body.image.h);
      if (!image) return json(res, 400, { error: 'Картинка должна быть PNG, JPG, WebP или GIF до 4 МБ' });
    }
    const fileIds = messageFiles(body.files), forwardFrom = body.forwardFrom ? cleanName(body.forwardFrom) : '';
    if (!text && !image && !fileIds.length) return json(res, 400, { error: 'Сообщение пустое' });
    const target = body.replyToId ? find(body.replyToId) : null;
    const message = { id: crypto.randomUUID(), memberId: member.id, name: member.name, text, at: Date.now(), replyTo: target ? { id: target.id, name: target.name, text: target.text } : null, image };
    if (fileIds.length) message.files = fileIds; if (forwardFrom) message.forwardFrom = forwardFrom;
    messages.push(message); pruneChannel(convId); saveChannelMessages(convId);
    const pub = publicChannelMessage(message); broadcast('message', { ...extra, message: pub });
    return json(res, 200, { ok: true, message: pub });
  }
  if (action === 'edit' || action === 'delete') {
    if (!allowMember(member, 'conv-change', 30, 10000)) return json(res, 429, { error: 'Слишком много изменений подряд' });
    const message = find(body.messageId); if (!message) return json(res, 404, { error: 'Сообщение не найдено' });
    // 15.0: the owner of the server and helpers may remove (not edit) other people's messages in the common channels
    const moderated = action === 'delete' && message.memberId !== member.id && !/^(dm|grp)-/.test(String(convId)) && isStaff(accountOf(member));
    if (message.memberId !== member.id && !moderated) return json(res, 403, { error: 'Можно менять только свои сообщения' });
    if (moderated) audit(accountOf(member), 'delete-message', `сообщение ${message.name}: ${String(message.text || '').slice(0, 60)}`);
    if (action === 'delete') { messages.splice(messages.indexOf(message), 1); dropChannelFile(message); saveChannelMessages(convId); broadcast('removed', { ...extra, id: message.id }); return json(res, 200, { ok: true }); }
    const text = cleanChatText(body.text); if (!text) return json(res, 400, { error: 'Сообщение пустое' });
    if (text !== message.text) message.history = [...(message.history || []), { text: message.text, at: message.editedAt || message.at }].slice(-10);   // what it said before, for «история правок»
    message.text = text; message.editedAt = Date.now(); saveChannelMessages(convId);
    const pub = publicChannelMessage(message); broadcast('edited', { ...extra, message: pub }); return json(res, 200, { ok: true, message: pub });
  }
  if (action === 'pin') {
    if (!allowMember(member, 'conv-change', 30, 10000)) return json(res, 429, { error: 'Слишком много изменений подряд' });
    const message = find(body.messageId); if (!message) return json(res, 404, { error: 'Сообщение не найдено' });
    if (!message.pinned && messages.filter((x) => x.pinned).length >= 50) return json(res, 400, { error: 'Закреплено уже 50 сообщений — открепи лишние' });
    message.pinned = !message.pinned; if (!message.pinned) delete message.pinned; saveChannelMessages(convId);
    const pub = publicChannelMessage(message); broadcast('edited', { ...extra, message: pub }); return json(res, 200, { ok: true, message: pub });
  }
  if (action === 'typing') {
    if (allowMember(member, 'conv-typing', 8, 10000)) broadcast('typing', { ...extra, memberId: member.id, name: member.name });
    return json(res, 200, { ok: true });
  }
  if (action === 'react') {
    if (!allowMember(member, 'conv-react', 30, 10000)) return json(res, 429, { error: 'Слишком много реакций подряд' });
    const emoji = String(body.emoji || ''); if (!isEmojiReaction(emoji)) return json(res, 400, { error: 'Реакцией может быть только одно эмодзи' });
    const message = find(body.messageId); if (!message) return json(res, 404, { error: 'Сообщение не найдено' });
    const map = message.reactionMap && typeof message.reactionMap === 'object' ? message.reactionMap : (message.reactionMap = {});
    const who = Array.isArray(map[emoji]) ? map[emoji] : [], mine = who.findIndex((p) => p.id === member.id);
    if (mine >= 0) who.splice(mine, 1); else { if (!map[emoji] && Object.keys(map).length >= CHAT_REACTION_KINDS_LIMIT) return json(res, 400, { error: 'Слишком много разных реакций' }); who.push({ id: member.id, name: member.name }); }
    if (who.length) map[emoji] = who; else delete map[emoji];
    saveChannelMessages(convId); const pub = publicChannelMessage(message);
    broadcast('edited', { ...extra, message: pub }); return json(res, 200, { ok: true, message: pub });
  }
  return json(res, 404, { error: 'Not found' });
}

async function handleChannels(req, res, url, pathname) {
  const list = channelList();
  if (req.method === 'GET' && pathname === '/api/channels') return json(res, 200, { channels: list.map(publicChannel), retentionDays: channels.retentionDays });
  if (req.method === 'POST' && pathname === '/api/channels/ticket') {
    const member = channelMember(await readBody(req)); if (!member) return json(res, 401, { error: 'Нужен ключ устройства' });
    if (!allowMember(member, 'stream-ticket', 30, 60000) || streamTickets.size > 5000) return json(res, 429, { error: 'Слишком много переподключений — подожди минуту' });
    const ticket = crypto.randomBytes(18).toString('hex'); streamTickets.set(ticket, { memberId: member.id, at: Date.now() });
    for (const [t, v] of streamTickets) if (Date.now() - v.at > 60000) streamTickets.delete(t);
    return json(res, 200, { ticket });
  }
  if (req.method === 'GET' && pathname === '/api/channels/stream') {
    const ticket = streamTickets.get(url.searchParams.get('ticket') || ''); streamTickets.delete(url.searchParams.get('ticket') || '');
    const memberId = ticket && Date.now() - ticket.at < 60000 ? ticket.memberId : '';
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', 'Connection': 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write(`retry: 4000\n\nevent: ready\ndata: ${JSON.stringify({ personal: Boolean(memberId) })}\n\n`);
    if (channels.streams.size >= 500) return res.end();
    channels.streams.set(res, memberId); presenceChanged(memberId);
    const beat = setInterval(() => { try { res.write(': beat\n\n'); } catch {} }, 25000);
    req.on('close', () => { clearInterval(beat); channels.streams.delete(res); presenceChanged(memberId); });
    return;
  }
  if ((req.method === 'GET' || req.method === 'HEAD') && pathname.startsWith('/api/channels/file/')) {
    const id = pathname.slice('/api/channels/file/'.length);
    if (!/^[0-9a-f-]{36}\.(png|jpg|webp|gif)$/.test(id)) return json(res, 404, { error: 'Not found' });
    const file = path.join(CHANNEL_FILES_DIR, id);
    return fs.stat(file, (err, stat) => {
      if (err || !stat.isFile()) return json(res, 404, { error: 'Not found' });
      const type = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' }[id.split('.').pop()];
      res.writeHead(200, { 'Content-Type': type, 'Content-Length': stat.size, 'Cache-Control': 'private, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' });
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(file).pipe(res);
    });
  }
  if (req.method === 'POST' && pathname === '/api/channels/create') {
    const body = await readBody(req), member = channelMember(body);
    if (!member) return json(res, 401, { error: 'Нужен ключ устройства' });
    if (!allowMember(member, 'channel-create', 5, 600000)) return json(res, 429, { error: 'Слишком много новых каналов — подожди немного' });
    if (list.length >= CHANNEL_MAX) return json(res, 400, { error: `Не больше ${CHANNEL_MAX} каналов на сервере` });
    const name = cleanChannelName(body.name);
    if (name.length < 2) return json(res, 400, { error: 'Название — от 2 символов' });
    if (list.some((c) => c.name === name)) return json(res, 409, { error: 'Такой канал уже есть' });
    let id = name.replace(/[^a-z0-9-]/g, '').replace(/^-+|-+$/g, '') || 'ch'; if (id.length < 2) id = 'ch-' + id;
    while (list.some((c) => c.id === id) || id.startsWith('dm-')) id = `${id.slice(0, 32)}-${crypto.randomBytes(2).toString('hex')}`;
    const channel = { id, name, topic: cleanChatText(body.topic).slice(0, 120), createdAt: Date.now(), createdBy: member.id };
    list.push(channel); saveChannelList();
    channelBroadcast('channels-changed', { channels: list.map(publicChannel) });
    return json(res, 200, { ok: true, channel: publicChannel(channel) });
  }
  const m = /^\/api\/channels\/([a-z0-9-]{2,40})\/(messages|search|send|edit|react|delete|remove-channel|pin|pins|history|typing)$/.exec(pathname);
  if (!m) return json(res, 404, { error: 'Not found' });
  const channel = list.find((c) => c.id === m[1]); if (!channel) return json(res, 404, { error: 'Канал не найден' });
  const body = req.method === 'POST' ? await readBody(req, m[2] === 'send' ? Math.ceil(CHAT_IMAGE_BYTES * 4 / 3) + 8192 : BODY_LIMIT) : {};
  const member = req.method === 'POST' ? channelMember(body) : null;
  if (m[2] === 'remove-channel') {
    if (!member) return json(res, 401, { error: 'Нужен ключ устройства' });
    if (channel.createdBy !== member.id || channel.id === 'general') return json(res, 403, { error: 'Удалить канал может только тот, кто его создал' });
    list.splice(list.indexOf(channel), 1); saveChannelList(); (channels.messages.get(channel.id) || []).forEach(dropChannelFile);
    channels.messages.delete(channel.id); fs.rm(path.join(CHANNELS_DIR, `${channel.id}.json`), { force: true }, () => {});
    channelBroadcast('channels-changed', { channels: list.map(publicChannel) }); return json(res, 200, { ok: true });
  }
  return conversationAction({ req, res, url, action: m[2], convId: channel.id, member, body, extra: { channelId: channel.id }, broadcast: (kind, data) => { channelBroadcast(`channel-${kind}`, data); if (kind === 'message') pushMentions(data.message, channel, member.id); } });
}

// ---------- 12.0: uploaded files of any type (DATA_DIR/files), search across everything, link previews ----------
const FILES_DIR = path.join(DATA_DIR, 'files'), FILES_INDEX = path.join(FILES_DIR, 'index.json');
const MAX_FILE_BYTES = boundedNumber(process.env.MAX_FILE_MB, 50, 1, 2048) * 1024 * 1024;
const FILES_TOTAL_BYTES = boundedNumber(process.env.FILES_TOTAL_MB, 5000, 10, 1000000) * 1024 * 1024, FILES_PER_MESSAGE = 10;
const uploaded = { map: null, timer: 0, total: 0 };
function fileIndex() {
  if (!uploaded.map) {
    uploaded.map = new Map();
    try { for (const [id, v] of Object.entries(JSON.parse(fs.readFileSync(FILES_INDEX, 'utf8')).files || {})) if (/^[0-9a-f-]{36}$/.test(id) && v && fs.existsSync(path.join(FILES_DIR, id))) { uploaded.map.set(id, v); uploaded.total += Number(v.size) || 0; } } catch {}
  }
  return uploaded.map;
}
function saveFileIndex() { clearTimeout(uploaded.timer); uploaded.timer = setTimeout(() => { try { writeJsonAtomic(FILES_INDEX, { files: Object.fromEntries(fileIndex()) }); } catch {} }, 600); }
function cleanFileName(value) { return String(value ?? '').normalize('NFKC').replace(/[\u0000-\u001F\u007F<>:"/\\|?*]/g, '').replace(/\s+/g, ' ').replace(/^\.+/, '').trim().slice(0, 120) || 'файл'; }
function cleanFileType(value) { const t = String(value || '').toLowerCase().split(';')[0].trim(); return /^[a-z0-9.+-]{1,40}\/[a-z0-9.+-]{1,80}$/.test(t) ? t : 'application/octet-stream'; }
// Only these are shown inside the app or the browser; everything else is always a download.
const INLINE_FILE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'video/mp4', 'video/webm', 'audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/mp4', 'application/pdf', 'text/plain']);
function publicFile(id) { const v = fileIndex().get(id); return v ? { id, name: v.name, size: v.size, type: v.type, w: v.w || 0, h: v.h || 0, url: `/api/files/${id}/${encodeURIComponent(v.name)}` } : null; }
function messageFiles(list) { return [...new Set((Array.isArray(list) ? list : []).map((x) => String(x?.id ?? x)))].filter((id) => /^[0-9a-f-]{36}$/.test(id) && fileIndex().has(id)).slice(0, FILES_PER_MESSAGE); }
function messageMatches(x, q) {
  return String(x.text || '').toLocaleLowerCase('ru').includes(q) || cleanName(x.name).toLocaleLowerCase('ru').includes(q) || messageFiles(x.files).some((id) => String(fileIndex().get(id)?.name || '').toLocaleLowerCase('ru').includes(q));
}
// Files older than the message retention are removed (their messages are gone by then).
function sweepFiles() {
  const limit = Date.now() - channels.retentionDays * 86400000; let changed = false;
  for (const [id, v] of fileIndex()) if ((Number(v.at) || 0) < limit) { uploaded.map.delete(id); uploaded.total -= Number(v.size) || 0; changed = true; fs.rm(path.join(FILES_DIR, id), { force: true }, () => {}); }
  if (changed) saveFileIndex();
}
setTimeout(() => { try { sweepFiles(); } catch {} }, 30000).unref?.(); setInterval(() => { try { sweepFiles(); } catch {} }, 6 * 3600000).unref?.();
// «Прочитано» in direct messages: conversation → account → time of the last read message.
let dmReadsCache = null, dmReadsTimer = 0;
function dmReads() { if (!dmReadsCache) { try { dmReadsCache = JSON.parse(fs.readFileSync(path.join(CHANNELS_DIR, 'reads.json'), 'utf8')) || {}; } catch { dmReadsCache = {}; } } return dmReadsCache; }
function saveDmReads() { clearTimeout(dmReadsTimer); dmReadsTimer = setTimeout(() => { try { writeJsonAtomic(path.join(CHANNELS_DIR, 'reads.json'), dmReads()); } catch {} }, 800); }

// Link previews: the SERVER reads the page, so it must never be tricked into reading the inside of its own network.
const LINK_PREVIEW = process.env.LINK_PREVIEW !== '0', PREVIEW_LOCAL = process.env.LINK_PREVIEW_ALLOW_LOCAL === '1';   // the second one is for tests only
const previewCache = new Map(), previewImages = new Map();
function privateAddress(ip) {
  if (net.isIPv4(ip)) { const [a, b] = ip.split('.').map(Number); return a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127) || a >= 224; }
  const v = String(ip).toLowerCase(); if (v.startsWith('::ffff:')) return privateAddress(v.slice(7));
  return v === '::1' || v === '::' || /^f[cd]/.test(v) || /^fe[89ab]/.test(v) || v.startsWith('ff');
}
function safeFetch(target, { maxBytes, timeout = 5000, redirects = 3 } = {}) {
  return new Promise((resolve, reject) => {
    let u; try { u = new URL(target); } catch { return reject(new Error('bad url')); }
    if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) return reject(new Error('bad url'));
    if (!PREVIEW_LOCAL && u.port && !['80', '443', '8080', '8443'].includes(u.port)) return reject(new Error('bad port'));
    dns.lookup(u.hostname.replace(/^\[|\]$/g, ''), { all: true }, (err, list) => {
      if (err || !list?.length || (!PREVIEW_LOCAL && list.some((a) => privateAddress(a.address)))) return reject(new Error('blocked address'));
      const lib = u.protocol === 'https:' ? https : http;
      // Connect to the address that was checked (not to the name again), so a second DNS answer cannot redirect us inside.
      const request = lib.request({ host: list[0].address, family: list[0].family, port: u.port || (u.protocol === 'https:' ? 443 : 80), path: u.pathname + u.search, method: 'GET', servername: u.hostname,
        headers: { Host: u.host, 'User-Agent': 'VoxoraLinkPreview/1.0', Accept: 'text/html,image/*;q=0.9,*/*;q=0.1', 'Accept-Encoding': 'identity', 'Accept-Language': 'ru,en;q=0.8' }, timeout }, (r) => {
        if ([301, 302, 303, 307, 308].includes(r.statusCode) && r.headers.location) {
          r.resume(); if (redirects <= 0) return reject(new Error('too many redirects'));
          let next; try { next = new URL(r.headers.location, u).href; } catch { return reject(new Error('bad redirect')); }
          return resolve(safeFetch(next, { maxBytes, timeout, redirects: redirects - 1 }));
        }
        const chunks = []; let total = 0, done = false;
        const finish = () => { if (done) return; done = true; resolve({ status: r.statusCode, type: String(r.headers['content-type'] || '').toLowerCase(), buf: Buffer.concat(chunks), url: u.href }); };
        r.on('data', (c) => { total += c.length; if (total > maxBytes) { chunks.push(c.subarray(0, Math.max(0, c.length - (total - maxBytes)))); finish(); r.destroy(); } else chunks.push(c); });
        r.on('end', finish); r.on('error', (e) => (done ? null : reject(e)));
      });
      request.on('timeout', () => request.destroy(new Error('timeout'))); request.on('error', reject); request.end();
    });
  });
}
const unescapeHtml = (v) => String(v || '').replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos|nbsp);/gi, (m, e) => { e = e.toLowerCase(); if (e[0] === '#') { const n = e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return n > 31 && n < 0x110000 ? String.fromCodePoint(n) : ''; } return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }[e]; });
function parsePreview(html, pageUrl) {
  const head = html.slice(0, 300000), metas = {};
  for (const tag of head.match(/<meta\b[^>]*>/gi) || []) {
    const key = /\b(?:property|name)\s*=\s*["']?([^"'\s>]+)/i.exec(tag)?.[1]?.toLowerCase(), value = /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag);
    if (key && value && !(key in metas)) metas[key] = unescapeHtml(value[1] ?? value[2] ?? value[3]);
  }
  const clean = (v, n) => cleanChatText(String(v || '').replace(/\s+/g, ' ')).slice(0, n);
  const title = clean(metas['og:title'] || metas['twitter:title'] || unescapeHtml(/<title[^>]*>([^<]{1,300})/i.exec(head)?.[1]), 140);
  if (!title) return null;
  let image = ''; try { const raw = metas['og:image'] || metas['og:image:url'] || metas['twitter:image']; if (raw) { const abs = new URL(raw, pageUrl); if (['http:', 'https:'].includes(abs.protocol)) image = abs.href; } } catch {}
  let site = ''; try { site = clean(metas['og:site_name'], 60) || new URL(pageUrl).hostname.replace(/^www\./, ''); } catch {}
  return { url: pageUrl, title, description: clean(metas['og:description'] || metas.description || metas['twitter:description'], 240), site, image };
}
async function linkPreview(target) {
  const now = Date.now(), cached = previewCache.get(target); if (cached && now - cached.at < 86400000) return cached.value;
  let value = null;
  try {
    const page = await Promise.race([safeFetch(target, { maxBytes: 512 * 1024 }), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 8000))]);
    if (page.status === 200 && page.type.includes('text/html')) value = parsePreview(page.buf.toString('utf8'), page.url);
  } catch {}
  if (value?.image) { const key = crypto.createHash('sha256').update(value.image).digest('hex').slice(0, 32); previewImages.set(key, { url: value.image, at: now }); value = { ...value, image: `/api/preview/image/${key}` }; }
  previewCache.set(target, { at: now, value }); if (previewCache.size > 500) previewCache.delete(previewCache.keys().next().value);
  if (previewImages.size > 600) previewImages.delete(previewImages.keys().next().value);
  return value;
}
async function handleExtras(req, res, url, pathname) {
  const headerMember = () => channelMember({ memberKey: req.headers['x-voxora-key'], name: '' });
  // ---- upload: the raw file is the request body, streamed to disk ----
  if (req.method === 'POST' && pathname === '/api/files/upload') {
    const member = headerMember(); if (!member) { req.resume(); return json(res, 401, { error: 'Нужен ключ устройства' }); }
    if (!allowMember(member, 'file-upload', 30, 60000)) { req.resume(); return json(res, 429, { error: 'Слишком много файлов подряд — подожди минуту' }); }
    const declared = Number(req.headers['content-length']) || 0;
    if (declared > MAX_FILE_BYTES) { req.resume(); return json(res, 413, { error: `Файл больше ${Math.round(MAX_FILE_BYTES / 1048576)} МБ — сервер такие не принимает` }); }
    fileIndex(); if (uploaded.total + declared > FILES_TOTAL_BYTES) { req.resume(); return json(res, 507, { error: 'На сервере закончилось место для файлов' }); }
    let name = 'файл'; try { name = cleanFileName(decodeURIComponent(String(req.headers['x-file-name'] || ''))); } catch {}
    const id = crypto.randomUUID(), tmp = path.join(FILES_DIR, id + '.part'), type = cleanFileType(req.headers['content-type']);
    fs.mkdirSync(FILES_DIR, { recursive: true });
    const result = await new Promise((resolve) => {
      const out = fs.createWriteStream(tmp); let total = 0, failed = '';
      req.on('data', (chunk) => { total += chunk.length; if (total > MAX_FILE_BYTES && !failed) { failed = 'big'; req.unpipe(out); out.destroy(); req.resume(); } });
      req.on('aborted', () => { failed = failed || 'aborted'; out.destroy(); });
      req.on('error', () => { failed = failed || 'aborted'; out.destroy(); });
      out.on('error', () => { failed = failed || 'disk'; resolve({ failed, total }); });
      out.on('close', () => resolve({ failed, total }));
      req.pipe(out);
    });
    if (result.failed || !result.total) { fs.rm(tmp, { force: true }, () => {}); if (result.failed === 'aborted') return; return json(res, result.failed === 'big' ? 413 : 400, { error: result.failed === 'big' ? `Файл больше ${Math.round(MAX_FILE_BYTES / 1048576)} МБ — сервер такие не принимает` : 'Файл не получен' }); }
    fs.renameSync(tmp, path.join(FILES_DIR, id));
    const dims = /^(\d{1,5})x(\d{1,5})$/.exec(String(req.headers['x-image-size'] || ''));
    fileIndex().set(id, { name, size: result.total, type, w: dims ? Number(dims[1]) : 0, h: dims ? Number(dims[2]) : 0, at: Date.now(), by: member.id }); uploaded.total += result.total; saveFileIndex();
    return json(res, 200, { ok: true, file: publicFile(id), maxBytes: MAX_FILE_BYTES });
  }
  if (req.method === 'GET' && pathname === '/api/files/limits') return json(res, 200, { maxBytes: MAX_FILE_BYTES, perMessage: FILES_PER_MESSAGE, linkPreview: LINK_PREVIEW });
  // ---- download (with ranges, so video can be scrubbed) ----
  const fileMatch = /^\/api\/files\/([0-9a-f-]{36})(?:\/[^/]*)?$/.exec(pathname);
  if (fileMatch && (req.method === 'GET' || req.method === 'HEAD')) {
    const meta = fileIndex().get(fileMatch[1]); if (!meta) return json(res, 404, { error: 'Файл не найден или срок его хранения вышел' });
    const file = path.join(FILES_DIR, fileMatch[1]), inline = INLINE_FILE_TYPES.has(meta.type) && url.searchParams.get('download') !== '1';
    let stat; try { stat = fs.statSync(file); } catch { return json(res, 404, { error: 'Файл не найден' }); }
    const headers = { 'Content-Type': inline ? meta.type + (meta.type === 'text/plain' ? '; charset=utf-8' : '') : 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(meta.name)}`, 'Content-Security-Policy': "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; media-src 'self'", 'Cross-Origin-Resource-Policy': 'same-origin' };
    const range = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || ''));
    if (range && (range[1] || range[2])) {
      let start = range[1] ? Number(range[1]) : Math.max(0, stat.size - Number(range[2])), end = range[1] && range[2] ? Math.min(Number(range[2]), stat.size - 1) : stat.size - 1;
      if (!(start <= end) || start >= stat.size) { res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` }); return res.end(); }
      res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${stat.size}`, 'Content-Length': end - start + 1 });
      if (req.method === 'HEAD') return res.end();
      const stream = fs.createReadStream(file, { start, end }); stream.on('error', () => res.destroy()); res.on('close', () => stream.destroy()); return stream.pipe(res);
    }
    res.writeHead(200, { ...headers, 'Content-Length': stat.size });
    if (req.method === 'HEAD') return res.end();
    const stream = fs.createReadStream(file); stream.on('error', () => res.destroy()); res.on('close', () => stream.destroy()); return stream.pipe(res);
  }
  // ---- one search over every channel and every direct conversation of this person ----
  if (req.method === 'GET' && pathname === '/api/search') {
    const member = headerMember(); if (!member) return json(res, 401, { error: 'Нужен ключ устройства' });
    if (!allowMember(member, 'search-all', 40, 60000)) return json(res, 429, { error: 'Слишком много запросов — подожди немного' });
    const q = cleanChatText(url.searchParams.get('q')).toLocaleLowerCase('ru').slice(0, 80), from = cleanName(url.searchParams.get('from') || '').toLocaleLowerCase('ru');
    const where = String(url.searchParams.get('in') || ''), withFiles = url.searchParams.get('files') === '1', after = Number(url.searchParams.get('after')) || 0, before = Number(url.searchParams.get('before')) || Infinity;
    if (q.length < 2 && !withFiles && !(from && from !== 'guest')) return json(res, 200, { results: [] });
    const places = channelList().map((c) => ({ kind: 'channel', id: c.id, name: c.name, convId: c.id }));
    const me = accountOf(member); if (me) for (const friend of (me.friends || []).map(accountById).filter(Boolean)) places.push({ kind: 'dm', id: friend.id, name: friend.name, convId: dmConvId(me.id, friend.id) });
    if (me) for (const group of groupsOf(me)) places.push({ kind: 'group', id: group.id, name: cleanRoomTitle(group.name, 'Беседа'), convId: 'grp-' + group.id });
    const results = [];
    for (const place of places) {
      if (where && where !== place.kind + ':' + place.id) continue;
      for (const x of channelMessages(place.convId)) {
        if (x.at < after || x.at > before) continue;
        if (withFiles && !(x.image || (x.files || []).length)) continue;
        if (url.searchParams.get('from') && cleanName(x.name).toLocaleLowerCase('ru') !== from) continue;
        if (q.length >= 2 && !messageMatches(x, q)) continue;
        results.push({ kind: place.kind, id: place.id, name: place.name, message: publicChannelMessage(x) });
      }
    }
    results.sort((a, b) => b.message.at - a.message.at);
    return json(res, 200, { results: results.slice(0, 100), total: results.length });
  }
  // ---- link preview ----
  if (req.method === 'POST' && pathname === '/api/preview') {
    const body = await readBody(req, 8192), member = channelMember(body); if (!member) return json(res, 401, { error: 'Нужен ключ устройства' });
    if (!LINK_PREVIEW) return json(res, 200, { preview: null, off: true });
    if (!allowMember(member, 'link-preview', 40, 60000)) return json(res, 429, { error: 'Слишком много запросов — подожди немного' });
    const target = String(body.url || '').slice(0, 2000); if (!/^https?:\/\//i.test(target)) return json(res, 400, { error: 'Нужна ссылка http или https' });
    return json(res, 200, { preview: await linkPreview(target) });
  }
  const imageMatch = /^\/api\/preview\/image\/([0-9a-f]{32})$/.exec(pathname);
  if (imageMatch && req.method === 'GET') {   // only pictures that a preview has already pointed to — never an open proxy
    const entry = previewImages.get(imageMatch[1]); if (!entry || !LINK_PREVIEW) return json(res, 404, { error: 'Not found' });
    try {
      const got = await Promise.race([safeFetch(entry.url, { maxBytes: 3 * 1024 * 1024 }), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 8000))]);
      const type = got.type.split(';')[0].trim();
      if (got.status !== 200 || !['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(type)) return json(res, 404, { error: 'Not found' });
      res.writeHead(200, { 'Content-Type': type, 'Content-Length': got.buf.length, 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin' }); return res.end(got.buf);
    } catch { return json(res, 404, { error: 'Not found' }); }
  }
  return json(res, 404, { error: 'Not found' });
}

// ---------- 12.0: server events — «собираемся в пятницу в 20:00» (DATA_DIR/schedule.json) ----------
const SCHEDULE_FILE = path.join(DATA_DIR, 'schedule.json'), SCHEDULE_MAX = 50, SCHEDULE_KEEP_AFTER = 6 * 3600000;
let scheduleCache = null;
function scheduleList() {
  if (!scheduleCache) { try { const data = JSON.parse(fs.readFileSync(SCHEDULE_FILE, 'utf8')); scheduleCache = Array.isArray(data.events) ? data.events : []; } catch { scheduleCache = []; } }
  const fresh = scheduleCache.filter((e) => Number(e.at) + SCHEDULE_KEEP_AFTER > Date.now());   // a finished event leaves by itself
  if (fresh.length !== scheduleCache.length) { scheduleCache = fresh; try { writeJsonAtomic(SCHEDULE_FILE, { events: scheduleCache }); } catch {} }
  return scheduleCache;
}
function publicEvent(e) {
  return { id: String(e.id), title: cleanRoomTitle(e.title, 'Событие'), at: Number(e.at) || 0, roomId: String(e.roomId || ''), roomTitle: e.roomId && rooms.get(e.roomId) ? rooms.get(e.roomId).title : cleanRoomTitle(e.roomTitle || '', ''),
    note: cleanRoomTopic(e.note), by: String(e.by || ''), byName: cleanName(e.byName), going: (Array.isArray(e.going) ? e.going : []).slice(0, 100).map((g) => ({ id: String(g.id || ''), name: cleanName(g.name) })) };
}
const publicSchedule = () => scheduleList().slice().sort((a, b) => a.at - b.at).map(publicEvent);
function saveSchedule() { writeJsonAtomic(SCHEDULE_FILE, { events: scheduleList() }); channelBroadcast('schedule-changed', { events: publicSchedule() }); }
async function handleSchedule(req, res, pathname) {
  if (req.method === 'GET' && pathname === '/api/schedule') return json(res, 200, { events: publicSchedule() });
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });
  const body = await readBody(req), member = channelMember(body);
  if (!member) return json(res, 401, { error: 'Нужен ключ устройства' });
  const list = scheduleList();
  if (pathname === '/api/schedule/create') {
    if (!allowMember(member, 'schedule-create', 6, 600000)) return json(res, 429, { error: 'Слишком много новых событий — подожди немного' });
    if (list.length >= SCHEDULE_MAX) return json(res, 400, { error: `Не больше ${SCHEDULE_MAX} событий на сервере` });
    const title = String(body.title ?? '').normalize('NFKC').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60), at = Math.round(Number(body.at) || 0);
    if (title.length < 2) return json(res, 400, { error: 'Название события — от 2 символов' });
    if (!(at > Date.now() - 300000 && at < Date.now() + 366 * 86400000)) return json(res, 400, { error: 'Время события — от «сейчас» до года вперёд' });
    const roomId = String(body.roomId || '').slice(0, 64), room = roomId && rooms.get(roomId);
    const event = { id: crypto.randomUUID(), title, at, roomId: room ? roomId : '', roomTitle: room ? room.title : '', note: cleanRoomTopic(body.note), by: member.id, byName: member.name, going: [{ id: member.id, name: member.name }], createdAt: Date.now() };
    list.push(event); saveSchedule();
    return json(res, 200, { ok: true, event: publicEvent(event) });
  }
  const event = list.find((e) => e.id === String(body.id || '')); if (!event) return json(res, 404, { error: 'Событие не найдено — возможно, оно уже прошло' });
  if (pathname === '/api/schedule/going') {
    if (!allowMember(member, 'schedule-going', 30, 60000)) return json(res, 429, { error: 'Слишком много изменений подряд' });
    event.going = (event.going || []).filter((g) => g.id !== member.id); if (body.going !== false) event.going.push({ id: member.id, name: member.name });
    saveSchedule(); return json(res, 200, { ok: true, event: publicEvent(event) });
  }
  if (pathname === '/api/schedule/delete') {
    if (event.by !== member.id) return json(res, 403, { error: 'Отменить событие может только тот, кто его создал' });
    list.splice(list.indexOf(event), 1); saveSchedule(); return json(res, 200, { ok: true });
  }
  return json(res, 404, { error: 'Not found' });
}

// ---------- Optional accounts, friends and direct messages (DATA_DIR/accounts.json) ----------
// An account is a name + password (scrypt hash) that ties several device keys together. Nothing requires it.
const ACCOUNTS_FILE = path.join(DATA_DIR, 'accounts.json');
const accounts = { list: null, groups: [], byDevice: new Map(), attempts: new Map() };
function indexAccounts() { accounts.byDevice.clear(); for (const a of accounts.list) for (const d of a.devices || []) accounts.byDevice.set(d, a); }
function accountList() {
  if (accounts.list) return accounts.list;
  try { const d = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8')); accounts.list = Array.isArray(d.accounts) ? d.accounts : []; accounts.groups = Array.isArray(d.groups) ? d.groups : []; } catch { accounts.list = []; accounts.groups = []; }
  indexAccounts(); return accounts.list;
}
function saveAccounts() { writeJsonAtomic(ACCOUNTS_FILE, { accounts: accounts.list, groups: accounts.groups }); indexAccounts(); }
const nameKey = (n) => cleanName(n).toLocaleLowerCase('ru');
const accountOf = (member) => { accountList(); return member ? accounts.byDevice.get(member.id) || null : null; };
const accountById = (id) => accountList().find((a) => a.id === id) || null;
const passwordHash = (password, salt) => crypto.scryptSync(String(password), salt, 64).toString('base64');
function devicesOf(...list) { const set = new Set(); for (const a of list) for (const d of a?.devices || []) set.add(d); return set; }
function accountStatus(a) {
  const devices = new Set(a.devices || []); let online = false, room = null, activity = null;
  for (const p of peers.values()) if (p.memberId && devices.has(p.memberId)) {
    online = true; const r = rooms.get(p.roomId); if (r) room = { id: p.roomId, title: r.title };
    if (p.activity && typeof p.activity === 'object' && p.activity.name) activity = { name: String(p.activity.name).slice(0, 60) };
  }
  if (!online) for (const id of channels.streams.values()) if (devices.has(id)) { online = true; break; }
  return { online, room, activity };
}
// ---- 12.0: profile card, notes, block list, groups, presence, device codes ----
const GROUP_MAX = 10, GROUPS_PER_ACCOUNT = 30;
function cleanCardText(value, max) { return String(value ?? '').normalize('NFKC').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f<>]/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, max); }
function cleanTimeZone(value) { const tz = String(value || '').slice(0, 60); if (!tz) return ''; try { new Intl.DateTimeFormat('en', { timeZone: tz }); return tz; } catch { return ''; } }
// What other people may see of an account: about, banner, a status that has not expired, the time zone.
function publicCard(a) {
  const card = a?.card && typeof a.card === 'object' ? a.card : {}, status = card.status && typeof card.status === 'object' ? card.status : null;
  const live = status && status.text && (!status.until || status.until > Date.now());
  const banner = card.banner && /^[0-9a-f-]{36}$/.test(card.banner) ? publicFile(card.banner) : null;
  return { about: cleanCardText(card.about, 300), banner: banner && /^image\/(png|jpeg|webp|gif)$/.test(banner.type) ? banner.url : '', status: live ? { text: cleanCardText(status.text, 60).replace(/\n/g, ' '), until: Number(status.until) || 0 } : null, tz: cleanTimeZone(card.tz) };
}
const blocks = (a, b) => (a?.blocked || []).includes(b?.id);
const groupsOf = (a) => { accountList(); return accounts.groups.filter((g) => (g.members || []).includes(a.id)); };
const groupById = (id) => { accountList(); return accounts.groups.find((g) => g.id === id) || null; };
const groupView = (g) => ({ id: g.id, name: cleanRoomTitle(g.name, 'Беседа'), createdBy: g.createdBy, members: (g.members || []).map(accountById).filter(Boolean).map((m) => ({ id: m.id, name: m.name, ...accountStatus(m) })) });
const groupDevices = (g) => devicesOf(...(g.members || []).map(accountById).filter(Boolean));
// A friend came online / went into a room / left: tell that person's friends (their lists refresh and may notify).
const presenceTimers = new Map();
function presenceChanged(memberId) {
  if (!memberId) return; accountList(); const account = accounts.byDevice.get(memberId); if (!account || presenceTimers.has(account.id)) return;
  presenceTimers.set(account.id, setTimeout(() => { presenceTimers.delete(account.id); const friends = (account.friends || []).map(accountById).filter(Boolean); if (friends.length) channelBroadcast('friends-changed', { presence: account.id }, devicesOf(...friends)); }, 900));
}
// «Войти по коду»: a signed-in device shows six digits, a new device types them within five minutes.
const linkCodes = new Map();
function accountView(a) {
  const list = accountList(), brief = (x) => ({ id: x.id, name: x.name });
  return {
    account: { id: a.id, name: a.name, role: roleOf(a), profile: a.profile || null, card: publicCard(a), statusRaw: a.card?.status || null },
    friends: (a.friends || []).map(accountById).filter(Boolean).map((f) => ({ ...brief(f), ...accountStatus(f), card: publicCard(f) })),
    notes: a.notes && typeof a.notes === 'object' ? a.notes : {},
    blocked: (a.blocked || []).map(accountById).filter(Boolean).map(brief),
    blockedMembers: (a.blocked || []).map(accountById).filter(Boolean).flatMap((x) => x.devices || []),
    groups: groupsOf(a).map(groupView),
    incoming: (a.incoming || []).map(accountById).filter(Boolean).map(brief),
    outgoing: list.filter((x) => (x.incoming || []).includes(a.id)).map(brief)
  };
}
function notifyAccounts(...list) { channelBroadcast('friends-changed', {}, devicesOf(...list)); }
function loginLimited(req, key) {
  const now = Date.now(), k = `${req.socket.remoteAddress}|${key}`, recent = (accounts.attempts.get(k) || []).filter((t) => now - t < 600000);
  recent.push(now); accounts.attempts.set(k, recent); return recent.length > 8;
}
const dmConvId = (a, b) => 'dm-' + crypto.createHash('sha256').update([a, b].sort().join('|')).digest('hex').slice(0, 24);
async function handleAccounts(req, res, url, pathname) {
  const dm = /^\/api\/dm\/(a-[a-f0-9]{16})\/(messages|search|send|edit|react|delete|pin|pins|history|typing|read)$/.exec(pathname);
  const grp = /^\/api\/group\/(g-[a-f0-9]{16})\/(messages|search|send|edit|react|delete|pin|pins|history|typing|rename|leave|add)$/.exec(pathname);
  if (req.method !== 'POST' && !((dm || grp || pathname === '/api/account/card') && req.method === 'GET')) return json(res, 405, { error: 'Method not allowed' });
  const body = req.method === 'POST' ? await readBody(req, dm?.[2] === 'send' ? Math.ceil(CHAT_IMAGE_BYTES * 4 / 3) + 8192 : BODY_LIMIT) : {};
  // Reading a DM needs the device key too: sent in a header for GET requests (never in the URL).
  const member = channelMember(req.method === 'POST' ? body : { memberKey: req.headers['x-voxora-key'], name: '' });
  if (!member) return json(res, 401, { error: 'Нужен ключ устройства' });
  const me = accountOf(member), list = accountList();
  if (pathname === '/api/account/me') return json(res, 200, me ? accountView(me) : { account: null });
  // ---- 15.0: notifications to a phone ----
  if (pathname === '/api/push/key') return json(res, 200, { key: pushState().publicKey });
  if (pathname === '/api/push/subscribe') {
    const sub = body.subscription;
    if (!sub || typeof sub.endpoint !== 'string' || sub.endpoint.length > 1000 || !pushEndpointOk(sub.endpoint) || unb64u(sub.keys?.p256dh).length !== 65 || unb64u(sub.keys?.auth).length !== 16) return json(res, 400, { error: 'Сервер не принимает такую подписку на уведомления' });
    const s = pushState(); s.subs = s.subs.filter((x) => x.endpoint !== sub.endpoint);
    while (s.subs.filter((x) => x.memberId === member.id).length >= 5) s.subs.splice(s.subs.findIndex((x) => x.memberId === member.id), 1);
    if (s.subs.length >= 5000) return json(res, 503, { error: 'На сервере слишком много подписок' });
    s.subs.push({ endpoint: sub.endpoint, keys: { p256dh: String(sub.keys.p256dh), auth: String(sub.keys.auth) }, memberId: member.id, at: Date.now() });
    writeJsonAtomic(PUSH_FILE, s); return json(res, 200, { ok: true });
  }
  if (pathname === '/api/push/unsubscribe') { const s = pushState(), before = s.subs.length; s.subs = s.subs.filter((x) => !(x.memberId === member.id && (!body.endpoint || x.endpoint === body.endpoint))); if (s.subs.length !== before) writeJsonAtomic(PUSH_FILE, s); return json(res, 200, { ok: true }); }
  if (pathname === '/api/push/test') { if (!allowMember(member, 'push-test', 5, 60000)) return json(res, 429, { error: 'Слишком часто' }); return json(res, 200, { ok: true, sent: pushTo(new Set([member.id]), { title: 'VEYNELO', body: 'Уведомления на это устройство работают', tag: 'test' }, { skipOnline: false }) }); }
  // ---- 15.0: roles and the owner's panel ----
  if (pathname === '/api/server/role') { if (!hasOwner()) ownerClaimCode(); return json(res, 200, { role: roleOf(me), hasOwner: hasOwner(), createRooms: adminState().createRooms }); }
  if (pathname === '/api/server/claim') {
    if (!me) return json(res, 403, { error: 'Сначала войди в аккаунт — хозяином становится аккаунт, а не устройство' });
    if (hasOwner()) return json(res, 409, { error: 'У сервера уже есть хозяин' });
    if (loginLimited(req, 'claim')) return json(res, 429, { error: 'Слишком много попыток — подожди 10 минут' });
    const code = ownerClaimCode(), given = String(body.code || '').replace(/\D/g, '');
    if (!code || given.length !== code.length || !crypto.timingSafeEqual(Buffer.from(given), Buffer.from(code))) return json(res, 403, { error: 'Код не подошёл. Он лежит на сервере в файле owner-claim.txt' });
    me.role = 'owner'; saveAccounts(); try { fs.unlinkSync(OWNER_CLAIM_FILE); } catch {}
    audit(me, 'owner', 'стал хозяином сервера');
    return json(res, 200, { ok: true, role: 'owner' });
  }
  if (pathname.startsWith('/api/server/')) {
    if (!isStaff(me)) return json(res, 403, { error: 'Это доступно хозяину сервера и помощникам' });
    const owner = roleOf(me) === 'owner';
    if (pathname === '/api/server/panel') {
      const s = adminState();
      return json(res, 200, { role: roleOf(me), notice: serverNotice(), noticeFromFile: s.notice === null && Boolean(SERVER_NOTICE), createRooms: s.createRooms, retentionDays: (channelList(), channels.retentionDays),
        people: list.map((a) => ({ id: a.id, name: a.name, role: roleOf(a), online: accountStatus(a).online, createdAt: a.createdAt || 0 })).sort((a, b) => ({ owner: 0, helper: 1, member: 2 })[a.role] - ({ owner: 0, helper: 1, member: 2 })[b.role] || a.name.localeCompare(b.name, 'ru')),
        // people in rooms right now whose device belongs to no account
        guests: [...peers.values()].filter((p) => !accounts.byDevice.get(p.memberId)).map((p) => ({ name: String(p.name || 'Гость').slice(0, 28), room: String(rooms.get(p.roomId)?.title || p.roomId || '').slice(0, 48) })).sort((a, b) => a.room.localeCompare(b.room, 'ru') || a.name.localeCompare(b.name, 'ru')).slice(0, 100),
        audit: s.audit.slice(-100).reverse(), rooms: rooms.size, peers: peers.size, version: VERSION, backups: backupSummary(), invites: inviteList().map((i) => ({ roomId: i.roomId, by: i.by, expiresAt: i.expiresAt, usesLeft: i.usesLeft, id: i.token.slice(0, 6) })) });
    }
    if (pathname === '/api/server/set') {
      if (!owner) return json(res, 403, { error: 'Менять настройки сервера может только хозяин' });
      const s = adminState();
      if (body.notice !== undefined) { s.notice = body.notice === null ? null : cleanNotice(body.notice); audit(me, 'notice', s.notice === null ? 'вернул объявление из файла настроек' : s.notice || 'убрал объявление'); }
      if (body.createRooms !== undefined) { if (!['all', 'members', 'helpers'].includes(body.createRooms)) return json(res, 400, { error: 'Неизвестное значение' }); s.createRooms = body.createRooms; audit(me, 'create-rooms', ({ all: 'комнаты создают все', members: 'комнаты создают участники с аккаунтом', helpers: 'комнаты создают хозяин и помощники' })[s.createRooms]); }
      // how long channel messages are kept: only a few sane terms, and never while the list of channels is not loaded (saving would lose it)
      if (body.retentionDays !== undefined) { const days = Number(body.retentionDays); if (![30, 90, 180, 365, 3650].includes(days)) return json(res, 400, { error: 'Неизвестный срок хранения' });
        channelList(); channels.retentionDays = days; saveChannelList(); audit(me, 'retention', days >= 3650 ? 'сообщения каналов хранятся без срока' : `сообщения каналов хранятся ${days} дн.`); }
      saveAdmin(); return json(res, 200, { ok: true, notice: serverNotice(), createRooms: s.createRooms, retentionDays: (channelList(), channels.retentionDays) });
    }
    if (pathname === '/api/server/set-role') {
      if (!owner) return json(res, 403, { error: 'Назначать помощников может только хозяин' });
      const target = accountById(String(body.id || '')), role = body.role === 'helper' ? 'helper' : body.role === 'member' ? 'member' : '';
      if (!target || !role) return json(res, 400, { error: 'Не найдено' });
      if (target.id === me.id) return json(res, 400, { error: 'Свою роль хозяина так не меняют' });
      if (role === 'helper') target.role = 'helper'; else delete target.role;
      saveAccounts(); audit(me, 'role', `${target.name}: ${role === 'helper' ? 'помощник' : 'участник'}`); notifyAccounts(target);
      return json(res, 200, { ok: true });
    }
    if (pathname === '/api/server/revoke-invite') {
      const before = inviteList().length; invites = inviteList().filter((i) => i.token.slice(0, 6) !== String(body.id || '')); const gone = before - invites.length; saveInvites();
      if (gone) audit(me, 'invite', 'отозвал приглашение'); return json(res, 200, { ok: true, revoked: gone });
    }
    return json(res, 404, { error: 'Not found' });
  }
  if (pathname === '/api/account/register' || pathname === '/api/account/login') {
    if (me) return json(res, 409, { error: 'На этом устройстве уже выполнен вход' });
    const name = cleanName(body.name), password = String(body.password || '');
    if (loginLimited(req, nameKey(name))) return json(res, 429, { error: 'Слишком много попыток — подожди 10 минут' });
    if (password.length < 6 || password.length > 128) return json(res, 400, { error: 'Пароль — от 6 символов' });
    let account = list.find((a) => a.key === nameKey(name));
    if (pathname === '/api/account/register') {
      if (name.length < 2 || name === 'Guest') return json(res, 400, { error: 'Имя — от 2 символов' });
      if (account) return json(res, 409, { error: 'Это имя уже занято' });
      if (loginLimited(req, 'register')) return json(res, 429, { error: 'Слишком много новых аккаунтов с этого адреса — подожди 10 минут' });
      if (list.length >= 5000) return json(res, 503, { error: 'На сервере слишком много аккаунтов' });
      const salt = crypto.randomBytes(16).toString('hex');
      account = { id: 'a-' + crypto.randomBytes(8).toString('hex'), name, key: nameKey(name), salt, hash: passwordHash(password, salt), createdAt: Date.now(), profile: cleanProfile(body.profile), friends: [], incoming: [], devices: [] };
      list.push(account);
    } else {
      const ok = account && crypto.timingSafeEqual(Buffer.from(passwordHash(password, account.salt)), Buffer.from(account.hash));
      if (!ok) return json(res, 403, { error: 'Неверное имя или пароль' });
    }
    account.devices = [...(account.devices || []).filter((d) => d !== member.id), member.id].slice(-10);
    saveAccounts(); return json(res, 200, accountView(account));
  }
  // A new device joins an account with a code shown on a device that is already signed in.
  if (pathname === '/api/account/link') {
    if (me) return json(res, 409, { error: 'На этом устройстве уже выполнен вход' });
    if (loginLimited(req, 'link-code')) return json(res, 429, { error: 'Слишком много попыток — подожди 10 минут' });
    const code = String(body.code || '').replace(/\D/g, ''), entry = linkCodes.get(code);
    if (!entry || Date.now() - entry.at > 300000) { linkCodes.delete(code); return json(res, 403, { error: 'Код не подошёл или устарел — получи новый на устройстве, где ты уже вошёл' }); }
    linkCodes.delete(code);
    const account = accountById(entry.accountId); if (!account) return json(res, 404, { error: 'Аккаунт не найден' });
    account.devices = [...(account.devices || []).filter((d) => d !== member.id), member.id].slice(-10);
    saveAccounts(); return json(res, 200, accountView(account));
  }
  if (!me) return json(res, 403, { error: 'Сначала войди в аккаунт' });
  if (pathname === '/api/account/link-code') {
    if (!allowMember(member, 'link-code', 6, 600000)) return json(res, 429, { error: 'Слишком много кодов — подожди немного' });
    for (const [code, entry] of linkCodes) if (entry.accountId === me.id || Date.now() - entry.at > 300000) linkCodes.delete(code);
    let code = ''; do { code = String(crypto.randomInt(0, 1000000)).padStart(6, '0'); } while (linkCodes.has(code));
    linkCodes.set(code, { accountId: me.id, at: Date.now() });
    return json(res, 200, { code, expiresAt: Date.now() + 300000 });
  }
  if (pathname === '/api/account/card') {
    if (req.method === 'GET') {   // somebody's card: by account id, or by the device (member) id seen in a room
      const id = String(url.searchParams.get('id') || ''), memberId = String(url.searchParams.get('member') || '');
      const target = id ? accountById(id) : accounts.byDevice.get(memberId) || null;
      if (!target) return json(res, 200, { account: null });
      return json(res, 200, { account: { id: target.id, name: target.name, card: publicCard(target), ...accountStatus(target), friend: (me.friends || []).includes(target.id), blocked: blocks(me, target), note: String(me.notes?.[target.id] || '') } });
    }
    const card = me.card && typeof me.card === 'object' ? { ...me.card } : {};
    if ('about' in body) card.about = cleanCardText(body.about, 300);
    if ('tz' in body) card.tz = cleanTimeZone(body.tz);
    if ('banner' in body) { const id = String(body.banner || ''); const file = /^[0-9a-f-]{36}$/.test(id) ? publicFile(id) : null; if (id && !(file && /^image\/(png|jpeg|webp|gif)$/.test(file.type))) return json(res, 400, { error: 'Шапка профиля — картинка PNG, JPG, WebP или GIF' }); card.banner = file ? id : ''; }
    if ('statusText' in body) { const text = cleanCardText(body.statusText, 60).replace(/\n/g, ' '), until = Math.max(0, Number(body.statusUntil) || 0); card.status = text ? { text, until: until > Date.now() && until < Date.now() + 366 * 86400000 ? until : 0 } : null; }
    me.card = card; saveAccounts(); notifyAccounts(me, ...(me.friends || []).map(accountById).filter(Boolean));
    return json(res, 200, accountView(me));
  }
  if (pathname === '/api/account/note') {
    const target = accountById(String(body.id || '')); if (!target) return json(res, 404, { error: 'Аккаунт не найден' });
    const text = cleanCardText(body.text, 500), notes = me.notes && typeof me.notes === 'object' ? { ...me.notes } : {};
    if (text) notes[target.id] = text; else delete notes[target.id];
    if (Object.keys(notes).length > 300) return json(res, 400, { error: 'Слишком много заметок — удали ненужные' });
    me.notes = notes; saveAccounts(); return json(res, 200, accountView(me));
  }
  if (pathname === '/api/account/block') {
    const target = body.id ? accountById(String(body.id)) : list.find((a) => a.key === nameKey(body.name)); if (!target) return json(res, 404, { error: 'Такого аккаунта на сервере нет' });
    if (target.id === me.id) return json(res, 400, { error: 'Это ты' });
    if (body.block === false) me.blocked = (me.blocked || []).filter((x) => x !== target.id);
    else {
      me.blocked = [...new Set([...(me.blocked || []), target.id])].slice(-200);
      // a blocked person is no longer a friend and has no pending request
      me.friends = (me.friends || []).filter((x) => x !== target.id); target.friends = (target.friends || []).filter((x) => x !== me.id);
      me.incoming = (me.incoming || []).filter((x) => x !== target.id); target.incoming = (target.incoming || []).filter((x) => x !== me.id);
    }
    saveAccounts(); notifyAccounts(me, target); return json(res, 200, accountView(me));
  }
  if (pathname === '/api/group/create') {
    if (!allowMember(member, 'group-create', 6, 600000)) return json(res, 429, { error: 'Слишком много новых бесед — подожди немного' });
    if (groupsOf(me).length >= GROUPS_PER_ACCOUNT) return json(res, 400, { error: 'Слишком много бесед — выйди из ненужных' });
    const ids = [...new Set((Array.isArray(body.members) ? body.members : []).map(String))].filter((id) => (me.friends || []).includes(id) && accountById(id) && !blocks(accountById(id), me));
    if (ids.length < 2) return json(res, 400, { error: 'В беседе — минимум двое друзей кроме тебя (на двоих есть личные сообщения)' });
    if (ids.length + 1 > GROUP_MAX) return json(res, 400, { error: 'В беседе не больше 10 человек' });
    const group = { id: 'g-' + crypto.randomBytes(8).toString('hex'), name: cleanRoomTitle(body.name, 'Беседа'), members: [me.id, ...ids], createdBy: me.id, createdAt: Date.now() };
    accounts.groups.push(group); saveAccounts(); channelBroadcast('friends-changed', {}, groupDevices(group));
    return json(res, 200, { ok: true, group: groupView(group), ...accountView(me) });
  }
  if (grp) {
    const group = groupById(grp[1]); if (!group || !(group.members || []).includes(me.id)) return json(res, 404, { error: 'Беседа не найдена' });
    const audience = groupDevices(group), convId = 'grp-' + group.id;
    if (grp[2] === 'rename') { group.name = cleanRoomTitle(body.name, group.name); saveAccounts(); channelBroadcast('friends-changed', {}, audience); return json(res, 200, accountView(me)); }
    if (grp[2] === 'leave') {
      group.members = group.members.filter((x) => x !== me.id);
      if (group.members.length < 2) { accounts.groups = accounts.groups.filter((g) => g !== group); channels.messages.delete(convId); fs.rm(path.join(CHANNELS_DIR, convId + '.json'), { force: true }, () => {}); }
      saveAccounts(); channelBroadcast('friends-changed', {}, audience); return json(res, 200, accountView(me));
    }
    if (grp[2] === 'add') {
      const target = accountById(String(body.id || ''));
      if (!target || !(me.friends || []).includes(target.id) || blocks(target, me)) return json(res, 403, { error: 'Добавить в беседу можно только своего друга' });
      if (group.members.includes(target.id)) return json(res, 200, accountView(me));
      if (group.members.length >= GROUP_MAX) return json(res, 400, { error: 'В беседе не больше 10 человек' });
      group.members.push(target.id); saveAccounts(); channelBroadcast('friends-changed', {}, groupDevices(group)); return json(res, 200, accountView(me));
    }
    return conversationAction({ req, res, url, action: grp[2], convId, member: { ...member, name: me.name }, body, extra: { group: group.id, from: me.id }, broadcast: (kind, data) => { channelBroadcast(`group-${kind}`, data, audience); if (kind === 'message') pushTo(devicesOf(...(group.members || []).filter((id) => id !== me.id).map(accountById).filter(Boolean)), pushNote(data.message, `${me.name} (${group.name})`, { title: `${me.name} · ${group.name}`, body: pushText(data.message), tag: 'grp-' + group.id })); } });
  }
  if (pathname === '/api/account/logout') { me.devices = (me.devices || []).filter((d) => d !== member.id); saveAccounts(); return json(res, 200, { ok: true }); }
  // 14.0: sign out everywhere else — a lost phone or a friend's computer; this device stays signed in
  if (pathname === '/api/account/logout-others') { const others = (me.devices || []).filter((d) => d !== member.id); me.devices = (me.devices || []).filter((d) => d === member.id); saveAccounts(); channelBroadcast('friends-changed', {}, new Set(others)); return json(res, 200, { ok: true, signedOut: others.length }); }
  if (pathname === '/api/account/profile') { me.profile = cleanProfile(body.profile); saveAccounts(); return json(res, 200, accountView(me)); }
  if (pathname === '/api/friends/request') {
    if (!allowMember(member, 'friend-request', 20, 600000)) return json(res, 429, { error: 'Слишком много заявок — подожди' });
    const target = list.find((a) => a.key === nameKey(body.name));
    if (!target) return json(res, 404, { error: 'Такого аккаунта на сервере нет' });
    if (target.id === me.id) return json(res, 400, { error: 'Это ты' });
    if (blocks(me, target)) return json(res, 400, { error: 'Этот человек у тебя в чёрном списке — сначала разблокируй' });
    if (blocks(target, me)) return json(res, 200, accountView(me));   // looks like a sent request; the other side never sees it
    if ((me.friends || []).includes(target.id)) return json(res, 200, accountView(me));
    if ((me.incoming || []).includes(target.id)) { me.incoming = me.incoming.filter((x) => x !== target.id); me.friends = [...new Set([...(me.friends || []), target.id])]; target.friends = [...new Set([...(target.friends || []), me.id])]; }
    else target.incoming = [...new Set([...(target.incoming || []), me.id])].slice(-100);
    saveAccounts(); notifyAccounts(me, target); return json(res, 200, accountView(me));
  }
  if (pathname === '/api/friends/respond' || pathname === '/api/friends/remove') {
    const other = accountById(String(body.id || '')); if (!other) return json(res, 404, { error: 'Аккаунт не найден' });
    me.incoming = (me.incoming || []).filter((x) => x !== other.id); other.incoming = (other.incoming || []).filter((x) => x !== me.id);
    if (pathname === '/api/friends/respond' && body.accept === true) { me.friends = [...new Set([...(me.friends || []), other.id])]; other.friends = [...new Set([...(other.friends || []), me.id])]; }
    if (pathname === '/api/friends/remove') { me.friends = (me.friends || []).filter((x) => x !== other.id); other.friends = (other.friends || []).filter((x) => x !== me.id); }
    saveAccounts(); notifyAccounts(me, other); return json(res, 200, accountView(me));
  }
  if (dm) {
    const other = accountById(dm[1]);
    if (!other || !(me.friends || []).includes(other.id) || blocks(me, other) || blocks(other, me)) return json(res, 403, { error: 'Личные сообщения — только между друзьями' });
    const convId = dmConvId(me.id, other.id), audience = devicesOf(me, other);
    if (dm[2] === 'read') {   // «прочитано»: how far I have read; the other side sees it
      const reads = dmReads(), at = Math.min(Date.now(), Math.max(0, Number(body.at) || 0)), mine = (reads[convId] ||= {});
      if (at > (mine[me.id] || 0)) { mine[me.id] = at; saveDmReads(); channelBroadcast('dm-read', { from: me.id, to: other.id, at }, audience); }
      return json(res, 200, { ok: true });
    }
    return conversationAction({ req, res, url, action: dm[2], convId, member: { ...member, name: me.name }, body, extra: { from: me.id, to: other.id }, meta: () => ({ readAt: Number(dmReads()[convId]?.[other.id]) || 0 }), broadcast: (kind, data) => { channelBroadcast(`dm-${kind}`, data, audience); if (kind === 'message') pushTo(devicesOf(other), pushNote(data.message, me.name, { title: me.name, body: pushText(data.message), tag: 'dm-' + me.id })); } });
  }
  return json(res, 404, { error: 'Not found' });
}

// ---------- Invite links with an expiry and a use limit (DATA_DIR/invites.json) ----------
const INVITES_FILE = path.join(DATA_DIR, 'invites.json');
let invites = null;
function inviteList() {
  if (invites) return invites;
  try { invites = JSON.parse(fs.readFileSync(INVITES_FILE, 'utf8')).invites || []; } catch { invites = []; }
  invites = invites.filter((i) => i.expiresAt > Date.now() && i.usesLeft !== 0); return invites;
}
function saveInvites() { writeJsonAtomic(INVITES_FILE, { invites: inviteList().filter((i) => i.expiresAt > Date.now() && i.usesLeft !== 0) }); invites = null; }
function validInvite(token, roomId) { const i = inviteList().find((x) => x.token === String(token || '')); return i && i.expiresAt > Date.now() && i.usesLeft !== 0 && (!roomId || i.roomId === roomId) ? i : null; }
function useInvite(invite) { if (invite.usesLeft > 0) invite.usesLeft -= 1; saveInvites(); }
// Desktop auto-update files published next to the server (see tools/stage-update.mjs): only the manifest and installers.
const UPDATES_DIR = process.env.VOXORA_UPDATES_DIR || path.join(__dirname, 'updates');
// 13.0: free room on the disk that holds the data (chat pictures, files, sounds) — for the owner's status page.
function diskSummary() { try { const st = fs.statfsSync(DATA_DIR); const mb = n => Math.round(Number(n) * Number(st.bsize) / 1048576); return { freeMb: mb(st.bavail), totalMb: mb(st.blocks) }; } catch { return null; } }
// 13.0: /status — one page for the owner of the server: is it up, how many people, room on the disk, what update is
// on offer. It only shows; nothing can be changed from it (it reads the same /api/health anyone can read).
const STATUS_PAGE = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>VEYNELO — состояние сервера</title>
<style>:root{color-scheme:dark}body{margin:0;background:#0f1115;color:#e8eaf0;font:15px/1.5 "Segoe UI",system-ui,sans-serif;padding:24px}main{max-width:640px;margin:0 auto}h1{font-size:22px;margin:0 0 4px}p.sub{margin:0 0 20px;color:#a9afbd}
dl{display:grid;grid-template-columns:minmax(150px,220px) 1fr;gap:1px;background:#2a2e38;border:1px solid #2a2e38;border-radius:12px;overflow:hidden;margin:0}dt,dd{margin:0;padding:11px 14px;background:#161a21}dt{color:#a9afbd}dd b{font-weight:600}
.ok{color:#7ddc9a}.bad{color:#ff9a8a}.warn{color:#f0c060}small{display:block;color:#7f8696;margin-top:16px}
#todo{margin:0 0 18px;padding:0;list-style:none;display:grid;gap:8px}#todo li{padding:12px 14px;border-radius:12px;background:#161a21;border:1px solid #2a2e38;border-left:4px solid #f0c060}#todo li.bad{border-left-color:#ff9a8a}#todo li.fine{border-left-color:#7ddc9a}#todo b{display:block}#todo span{color:#c3c8d4}#todo code{background:#0b0d11;padding:1px 6px;border-radius:5px;font-size:13px}</style></head><body><main>
<h1>VEYNELO — состояние сервера</h1><p class="sub" id="sub">Загружаю…</p><ul id="todo" aria-label="Что не так и что сделать"></ul><dl id="list"></dl><small>Страница только показывает. Обновляется сама раз в 15 секунд. Те же данные — в /api/health.</small></main>
<script>
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const span=s=>{s=Math.max(0,Number(s)||0);const d=Math.floor(s/86400),h=Math.floor(s%86400/3600),m=Math.floor(s%3600/60);return d?d+' д '+h+' ч':h?h+' ч '+m+' мин':m+' мин';};
const gb=mb=>mb>=1024?(mb/1024).toFixed(1).replace('.',',')+' ГБ':mb+' МБ';
async function load(){try{const h=await (await fetch('/api/health',{cache:'no-store'})).json();const rows=[];
 rows.push(['Сервер',h.ok?'<b class="ok">работает</b>':'<b class="bad">сообщает о проблеме</b>']);
 rows.push(['Версия',esc(h.version)]);rows.push(['Работает без перезапуска',span(h.uptimeSeconds)]);
 rows.push(['Сейчас в разговорах',esc(h.peers)+' чел. в '+esc(h.rooms)+' комн.']);rows.push(['Сохранённых комнат',esc(h.savedRooms)]);
 rows.push(['Память сервера',esc(h.memoryRssMb)+' МБ']);
 if(h.disk){const low=h.disk.freeMb<1024;rows.push(['Место на диске','<span class="'+(low?'warn':'')+'">свободно '+gb(h.disk.freeMb)+' из '+gb(h.disk.totalMb)+(low?' — мало':'')+'</span>']);}
 rows.push(['Прямая связь (STUN)',h.builtinStun?'<span class="ok">встроенный помощник включён</span>':esc(h.iceMode||'нет')]);
 rows.push(['Запасной путь (TURN)',h.turnConfigured?'<span class="ok">настроен</span>':'<span class="warn">не настроен — людям из «сложных» сетей может не хватить связи</span>']);
 rows.push(['Обновление приложения',h.updates?'выложена версия '+esc(h.updates.version)+', скачано '+esc(h.updates.downloads)+' раз с запуска сервера':'не выложено']);
 rows.push(['Адрес страницы',location.protocol==='https:'?'<span class="ok">HTTPS</span> — микрофон в браузере и на телефоне работает':'<span class="bad">HTTP</span> — в браузере микрофон работать не будет, нужен HTTPS']);
 if(h.backups)rows.push(['Резервные копии',h.backups.count?h.backups.count+' шт., последняя '+span(h.backups.ageSeconds)+' назад':'<span class="warn">в папке копий пусто</span>']);else rows.push(['Резервные копии','<span class="warn">расписание не настроено</span>']);
 if(h.certificate)rows.push(['Сертификат HTTPS','<span class="'+(h.certificate.soon?'warn':'ok')+'">действует ещё '+span(h.certificate.secondsLeft)+'</span> ('+esc(h.certificate.host)+')']);
 // 14.0: what is wrong and what to do, in plain words
 const todo=[];
 if(h.disk&&(h.disk.freeMb<1024||h.disk.freeMb<h.disk.totalMb*.1))todo.push(['bad','Мало места на диске','Свободно '+gb(h.disk.freeMb)+'. Когда место кончится, перестанут сохраняться сообщения и файлы. Удали лишнее или оставь меньше копий: <code>sudo bash linux/backup-schedule.sh 7</code>']);
 if(location.protocol!=='https:')todo.push(['bad','Страница открыта по HTTP','В браузере и на телефоне микрофон не заработает. Нужен HTTPS — раздел «HTTPS через Caddy» в INSTALL_LINUX_RU.md.']);
 if(h.certificate&&h.certificate.soon)todo.push(['bad','Сертификат HTTPS скоро истечёт','Осталось '+span(h.certificate.secondsLeft)+'. Обычно Caddy продлевает его сам. Проверь, что он работает: <code>sudo systemctl status caddy</code> и что порты 80 и 443 открыты.']);
 if(!h.backups)todo.push(['warn','Резервные копии не настроены','Если диск сломается, переписка и учётные записи пропадут. Одна команда: <code>sudo bash linux/backup-schedule.sh</code>']);
 else if(!h.backups.count||h.backups.ageSeconds>3*86400)todo.push(['warn','Давно не было резервной копии',(h.backups.count?'Последняя — '+span(h.backups.ageSeconds)+' назад. ':'В папке копий пусто. ')+'Посмотри: <code>sudo bash linux/backup-schedule.sh status</code>']);
 if(!h.turnConfigured)todo.push(['warn','Не настроен запасной путь связи','Людям из «сложных» сетей (мобильный интернет, рабочие сети) может не хватить связи. Раздел «TURN для сложных сетей» в INSTALL_LINUX_RU.md.']);
 if(h.memoryRssMb>900)todo.push(['warn','Сервер занимает много памяти',esc(h.memoryRssMb)+' МБ. Если растёт день ото дня — перезапусти: <code>sudo systemctl restart voxora</code> (разговоры прервутся на несколько секунд).']);
 document.getElementById('todo').innerHTML=todo.length?todo.map(t=>'<li class="'+t[0]+'"><b>'+t[1]+'</b><span>'+t[2]+'</span></li>').join(''):'<li class="fine"><b>Всё в порядке</b><span>Делать ничего не нужно.</span></li>';
 document.getElementById('list').innerHTML=rows.map(r=>'<dt>'+r[0]+'</dt><dd>'+r[1]+'</dd>').join('');document.getElementById('sub').textContent='Проверено в '+new Date().toLocaleTimeString('ru');
}catch(e){document.getElementById('sub').innerHTML='<span class="bad">Сервер не отвечает на запрос состояния.</span>';}}
load();setInterval(load,15000);
</script></body></html>`;
// 14.0: one line from the owner, shown in everybody's lobby. Plain text, 160 characters at most; empty = nothing is shown.
const SERVER_NOTICE = String(process.env.SERVER_NOTICE || '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 160);
// ---------- 15.0: notifications to a phone or a closed browser (Web Push: RFC 8291 encryption + RFC 8292 VAPID) ----------
// The server keeps its own key pair and the subscriptions of devices in DATA_DIR/push.json. A message is encrypted for one
// device and handed to that browser's push service (Google, Mozilla, Apple, Microsoft); nobody on the way can read it.
const PUSH_FILE = path.join(DATA_DIR, 'push.json');
let pushData = null;
const b64u = (buf) => Buffer.from(buf).toString('base64url'), unb64u = (s) => Buffer.from(String(s || ''), 'base64url');
function pushState() {
  if (pushData) return pushData;
  try { pushData = JSON.parse(fs.readFileSync(PUSH_FILE, 'utf8')); } catch { pushData = {}; }
  if (!pushData || typeof pushData !== 'object') pushData = {};
  if (!pushData.privateKey || !pushData.publicKey) { const pair = crypto.createECDH('prime256v1'); pair.generateKeys(); pushData.privateKey = b64u(pair.getPrivateKey()); pushData.publicKey = b64u(pair.getPublicKey()); pushData.subs = []; writeJsonAtomic(PUSH_FILE, pushData); }
  pushData.subs = Array.isArray(pushData.subs) ? pushData.subs : [];
  return pushData;
}
// Only the push services of real browsers are called (and hosts the owner adds in PUSH_EXTRA_HOSTS, e.g. a self-hosted one).
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.push\.apple\.com$/, /\.notify\.windows\.com$/];
const PUSH_EXTRA = String(process.env.PUSH_EXTRA_HOSTS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
function pushEndpointOk(endpoint) { try { const u = new URL(endpoint); if (PUSH_EXTRA.includes(u.host.toLowerCase())) return true; return u.protocol === 'https:' && PUSH_HOSTS.some((re) => re.test(u.hostname)); } catch { return false; } }
function pushEncrypt(sub, plain) {
  const ua = unb64u(sub.keys.p256dh), auth = unb64u(sub.keys.auth), pair = crypto.createECDH('prime256v1'); pair.generateKeys();
  const as = pair.getPublicKey(), shared = pair.computeSecret(ua), salt = crypto.randomBytes(16);
  const hk = (saltOf, ikm, info, len) => Buffer.from(crypto.hkdfSync('sha256', ikm, saltOf, info, len));
  const ikm = hk(auth, shared, Buffer.concat([Buffer.from('WebPush: info\0'), ua, as]), 32);
  const cek = hk(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16), nonce = hk(salt, ikm, Buffer.from('Content-Encoding: nonce\0'), 12);
  const cipher = crypto.createCipheriv('aes-128-gcm', cek, nonce), body = Buffer.concat([cipher.update(Buffer.concat([plain, Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const head = Buffer.alloc(21); salt.copy(head, 0); head.writeUInt32BE(4096, 16); head[20] = as.length;
  return Buffer.concat([head, as, body]);
}
function vapidHeader(endpoint) {
  const s = pushState(), pub = unb64u(s.publicKey), now = Math.floor(Date.now() / 1000);
  const head = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' })), claims = b64u(JSON.stringify({ aud: new URL(endpoint).origin, exp: now + 12 * 3600, sub: process.env.PUSH_CONTACT || process.env.PREFERRED_ORIGIN || 'mailto:admin@example.com' }));
  const key = crypto.createPrivateKey({ key: { kty: 'EC', crv: 'P-256', d: s.privateKey, x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)) }, format: 'jwk' });
  return `vapid t=${head}.${claims}.${b64u(crypto.sign('sha256', Buffer.from(head + '.' + claims), { key, dsaEncoding: 'ieee-p1363' }))}, k=${s.publicKey}`;
}
async function pushSend(sub, note) {
  try {
    const r = await fetch(sub.endpoint, { method: 'POST', headers: { 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '3600', Urgency: 'high', Authorization: vapidHeader(sub.endpoint) }, body: pushEncrypt(sub, Buffer.from(JSON.stringify(note))), signal: AbortSignal.timeout(8000) });
    if (r.status === 404 || r.status === 410) { const s = pushState(); s.subs = s.subs.filter((x) => x.endpoint !== sub.endpoint); writeJsonAtomic(PUSH_FILE, s); }   // the device has unsubscribed
    return r.status;
  } catch { return 0; }
}
const pushRecent = new Map();
// devices: a Set of device ids. A device whose page is open right now is skipped — the page tells the person itself.
function pushTo(devices, note, { skipOnline = true } = {}) {
  const s = pushState(); if (!s.subs.length || !devices?.size) return 0;
  const online = new Set(channels.streams.values()), now = Date.now(); let n = 0;
  const clean = { title: String(note.title || 'VEYNELO').slice(0, 80), body: String(note.body || '').slice(0, 180), tag: String(note.tag || 'veynelo').slice(0, 60), url: /^\/room\/[a-z0-9-]{3,48}$/i.test(String(note.url || '')) ? note.url : '/' };
  for (const sub of s.subs) {
    if (!devices.has(sub.memberId) || (skipOnline && online.has(sub.memberId))) continue;
    const k = sub.endpoint + '|' + clean.tag; if (now - (pushRecent.get(k) || 0) < 3000) continue;
    pushRecent.set(k, now); n++; void pushSend(sub, clean);
  }
  if (pushRecent.size > 4000) pushRecent.clear();
  return n;
}
const pushText = (m) => String(m?.text || '').trim() || (m?.image ? 'Картинка' : (m?.files || []).length ? 'Файл' : 'Сообщение');
// a message that is a call («📞 Звонок: /room/<id>») becomes its own kind of push: who calls, and the room to open on a press
const pushCallRoom = (m) => (/^📞 Звонок: \/room\/([a-z0-9-]{3,48})$/i.exec(String(m?.text || '').trim()) || [])[1] || '';
const pushNote = (m, who, plain) => { const room = pushCallRoom(m); return room ? { title: `${who} зовёт тебя в звонок`, body: 'Нажми, чтобы войти в разговор', tag: 'call-' + room, url: '/room/' + room } : plain; };
function pushMentions(message, channel, senderId) {
  const text = String(message?.text || ''); if (!text.includes('@')) return; const low = text.toLocaleLowerCase('ru');
  for (const a of accountList()) if (!(a.devices || []).includes(senderId) && low.includes('@' + a.key)) pushTo(devicesOf(a), { title: `${message.name} упомянул тебя в #${channel.name}`, body: text, tag: 'mention-' + channel.id });
}
const pushJoinSeen = new Map();
function pushFriendJoined(account, roomTitle) {
  const now = Date.now(); if (now - (pushJoinSeen.get(account.id) || 0) < 600000) return; pushJoinSeen.set(account.id, now);
  const friends = (account.friends || []).map(accountById).filter(Boolean); if (friends.length) pushTo(devicesOf(...friends), { title: `${account.name} в комнате`, body: `Зашёл в «${roomTitle}» — можно присоединиться`, tag: 'friend-' + account.id });
}
// ---------- 15.0: the owner of the server, helpers and what they may do (DATA_DIR/server-admin.json) ----------
// Roles: owner (one account, takes the role with the code from DATA_DIR/owner-claim.txt), helper (named by the owner),
// member (anyone with an account), guest (no account). Nothing here is needed to simply talk.
const ADMIN_FILE = path.join(DATA_DIR, 'server-admin.json'), OWNER_CLAIM_FILE = path.join(DATA_DIR, 'owner-claim.txt');
let adminData = null;
function adminState() {
  if (adminData) return adminData;
  try { adminData = JSON.parse(fs.readFileSync(ADMIN_FILE, 'utf8')); } catch { adminData = {}; }
  if (!adminData || typeof adminData !== 'object') adminData = {};
  adminData.notice = typeof adminData.notice === 'string' ? adminData.notice : null;
  adminData.createRooms = ['all', 'members', 'helpers'].includes(adminData.createRooms) ? adminData.createRooms : 'all';
  adminData.audit = Array.isArray(adminData.audit) ? adminData.audit : [];
  return adminData;
}
function saveAdmin() { writeJsonAtomic(ADMIN_FILE, adminState()); }
const roleOf = (a) => (!a ? 'guest' : a.role === 'owner' ? 'owner' : a.role === 'helper' ? 'helper' : 'member');
const isStaff = (a) => ['owner', 'helper'].includes(roleOf(a));
const hasOwner = () => accountList().some((a) => a.role === 'owner');
function ownerClaimCode() {
  if (hasOwner()) return '';
  try { const c = fs.readFileSync(OWNER_CLAIM_FILE, 'utf8').trim(); if (/^\d{8}$/.test(c)) return c; } catch {}
  const c = String(crypto.randomInt(10000000, 100000000));
  try { fs.writeFileSync(OWNER_CLAIM_FILE, c + '\n', { mode: 0o600 }); } catch {}
  return c;
}
function audit(account, action, detail = '') {
  const s = adminState(); s.audit.push({ at: Date.now(), by: account?.name || '—', role: roleOf(account), action: String(action).slice(0, 40), detail: String(detail).replace(/[\u0000-\u001f\u007f<>]/g, ' ').slice(0, 160) });
  if (s.audit.length > 500) s.audit.splice(0, s.audit.length - 500);
  saveAdmin();
}
const cleanNotice = (v) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);
// the notice set in the app wins over the SERVER_NOTICE of the settings file ('' set in the app means "no notice")
const serverNotice = () => { const n = adminState().notice; return n === null ? SERVER_NOTICE : n; };
// 14.0: when the last backup was made (the schedule keeps archives in VOXORA_BACKUP_DIR, /var/backups/voxora by default). null = no such directory.
function backupSummary() {
  try { const dir = process.env.VOXORA_BACKUP_DIR || '/var/backups/voxora'; const files = fs.readdirSync(dir).filter(n => /^voxora-backup-.*\.tar\.gz$/.test(n));
    let newest = 0; for (const n of files) { try { newest = Math.max(newest, fs.statSync(path.join(dir, n)).mtimeMs); } catch {} }
    return { count: files.length, ageSeconds: newest ? Math.max(0, Math.round((Date.now() - newest) / 1000)) : null };
  } catch { return null; }
}
// 14.0: how long the HTTPS certificate in front of this server still lives. The host is PREFERRED_ORIGIN or the one people
// come by; looked up at most once in six hours, never blocks an answer. "soon" = under two days, or under 14 days for a long-lived one.
const certState = { host: '', at: 0, info: null, busy: false };
function certificateSummary(req) {
  const preferred = /^https:\/\/([^\s/:]+)(?::(\d+))?$/.exec(process.env.PREFERRED_ORIGIN || '');
  const forwarded = String(req?.headers?.['x-forwarded-proto'] || '').split(',')[0].trim() === 'https' ? String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim() : '';
  const fm = /^([^\s/:]+)(?::(\d+))?$/.exec(forwarded);
  const host = preferred ? preferred[1] : fm ? fm[1] : '', port = Number(preferred ? preferred[2] : fm ? fm[2] : 0) || 443;
  if (!host) return null;
  if (!certState.busy && (certState.host !== host || Date.now() - certState.at > 6 * 3600 * 1000)) {
    certState.busy = true; certState.host = host; certState.at = Date.now();
    const done = () => { certState.busy = false; };
    try {
      const socket = tls.connect({ host, port, servername: net.isIP(host) ? undefined : host, rejectUnauthorized: false, timeout: 5000 }, () => {
        try { const cert = socket.getPeerCertificate(); const to = Date.parse(cert?.valid_to || ''), from = Date.parse(cert?.valid_from || ''); certState.info = Number.isFinite(to) ? { to, from: Number.isFinite(from) ? from : 0 } : null; } catch { certState.info = null; }
        socket.end(); done();
      });
      socket.on('error', () => { certState.info = null; done(); }); socket.on('timeout', () => { socket.destroy(); done(); });
    } catch { done(); }
  }
  if (!certState.info || certState.host !== host) return null;
  const secondsLeft = Math.max(0, Math.round((certState.info.to - Date.now()) / 1000)), life = certState.info.from ? (certState.info.to - certState.info.from) / 86400000 : 0;
  return { host, secondsLeft, soon: secondsLeft < 2 * 86400 || (life > 30 && secondsLeft < 14 * 86400) };
}
// 13.0: how the published update spreads — shown in /api/health (version on offer, downloads since this server started).
let updateDownloads = 0;
function updateSummary() { try { const m = JSON.parse(fs.readFileSync(path.join(UPDATES_DIR, 'latest.json'), 'utf8')); return /^\d+\.\d+\.\d+$/.test(String(m.version || '')) ? { version: String(m.version), downloads: updateDownloads } : null; } catch { return null; } }
function serveUpdate(req, res, name) {
  if (!/^(latest\.json|Voxora-Setup-\d+\.\d+\.\d+-x64\.exe)$/.test(name)) return json(res, 404, { error: 'Not found' });
  const file = path.join(UPDATES_DIR, name);
  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) return json(res, 404, { error: 'Not found' });
    res.writeHead(200, { 'Content-Type': name.endsWith('.json') ? 'application/json; charset=utf-8' : 'application/octet-stream', 'Content-Length': stat.size, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    if (req.method === 'HEAD') return res.end();
    if (name.endsWith('.exe')) updateDownloads += 1;
    const stream = fs.createReadStream(file); stream.on('error', () => res.destroy()); res.on('close', () => stream.destroy()); stream.pipe(res);
  });
}
function serveStatic(req, res, pathname) {
  let requested = pathname === '/' ? '/index.html' : pathname;
  if (requested.startsWith('/room/')) requested = '/index.html';
  const decoded = decodeURIComponent(requested);
  const safePath = path.normalize(decoded).replace(/^(\.\.(\/|\\|$))+/, '');
  const filePath = path.join(PUBLIC_DIR, safePath);
  if (!filePath.startsWith(PUBLIC_DIR)) return json(res, 403, { error: 'Forbidden' });
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) return json(res, 404, { error: 'Not found' });
    const ext = path.extname(filePath).toLowerCase();
    const types = {
      '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
      '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json; charset=utf-8',
      '.wasm':'application/wasm', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.ogg': 'audio/ogg', '.oga': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav'
    };
    const etag = `W/"${stat.size.toString(16)}-${Math.trunc(stat.mtimeMs).toString(16)}"`;
    const revalidateStatic = ['.js','.css','.webmanifest'].includes(ext) || path.basename(filePath) === 'sw.js';
    const cacheControl = ext === '.html' ? 'no-store' : revalidateStatic ? 'no-cache' : 'public, max-age=86400';
    if (req.headers['if-none-match'] === etag && ext !== '.html') {
      res.writeHead(304, { 'ETag': etag, 'Cache-Control': cacheControl, 'Vary': 'Accept-Encoding' });
      return res.end();
    }
    staticPayload(filePath, stat, ext, (readError, item) => {
      if (readError || !item) return json(res, 500, { error: 'Read error' });
      const encoding = chooseStaticEncoding(req, ext);
      const body = encoding === 'br' && item.br ? item.br : encoding === 'gzip' && item.gzip ? item.gzip : item.raw;
      const effectiveEncoding = body === item.br ? 'br' : body === item.gzip ? 'gzip' : '';
      const headers = {
        'Content-Type': types[ext] || 'application/octet-stream',
        'Content-Length': body.length,
        'Cache-Control': cacheControl,
        'ETag': etag,
        'Vary': 'Accept-Encoding',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
        'Permissions-Policy': 'camera=(), microphone=(self), geolocation=(), payment=(), usb=(), serial=(), bluetooth=()',
        'X-Frame-Options': 'DENY',
        'Cross-Origin-Opener-Policy': 'same-origin',
        'Cross-Origin-Resource-Policy': 'same-origin',
        'Content-Security-Policy': "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://i.ytimg.com; media-src 'self' blob: https:; frame-src https://www.youtube-nocookie.com https://www.youtube.com; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
      };
      if (effectiveEncoding) headers['Content-Encoding'] = effectiveEncoding;
      res.writeHead(200, headers);
      if (req.method === 'HEAD') return res.end();
      res.end(body);
    });
  });
}


function cleanSoundName(value) {
  return String(value || '').normalize('NFKC').replace(/[<>\u0000-\u001F]/g, '').replace(/\s+/g, ' ').trim().slice(0, 28) || 'Свой звук';
}
function customSoundPublic(item) {
  return { id:item.id, name:item.name, emoji:item.emoji || '🎵', mime:item.mime, bytes:item.bytes, createdAt:item.createdAt };
}
function customSoundList(roomId='') {
  return [...customSounds.values()].filter(item=>!archivedSoundIds.has(item.id) && (!roomId || item.roomId===roomId)).sort((a,b)=>a.createdAt-b.createdAt).map(customSoundPublic);
}
function safeSoundFilePath(item) {
  const base = path.resolve(CUSTOM_SOUNDS_DIR) + path.sep;
  const target = path.resolve(CUSTOM_SOUNDS_DIR, item.fileName || '');
  return target.startsWith(base) ? target : '';
}
function loadCustomSounds() {
  try {
    fs.mkdirSync(CUSTOM_SOUNDS_DIR, { recursive:true });
    if (!fs.existsSync(CUSTOM_SOUNDS_INDEX)) return;
    const parsed = JSON.parse(fs.readFileSync(CUSTOM_SOUNDS_INDEX, 'utf8'));
    for (const raw of Array.isArray(parsed) ? parsed : []) {
      const id = String(raw.id || '');
      const mime = String(raw.mime || '');
      const fileName = String(raw.fileName || '');
      const item = { id, name:cleanSoundName(raw.name), emoji:'🎵', mime, bytes:Number(raw.bytes||0), createdAt:Number(raw.createdAt||Date.now()), fileName, roomId:String(raw.roomId||'').slice(0,48) };
      const filePath = safeSoundFilePath(item);
      if (/^[a-f0-9]{16}$/.test(id) && CUSTOM_SOUND_MIMES.has(mime) && filePath && fs.existsSync(filePath)) customSounds.set(id,item);
    }
  } catch (error) { console.error(`Custom sounds index: ${error.message}`); }
}
function saveCustomSoundsIndex() {
  try {
    fs.mkdirSync(CUSTOM_SOUNDS_DIR, { recursive:true });
    fs.writeFileSync(CUSTOM_SOUNDS_INDEX, JSON.stringify([...customSounds.values()], null, 2));
  } catch (error) { console.error(`Custom sounds index save: ${error.message}`); }
}
function parseAudioDataUrl(value) {
  const match = /^data:(audio\/(?:mpeg|ogg|wav|x-wav|webm));base64,([A-Za-z0-9+/=]+)$/i.exec(String(value || ''));
  if (!match) return null;
  const mime = match[1].toLowerCase();
  if (!CUSTOM_SOUND_MIMES.has(mime)) return null;
  const buffer = Buffer.from(match[2], 'base64');
  if (!buffer.length || buffer.length > MAX_CUSTOM_SOUND_BYTES) return null;
  return { mime, buffer };
}
function serveCustomSound(req, res, id) {
  const item = customSounds.get(String(id || ''));
  if (!item || archivedSoundIds.has(item.id)) return json(res,404,{error:'Звук не найден'});
  const filePath = safeSoundFilePath(item);
  if (!filePath || !fs.existsSync(filePath)) return json(res,404,{error:'Файл звука не найден'});
  const stat = fs.statSync(filePath);
  res.writeHead(200, {
    'Content-Type':item.mime,
    'Content-Length':stat.size,
    'Cache-Control':'no-store',
    'X-Content-Type-Options':'nosniff',
    'Cross-Origin-Resource-Policy':'same-origin'
  });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(filePath).pipe(res);
}
loadCustomSounds();

async function handler(req, res) {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;

  try {
    if ((req.method === 'GET' || req.method === 'HEAD') && pathname === '/status') {
      res.writeHead(200, { 'Content-Type':'text/html; charset=utf-8', 'Content-Length':Buffer.byteLength(STATUS_PAGE), 'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff', 'X-Frame-Options':'DENY', 'Referrer-Policy':'no-referrer', 'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'" });
      return res.end(req.method === 'HEAD' ? undefined : STATUS_PAGE);
    }
    if ((req.method === 'GET' || req.method === 'HEAD') && pathname === '/api/ready') {
      // PREFERRED_ORIGIN (optional): the address apps should use from now on — set it when the server gets a name or moves.
      const body = JSON.stringify({ ready:true, version:VERSION, uptimeSeconds:Math.max(0, Math.floor((Date.now() - STARTED_AT) / 1000)), ...(/^https:\/\/[^\s/]+$/.test(process.env.PREFERRED_ORIGIN || '') ? { preferredOrigin:process.env.PREFERRED_ORIGIN } : {}) });
      res.writeHead(200, {
        'Content-Type':'application/json; charset=utf-8',
        'Content-Length':Buffer.byteLength(body),
        'Cache-Control':'no-store',
        'X-Content-Type-Options':'nosniff'
      });
      return req.method === 'HEAD' ? res.end() : res.end(body);
    }
    if (req.method === 'GET' && pathname === '/api/health') {
      const preview = makeIceServers('health-check', req);
      return json(res, 200, {
        ok: true,
        updates: updateSummary(),
        disk: diskSummary(),
        backups: backupSummary(),
        notice: serverNotice() || null,
        certificate: certificateSummary(req),
        version: VERSION,
        clientProtocol: 2,
        uptimeSeconds: Math.max(0, Math.floor((Date.now() - STARTED_AT) / 1000)),
        startedAt: new Date(STARTED_AT).toISOString(),
        runtime: `node-${process.versions.node}`,
        deployment: DEPLOYMENT_TARGET,
        memoryRssMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
        mode: 'p2p-mesh',
        rooms: activeRoomCount(),
        savedRooms: rooms.size,
        peers: peers.size,
        iceMode: iceMode(preview),
        turnConfigured: hasTurn(preview),
        builtinStun: BUILTIN_STUN,
        stunPort: BUILTIN_STUN ? STUN_PORT : null, builtinTurn: BUILTIN_TURN, turnAllocations: turn.allocations.size,
        sseHeartbeatMs: SSE_HEARTBEAT_MS,
        maxRoomSize: MAX_ROOM_SIZE,
        maxTotalPeers: MAX_TOTAL_PEERS,
        maxRooms: MAX_ROOMS,
        customSoundCount: customSounds.size,
        maxCustomSounds: MAX_CUSTOM_SOUNDS
      });
    }

    if (req.method === 'GET' && pathname.startsWith('/api/room-cover/')) {
      let id = ''; try { id = decodeURIComponent(pathname.slice('/api/room-cover/'.length)); } catch {}
      const room = rooms.get(id), m = room && !room.password && room.listed !== false ? /^data:(image\/(?:jpeg|webp|png));base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(room.design?.banner || '')) : null;
      if (!m) { res.writeHead(404, { 'Cache-Control': 'no-store' }); return res.end(); }
      const bytes = Buffer.from(m[2], 'base64');
      res.writeHead(200, { 'Content-Type': m[1], 'Content-Length': bytes.length, 'Cache-Control': 'private, max-age=600', 'X-Content-Type-Options': 'nosniff' }); return res.end(bytes);
    }
    if (req.method === 'GET' && pathname.startsWith('/api/peer-avatar/')) {
      const pid = pathname.slice('/api/peer-avatar/'.length), gone = goneAvatars.get(pid), peer = peers.get(pid) || (gone && gone.until > Date.now() ? {roomId: gone.roomId, profile: {avatarData: gone.data}} : null), room = peer && rooms.get(peer.roomId);
      const m = peer && room && !room.password ? /^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(String(peer.profile?.avatarData || '')) : null;
      if (!m) { res.writeHead(404, { 'Cache-Control': 'no-store' }); return res.end(); }
      const bytes = Buffer.from(m[2], 'base64');
      res.writeHead(200, { 'Content-Type': m[1], 'Content-Length': bytes.length, 'Cache-Control': 'private, max-age=600', 'X-Content-Type-Options': 'nosniff' }); return res.end(bytes);
    }
    if (req.method === 'GET' && pathname === '/api/rooms') {
      return json(res, 200, {rooms:roomDirectory(), maxRoomSize:MAX_ROOM_SIZE, afk:afkRule()});
    }
    if(req.method==='GET'&&pathname==='/api/presence')return json(res,200,{people:presenceDirectory(),ttlSeconds:75});
    if(req.method==='POST'&&pathname==='/api/presence'){
      const body=await readBody(req,8192);
      if(body.action==='create'){
        if(!rateLimitJoin(req))return json(res,429,{error:'Слишком много подключений. Подожди минуту.'});
        if(!String(body.name||'').trim())return json(res,400,{error:'Сначала укажи имя в профиле.'});
        const session=presence.create(cleanName(body.name));return session?json(res,200,session):json(res,503,{error:'Список присутствия заполнен. Повтори позже.'});
      }
      if(body.action==='hide')return json(res,presence.remove(body)?200:401,{ok:true});
      const peer=body.voice?.peerId?authenticate(body.voice):null;
      const updated=presence.update(body,{name:cleanName(body.name),away:body.away,peerId:peer?.id||''});
      return json(res,updated?200:401,{ok:updated});
    }
    if (req.method === 'POST' && pathname === '/api/sounds/list') {
      const body=await readBody(req); const peer=authenticate(body); if(!peer) return json(res,401,{error:'Unauthorized'});
      return json(res, 200, { sounds: customSoundList(peer.roomId), maxSounds: MAX_CUSTOM_SOUNDS, maxBytes: MAX_CUSTOM_SOUND_BYTES });
    }
    if ((req.method === 'GET' || req.method === 'HEAD') && pathname.startsWith('/api/sounds/file/')) {
      return serveCustomSound(req, res, pathname.slice('/api/sounds/file/'.length));
    }

    if (req.method === 'POST' && pathname === '/api/join') {
      if (!rateLimitJoin(req)) return json(res, 429, { error: 'Слишком много попыток входа. Попробуй через минуту.' });
      const body = await readBody(req, PROFILE_BODY_LIMIT);
      const roomId = cleanRoom(body.roomId);
      const name = cleanName(body.name);
      const password = String(body.password || '').slice(0, 128);
      const profile = cleanProfile(body.profile);
      const requestedTitle = cleanRoomTitle(body.roomTitle || body.roomId || roomId, roomId);
      let room = rooms.get(roomId);
      if (body.recover === true && (!room || Number(body.expectedCreatedAt) !== room.createdAt)) return json(res, 410, {error:'Комната удалена или создана заново. Автоматический вход остановлен.'});

      if (peers.size >= MAX_TOTAL_PEERS) return json(res, 503, { error: 'Сервер временно заполнен' });
      if ((!room || !room.peerIds.size) && activeRoomCount() >= MAX_ROOMS) return json(res, 503, { error: 'Слишком много активных комнат' });
      if (!room && rooms.size >= MAX_SAVED_ROOMS) return json(res, 503, { error: 'Каталог комнат заполнен. Обратись к администратору сервера.' });

      if (!room) {
        // 15.0: the owner may limit who opens new rooms
        const policy = adminState().createRooms;
        if (policy !== 'all') {
          const creator = accountOf(channelMember({ memberKey: body.memberKey, name }));
          if (policy === 'members' && !creator) return json(res, 403, { error: 'Новые комнаты на этом сервере создают участники с аккаунтом. Войди в аккаунт или зайди в готовую комнату.' });
          if (policy === 'helpers' && !isStaff(creator)) return json(res, 403, { error: 'Новые комнаты на этом сервере создают хозяин и помощники. Зайди в готовую комнату.' });
        }
        room = {
          peerIds: new Set(),
          password: passwordRecord(password),
          createdAt: Date.now(),
          ownerPeerId: '',
          closed: false,
          title: requestedTitle,
          mood: cleanRoomMood(body.roomMood),
          emblem: cleanRoomEmblem(body.roomEmblem),
          soundboardPolicy: 'everyone',
          listed: body.listed !== false,
          messages: []
        };
        rooms.set(roomId, room);
        try { saveRoomsIndex(); } catch (error) { rooms.delete(roomId); throw error; }
      } else if (!passwordMatches(room.password, password) && !validInvite(body.invite, roomId)) {
        return json(res, 403, { error: body.invite ? 'Приглашение истекло — попроси новую ссылку' : 'Неверный пароль комнаты' });
      }

      if (room.closed) return json(res, 423, { error: 'Хозяин комнаты временно закрыл вход' });
      if (room.peerIds.size >= roomLimit(room)) return json(res, 409, { error: 'Комната заполнена' });
      if (roomPeers(roomId).some((peer) => peer.name.toLocaleLowerCase('ru-RU') === name.toLocaleLowerCase('ru-RU'))) {
        return json(res, 409, { error: 'Такое имя уже занято в этой комнате' });
      }

      const existing = [...room.peerIds].map((id) => peers.get(id)).filter(Boolean).map(publicPeer);
      const peer = {
        id: crypto.randomUUID(),
        token: crypto.randomBytes(32).toString('hex'),
        eventToken: crypto.randomBytes(24).toString('hex'),
        name, roomId, muted: false, speaking: false, voiceLevel: 0, profile, activity:null, screenSharing:false,
        memberId: channelMember({ memberKey: body.memberKey, name })?.id || '',
        joinedAt: Date.now(), canSpeak: !(room.listenOnly && room.ownerPeerId),
        sse: null, queue: [], lastSeen: Date.now(), disconnectTimer: null, actionWindows: new Map()
      };
      peers.set(peer.id, peer);
      room.peerIds.add(peer.id);
      { const invite = !passwordMatches(room.password, password) && validInvite(body.invite, roomId); if (invite) useInvite(invite); }
      if (!room.ownerPeerId) room.ownerPeerId = peer.id;
      broadcast(roomId, 'peer-joined', { peer: publicPeer(peer) }, peer.id);
      presenceChanged(peer.memberId);
      placeVisit(room, peer.name, peer);
      { const joined = peer.memberId ? accounts.byDevice.get(peer.memberId) : null; if (joined) pushFriendJoined(joined, rooms.get(peer.roomId)?.title || peer.roomId); }

      const iceServers = makeIceServers(peer.id, req);
      return json(res, 200, {
        peer: publicPeer(peer), token: peer.token, eventToken: peer.eventToken, roomId, version: VERSION,
        peers: existing,
        iceServers,
        iceMode: iceMode(iceServers),
        iceTtlSeconds: TURN_TTL_SECONDS,
        turnConfigured: hasTurn(iceServers),
        builtinStun: BUILTIN_STUN,
        roomProtected: Boolean(room.password),
        room: publicRoom(room), afk: afkRule(),
        maxRoomSize: MAX_ROOM_SIZE,
        maxTotalPeers: MAX_TOTAL_PEERS,
        maxRooms: MAX_ROOMS,
        customSoundCount: customSounds.size,
        maxCustomSounds: MAX_CUSTOM_SOUNDS,
        chat: (room.messages || []).slice(-CHAT_HISTORY_LIMIT).map(publicChatMessage), pinnedId: String(room.pinnedId || ''), watch: publicWatch(room.watch)
      });
    }

    if (req.method === 'GET' && pathname === '/api/events') {
      const peer = peers.get(url.searchParams.get('peerId') || '');
      const eventToken = url.searchParams.get('eventToken') || '';
      if (!peer || eventToken !== peer.eventToken) return json(res, 401, { error: 'Unauthorized' });
      peer.lastSeen = Date.now();
      if (peer.disconnectTimer) clearTimeout(peer.disconnectTimer);
      try { peer.sse?.end(); } catch {}
      peer.sse = res;
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no'
      });
      res.write('retry: 3000\n\n');
      res.write(`event: ready\ndata: ${JSON.stringify({ now: Date.now(), version: VERSION })}\n\n`);
      for (const item of peer.queue.splice(0)) sse(peer, item.event, item.data);
      const room = rooms.get(peer.roomId);
      sse(peer, 'room-state', {
        peers: roomPeers(peer.roomId).filter((p) => p.id !== peer.id).map(publicPeer),
        room: publicRoom(room),
        chat: (room?.messages || []).slice(-CHAT_HISTORY_LIMIT).map(publicChatMessage), pinnedId: String(room?.pinnedId || ''), watch: publicWatch(room?.watch)
      });
      const heartbeat = setInterval(() => {
        if (!res.destroyed && peer.sse === res) {
          peer.lastSeen = Date.now();
          sse(peer, 'heartbeat', { now: peer.lastSeen });
        }
      }, SSE_HEARTBEAT_MS);
      heartbeat.unref?.();
      req.on('close', () => {
        clearInterval(heartbeat);
        if (peer.sse === res) peer.sse = null;
        peer.disconnectTimer = setTimeout(() => removePeer(peer.id), SIGNAL_GRACE_MS);
        peer.disconnectTimer.unref?.();
      });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/resume') {
      const body = await readBody(req, PROFILE_BODY_LIMIT);
      const peer = authenticate(body);
      if (!peer) return json(res, 401, { error: 'Session expired' });
      const room = rooms.get(peer.roomId);
      if (!room || !room.peerIds.has(peer.id)) return json(res, 401, { error: 'Session expired' });
      const iceServers = makeIceServers(peer.id, req);
      return json(res, 200, {
        peer: publicPeer(peer), token: peer.token, eventToken: peer.eventToken, roomId: peer.roomId, version: VERSION,
        peers: roomPeers(peer.roomId).filter((p) => p.id !== peer.id).map(publicPeer),
        iceServers, iceMode: iceMode(iceServers), iceTtlSeconds: TURN_TTL_SECONDS, turnConfigured: hasTurn(iceServers),
        builtinStun: BUILTIN_STUN, roomProtected: Boolean(room.password), room: publicRoom(room), maxRoomSize: MAX_ROOM_SIZE,
        chat: (room.messages || []).slice(-CHAT_HISTORY_LIMIT).map(publicChatMessage), pinnedId: String(room.pinnedId || ''), watch: publicWatch(room.watch)
      });
    }

    // Fresh ICE credentials. Long calls must renew TURN credentials before they
    // expire, otherwise ICE restarts and new peers silently lose the relay path.
    // Without a session this serves the network self-test with a short-lived,
    // rate-limited credential (the same exposure as /api/join).
    if (req.method === 'POST' && pathname === '/api/ice') {
      const body = await readBody(req, 8192);
      const peer = authenticate(body);
      if (!peer && !rateLimitJoin(req)) return json(res, 429, { error: 'Слишком много запросов. Подожди минуту.' });
      const ttl = peer ? TURN_TTL_SECONDS : Math.min(TURN_TTL_SECONDS, 300);
      const iceServers = makeIceServers(peer ? peer.id : `probe-${crypto.randomBytes(6).toString('hex')}`, req, ttl);
      return json(res, 200, { iceServers, iceMode: iceMode(iceServers), iceTtlSeconds: ttl, turnConfigured: hasTurn(iceServers), builtinStun: BUILTIN_STUN });
    }

    if (req.method === 'POST' && pathname === '/api/chat/history') {
      const body = await readBody(req);
      const peer = authenticate(body);
      if (!peer) return json(res, 401, { error: 'Unauthorized' });
      const room = rooms.get(peer.roomId);
      if (!room) return json(res, 404, { error: 'Комната не найдена' });
      return json(res, 200, { messages: (room.messages || []).slice(-CHAT_HISTORY_LIMIT).map(publicChatMessage), limit: CHAT_HISTORY_LIMIT });
    }

    if (pathname.startsWith('/api/files/') || pathname === '/api/search' || pathname.startsWith('/api/preview')) return await handleExtras(req, res, url, pathname);
    if (pathname === '/api/schedule' || pathname.startsWith('/api/schedule/')) return await handleSchedule(req, res, pathname);
    if (pathname === '/api/channels' || pathname.startsWith('/api/channels/')) return await handleChannels(req, res, url, pathname);   // await: a refused body must land in the catch below, not take the process down
    if (/^\/api\/(account|friends|dm|group|server|push)\//.test(pathname)) return await handleAccounts(req, res, url, pathname);
    if (req.method === 'GET' && /^\/i\/[a-f0-9]{24}$/.test(pathname)) {
      // Invite link: a valid one opens the room (the token travels on to /api/join), an old one says so.
      const invite = validInvite(pathname.slice(3));
      res.writeHead(302, { Location: invite ? `/room/${encodeURIComponent(invite.roomId)}?invite=${invite.token}` : '/?invite=expired', 'Cache-Control': 'no-store' });
      return res.end();
    }
    if (req.method === 'POST' && pathname === '/api/invite/create') {
      const body = await readBody(req); const peer = authenticate(body);
      if (!peer) return json(res, 401, { error: 'Unauthorized' });
      if (!allowPeerAction(peer, 'invite', 10, 600000)) return json(res, 429, { error: 'Слишком много приглашений — подожди' });
      const hours = [1, 24, 168].includes(Number(body.hours)) ? Number(body.hours) : 24, uses = [1, 10, 0].includes(Number(body.uses)) ? Number(body.uses) : 0;
      const list = inviteList(); if (list.filter((i) => i.roomId === peer.roomId).length >= 50) return json(res, 400, { error: 'Слишком много активных приглашений в комнате' });
      const invite = { token: crypto.randomBytes(12).toString('hex'), roomId: peer.roomId, expiresAt: Date.now() + hours * 3600000, usesLeft: uses || -1, by: peer.name };
      list.push(invite); saveInvites();
      return json(res, 200, { ok: true, path: `/i/${invite.token}`, expiresAt: invite.expiresAt, uses: uses || null });
    }

    if (req.method === 'POST' && pathname === '/api/chat/send') {
      const body = await readBody(req, Math.ceil(CHAT_IMAGE_BYTES * 4 / 3) + 8192);
      const peer = authenticate(body);
      if (!peer) return json(res, 401, { error: 'Unauthorized' });
      const room = rooms.get(peer.roomId);
      if (!room) return json(res, 404, { error: 'Комната не найдена' });
      if (!allowPeerAction(peer, 'chat-send', 18, 10_000)) return json(res, 429, { error: 'Слишком много сообщений подряд' });
      const text = cleanChatText(body.text);
      let image = null;
      if (body.image) {
        if (!allowPeerAction(peer, 'chat-image', 6, 60_000)) return json(res, 429, { error: 'Слишком много картинок подряд — подожди минуту' });
        image = storeChatImage(peer.roomId, body.image.data, body.image.w, body.image.h);
        if (!image) return json(res, 400, { error: 'Картинка должна быть PNG, JPG, WebP или GIF до 4 МБ' });
      }
      const roomFiles = messageFiles(body.files), forwardFrom = body.forwardFrom ? cleanName(body.forwardFrom) : '';
      if (!text && !image && !roomFiles.length) return json(res, 400, { error: 'Сообщение пустое' });
      const replyTargetId = String(body.replyToId || '');
      const replyTarget = replyTargetId ? (room.messages || []).find((item) => item.id === replyTargetId) : null;
      if (replyTargetId && !replyTarget) return json(res, 404, { error: 'Сообщение для ответа уже удалено' });
      const replyTo = replyTarget ? { id:replyTarget.id, name:replyTarget.name, text:replyTarget.text } : null;
      const message = publicChatMessage({ id:crypto.randomUUID(), peerId:peer.id, name:peer.name, text, at:Date.now(), replyTo, image, files:roomFiles, forwardFrom });
      if (!Array.isArray(room.messages)) room.messages = [];
      room.messages.push(message);
      if (room.messages.length > CHAT_HISTORY_LIMIT) room.messages.splice(0, room.messages.length - CHAT_HISTORY_LIMIT).forEach(dropChatImage);
      broadcast(peer.roomId, 'chat-message', { message });
      return json(res, 200, { ok:true, message });
    }

    if (req.method === 'POST' && pathname === '/api/chat/typing') {
      const body = await readBody(req);
      const peer = authenticate(body);
      if (!peer) return json(res, 401, { error: 'Unauthorized' });
      if (!allowPeerAction(peer, 'chat-typing', 30, 60_000)) return json(res, 429, { error: 'Слишком много событий набора' });
      broadcast(peer.roomId, 'chat-typing', { peerId:peer.id, name:peer.name, active:Boolean(body.active), at:Date.now() }, peer.id);
      return json(res, 200, { ok:true });
    }

    if (req.method === 'POST' && pathname === '/api/chat/edit') {
      const body = await readBody(req);
      const peer = authenticate(body);
      if (!peer) return json(res, 401, { error: 'Unauthorized' });
      const room = rooms.get(peer.roomId);
      if (!room) return json(res, 404, { error: 'Комната не найдена' });
      if (!allowPeerAction(peer, 'chat-edit', 20, 10_000)) return json(res, 429, { error: 'Слишком много изменений подряд' });
      const id = String(body.messageId || '');
      const message = (room.messages || []).find((item) => item.id === id);
      if (!message) return json(res, 404, { error: 'Сообщение не найдено' });
      if (message.peerId !== peer.id) return json(res, 403, { error: 'Редактировать можно только своё сообщение' });
      const text = cleanChatText(body.text);
      if (!text) return json(res, 400, { error: 'Сообщение пустое' });
      message.text = text;
      message.editedAt = Date.now();
      const updated = publicChatMessage(message);
      broadcast(peer.roomId, 'chat-edited', { message:updated });
      return json(res, 200, { ok:true, message:updated });
    }

    if (req.method === 'POST' && pathname === '/api/chat/react') {
      const body = await readBody(req);
      const peer = authenticate(body);
      if (!peer) return json(res, 401, { error: 'Unauthorized' });
      const room = rooms.get(peer.roomId);
      if (!room) return json(res, 404, { error: 'Комната не найдена' });
      if (!allowPeerAction(peer, 'chat-react', 30, 10_000)) return json(res, 429, { error: 'Слишком много реакций подряд' });
      const emoji = String(body.emoji || '');
      if (!isEmojiReaction(emoji)) return json(res, 400, { error: 'Реакцией может быть только одно эмодзи' });
      const message = (room.messages || []).find((item) => item.id === String(body.messageId || ''));
      if (!message) return json(res, 404, { error: 'Сообщение не найдено' });
      if (!message.reactionMap || typeof message.reactionMap !== 'object') message.reactionMap = {};
      if (!Array.isArray(message.reactionMap[emoji]) && Object.keys(message.reactionMap).length >= CHAT_REACTION_KINDS_LIMIT) return json(res, 429, { error: 'На сообщении уже слишком много разных реакций' });
      const list = Array.isArray(message.reactionMap[emoji]) ? message.reactionMap[emoji] : (message.reactionMap[emoji] = []);
      const index = list.findIndex((item) => item.id === peer.id);
      if (index >= 0) list.splice(index, 1);
      else { if (list.length >= 40) return json(res, 429, { error: 'Слишком много реакций' }); list.push({ id:peer.id, name:peer.name }); }
      if (!list.length) delete message.reactionMap[emoji];
      const updated = publicChatMessage(message);
      broadcast(peer.roomId, 'chat-reacted', { message:updated, peerId:peer.id, emoji, added:index < 0 });
      return json(res, 200, { ok:true, message:updated });
    }

    if ((req.method === 'GET' || req.method === 'HEAD') && pathname.startsWith('/api/chat/image/')) {
      const item = chatImages.get(decodeURIComponent(pathname.slice('/api/chat/image/'.length)));
      if (!item) return json(res, 404, { error: 'Картинка больше недоступна' });
      res.writeHead(200, { 'Content-Type': item.type, 'Content-Length': item.buf.length, 'Cache-Control': 'private, max-age=86400, immutable', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'" });
      return res.end(req.method === 'HEAD' ? undefined : item.buf);
    }

    if (req.method === 'POST' && pathname === '/api/chat/pin') {
      const body = await readBody(req);
      const peer = authenticate(body);
      if (!peer) return json(res, 401, { error: 'Unauthorized' });
      const room = rooms.get(peer.roomId);
      if (!room) return json(res, 404, { error: 'Комната не найдена' });
      if (room.ownerPeerId !== peer.id) return json(res, 403, { error: 'Закреплять сообщения может только хозяин комнаты' });
      const id = String(body.messageId || '');
      if (id && !(room.messages || []).some((item) => item.id === id)) return json(res, 404, { error: 'Сообщение не найдено' });
      room.pinnedId = id;
      broadcast(peer.roomId, 'chat-pin', { messageId:id, byName:peer.name });
      return json(res, 200, { ok:true, messageId:id });
    }

    if (req.method === 'POST' && pathname === '/api/room/watch') {
      const body = await readBody(req);
      const peer = authenticate(body);
      if (!peer) return json(res, 401, { error: 'Unauthorized' });
      const room = rooms.get(peer.roomId);
      if (!room) return json(res, 404, { error: 'Комната не найдена' });
      if (!allowPeerAction(peer, 'watch', 40, 10_000)) return json(res, 429, { error: 'Слишком часто' });
      if (body.stop) { room.watch = null; broadcast(peer.roomId, 'watch', { watch:null, byName:peer.name, byPeerId:peer.id }); return json(res, 200, { ok:true, watch:null }); }
      const url = body.url !== undefined ? cleanWatchUrl(body.url) : room.watch?.url;
      if (!url) return json(res, 400, { error: 'Нужна ссылка на видео (YouTube или файл .mp4/.webm)' });
      room.watch = { url, playing: body.playing !== undefined ? Boolean(body.playing) : Boolean(room.watch?.playing), position: Math.max(0, Math.min(86400, Number(body.position) || 0)), updatedAt: Date.now(), by: peer.name };
      broadcast(peer.roomId, 'watch', { watch: publicWatch(room.watch), byName: peer.name, byPeerId: peer.id });
      return json(res, 200, { ok:true, watch: publicWatch(room.watch) });
    }

    if (req.method === 'POST' && pathname === '/api/chat/delete') {
      const body = await readBody(req);
      const peer = authenticate(body);
      if (!peer) return json(res, 401, { error: 'Unauthorized' });
      const room = rooms.get(peer.roomId);
      if (!room) return json(res, 404, { error: 'Комната не найдена' });
      const id = String(body.messageId || '');
      const index = (room.messages || []).findIndex((item) => item.id === id);
      if (index < 0) return json(res, 404, { error: 'Сообщение не найдено' });
      const message = room.messages[index];
      if (message.peerId !== peer.id && room.ownerPeerId !== peer.id) return json(res, 403, { error: 'Удалять чужие сообщения может только хозяин' });
      room.messages.splice(index, 1); dropChatImage(message);
      if (room.pinnedId === id) { room.pinnedId = ''; broadcast(peer.roomId, 'chat-pin', { messageId:'', byName:peer.name }); }
      broadcast(peer.roomId, 'chat-deleted', { messageId:id, byPeerId:peer.id });
      return json(res, 200, { ok:true, messageId:id });
    }

    if (req.method === 'POST' && pathname === '/api/room/delete') {
      const body = await readBody(req);
      const peer = authenticate(body);
      if (!peer) return json(res, 401, { error: 'Unauthorized' });
      const room = rooms.get(peer.roomId);
      if (!room || room.ownerPeerId !== peer.id) return json(res, 403, { error: 'Удалить комнату может только её текущий хозяин' });
      if (body.confirmRoomId !== peer.roomId) return json(res, 400, { error: 'Для подтверждения введи точный адрес комнаты' });
      if (roomArchives.length >= 256) return json(res, 409, { error: 'Архив комнат заполнен. Администратору нужно сохранить и очистить архив на сервере.' });
      const members = roomPeers(peer.roomId);
      const soundIds = customSoundList(peer.roomId).map(item => item.id);
      const archive = {archiveId:crypto.randomUUID(), deletedAt:Date.now(), room:storedRoom(peer.roomId, room), soundIds};
      rooms.delete(peer.roomId);
      roomArchives.push(archive);
      for (const id of soundIds) archivedSoundIds.add(id);
      try { saveRoomsIndex(); }
      catch (error) {
        rooms.set(peer.roomId, room); roomArchives.pop();
        for (const id of soundIds) archivedSoundIds.delete(id);
        console.error('Room deletion could not be saved:', error.message);
        return json(res, 500, {error:'Не удалось сохранить удаление на сервере. Комната и участники остались на месте. Обратись к администратору.'});
      }
      // Revoke sessions immediately after persistence, without electing another host.
      for (const member of members) {
        try { sse(member, 'room-deleted', {roomId:peer.roomId, title:room.title}); } catch {}
        removePeer(member.id);
      }
      return json(res, 200, {ok:true, roomId:peer.roomId});
    }

    if (req.method === 'POST' && pathname === '/api/room/speak') {
      const body = await readBody(req), peer = authenticate(body);
      if (!peer) return json(res, 401, { error: 'Unauthorized' });
      const room = rooms.get(peer.roomId);
      accountList(); const wordStaff = Boolean(room) && room.ownerPeerId !== peer.id && isStaff(accounts.byDevice.get(peer.memberId));
      if (!room || (room.ownerPeerId !== peer.id && !wordStaff)) return json(res, 403, { error: 'Дать или забрать слово могут хозяин комнаты, хозяин сервера и помощники' });
      if (!allowPeerAction(peer, 'room-speak', 120)) return json(res, 429, { error: 'Слишком много изменений' });
      const target = peers.get(String(body.targetId || ''));
      if (!target || target.roomId !== peer.roomId) return json(res, 404, { error: 'Участник не найден' });
      target.canSpeak = body.allow !== false; if (!target.canSpeak) { target.muted = true; target.speaking = false; }
      if (wordStaff) audit(accounts.byDevice.get(peer.memberId), target.canSpeak ? 'give-word' : 'take-word', `${target.name} в «${room.title}»`);
      broadcast(peer.roomId, 'peer-speak', { peerId: target.id, allow: target.canSpeak });
      return json(res, 200, { ok: true, allow: target.canSpeak });
    }
    if (req.method === 'POST' && pathname === '/api/room/options') {
      const body = await readBody(req);
      const peer = authenticate(body);
      if (!peer) return json(res, 401, { error: 'Unauthorized' });
      const room = rooms.get(peer.roomId);
      if (!room || room.ownerPeerId !== peer.id) return json(res, 403, { error: 'Только хозяин комнаты может менять эти настройки' });
      if (!allowPeerAction(peer, 'room-options', 30)) return json(res, 429, { error: 'Слишком много изменений' });
      const previous = {...room};
      if(body.design?.banner && !normalizeRoomDesign(body.design).banner)return json(res,400,{error:'Обложка: нужен PNG, JPG или WebP до 240 КБ в формате data URL'});
      if ('closed' in body) room.closed = Boolean(body.closed);
      if ('title' in body) room.title = cleanRoomTitle(body.title, room.title || peer.roomId);
      if ('mood' in body) room.mood = cleanRoomMood(body.mood);
      if ('design' in body) {
        const design=normalizeRoomDesign(body.design);
        room.design=design;
      }
      if ('emblem' in body) room.emblem = cleanRoomEmblem(body.emblem);
      if ('soundboardPolicy' in body) room.soundboardPolicy = cleanSoundboardPolicy(body.soundboardPolicy);
      if ('listed' in body) room.listed = Boolean(body.listed);
      if ('topic' in body) room.topic = cleanRoomTopic(body.topic);
      if ('limit' in body) { const n = Math.round(Number(body.limit) || 0); room.limit = n >= 2 && n < MAX_ROOM_SIZE ? n : 0; }
      if ('listenOnly' in body) { room.listenOnly = Boolean(body.listenOnly); if (!room.listenOnly) for (const other of roomPeers(peer.roomId)) other.canSpeak = true; }
      try { saveRoomsIndex(); } catch (error) { Object.assign(room, previous); throw error; }
      const meta = publicRoom(room);
      broadcast(peer.roomId, 'room-meta', { room: meta });
      return json(res, 200, { ok: true, room: meta });
    }

    if (req.method === 'POST' && pathname === '/api/admin/kick') {
      const body = await readBody(req);
      const peer = authenticate(body);
      if (!peer) return json(res, 401, { error: 'Unauthorized' });
      const room = rooms.get(peer.roomId);
      const staff = peer.memberId ? accounts.byDevice.get(peer.memberId) : null; accountList();
      const asStaff = room && room.ownerPeerId !== peer.id && isStaff(accounts.byDevice.get(peer.memberId));
      if (!room || (room.ownerPeerId !== peer.id && !asStaff)) return json(res, 403, { error: 'Отключать участников могут хозяин комнаты, хозяин сервера и помощники' });
      if (!allowPeerAction(peer, 'kick', 30)) return json(res, 429, { error: 'Слишком много действий' });
      const target = peers.get(String(body.targetId || ''));
      if (!target || target.roomId !== peer.roomId) return json(res, 404, { error: 'Участник не найден' });
      if (target.id === peer.id) return json(res, 400, { error: 'Нельзя отключить самого себя' });
      if (asStaff) audit(accounts.byDevice.get(peer.memberId), 'kick', `${target.name} из «${room.title}»`);
      sse(target, 'kicked', { message: asStaff ? 'Тебя отключил помощник сервера' : 'Хозяин комнаты отключил тебя', by: peer.name });
      const timer = setTimeout(() => removePeer(target.id), 120);
      timer.unref?.();
      return json(res, 200, { ok: true });
    }

    if (req.method === 'POST' && pathname === '/api/signal') {
      const body = await readBody(req);
      const peer = authenticate(body);
      if (!peer) return json(res, 401, { error: 'Unauthorized' });
      if (!allowPeerAction(peer, 'signal', 600)) return json(res, 429, { error: 'Слишком много служебных сообщений' });
      const target = peers.get(String(body.targetId || ''));
      if (!target || target.roomId !== peer.roomId) return json(res, 404, { error: 'Peer not found' });
      if (!body.signal || typeof body.signal !== 'object') return json(res, 400, { error: 'Invalid signal' });
      const serialized = JSON.stringify(body.signal);
      if (serialized.length > 128 * 1024) return json(res, 413, { error: 'Signal too large' });
      sse(target, 'signal', { fromPeer: publicPeer(peer), signal: body.signal });
      return json(res, 200, { ok: true });
    }

    if (req.method === 'POST' && pathname === '/api/soundboard') {
      const body = await readBody(req);
      const peer = authenticate(body);
      if (!peer) return json(res, 401, { error: 'Unauthorized' });
      const room = rooms.get(peer.roomId);
      if (!room) return json(res, 404, { error: 'Комната не найдена' });
      if (cleanSoundboardPolicy(room.soundboardPolicy) === 'owner' && room.ownerPeerId !== peer.id) return json(res, 403, { error: 'Хозяин ограничил саундборд' });
      if (!allowPeerAction(peer, 'soundboard', 16, 8_000)) return json(res, 429, { error: 'Слишком много звуков подряд' });
      const effect = String(body.effect || '');
      const customId = effect.startsWith('custom:') ? effect.slice(7) : '';
      const customItem = customId ? customSounds.get(customId) : null;
      if (!SOUNDBOARD_EFFECTS.has(effect) && !(customItem && !archivedSoundIds.has(customId) && customItem.roomId === peer.roomId)) return json(res, 400, { error: 'Неизвестный звук' });
      broadcast(peer.roomId, 'soundboard', { peerId: peer.id, name: peer.name, effect, soundName:customItem?.name||'', at: Date.now() }, peer.id);
      return json(res, 200, { ok: true, effect });
    }

    if (req.method === 'POST' && pathname === '/api/sounds/custom') {
      const body = await readBody(req, CUSTOM_SOUND_BODY_LIMIT);
      const peer = authenticate(body);
      if (!peer) return json(res, 401, { error: 'Unauthorized' });
      const room = rooms.get(peer.roomId);
      if (!room || (room.soundboardPolicy==='owner'&&room.ownerPeerId!==peer.id)) return json(res, 403, { error: 'Хозяин ограничил добавление звуков. Попроси открыть саундборд для всех.' });
      if (!allowPeerAction(peer, 'sound-upload', 6, 60_000)) return json(res, 429, { error: 'Слишком много загрузок подряд' });
      if (customSoundList(peer.roomId).length >= MAX_CUSTOM_SOUNDS) return json(res, 409, { error: `Лимит комнаты: ${MAX_CUSTOM_SOUNDS} звуков` });
      const parsed = parseAudioDataUrl(body.dataUrl);
      if (!parsed) return json(res, 400, { error: `Поддерживаются короткие MP3, OGG, WAV или WebM до ${Math.round(MAX_CUSTOM_SOUND_BYTES/1024)} КБ` });
      const id = crypto.randomBytes(8).toString('hex');
      const ext = CUSTOM_SOUND_MIMES.get(parsed.mime);
      const fileName = `${id}${ext}`;
      fs.mkdirSync(CUSTOM_SOUNDS_DIR, { recursive:true });
      fs.writeFileSync(path.join(CUSTOM_SOUNDS_DIR, fileName), parsed.buffer);
      const item = { id, name:cleanSoundName(body.name), emoji:'🎵', mime:parsed.mime, bytes:parsed.buffer.length, createdAt:Date.now(), fileName, roomId:peer.roomId };
      customSounds.set(id,item); saveCustomSoundsIndex();
      const sound = customSoundPublic(item);
      broadcast(peer.roomId, 'sound-library', { sounds: customSoundList(peer.roomId) });
      return json(res, 200, { ok:true, sound, sounds:customSoundList(peer.roomId) });
    }

    if (req.method === 'POST' && pathname === '/api/sounds/delete') {
      const body = await readBody(req);
      const peer = authenticate(body);
      if (!peer) return json(res, 401, { error: 'Unauthorized' });
      const room = rooms.get(peer.roomId);
      if (!room || room.ownerPeerId !== peer.id) return json(res, 403, { error: 'Удалять звуки может хозяин комнаты' });
      const item = customSounds.get(String(body.id || ''));
      if (!item || archivedSoundIds.has(item.id) || item.roomId !== peer.roomId) return json(res,404,{error:'Звук не найден'});
      const filePath = safeSoundFilePath(item); if (filePath) { try { fs.unlinkSync(filePath); } catch {} }
      customSounds.delete(item.id); saveCustomSoundsIndex();
      broadcast(peer.roomId, 'sound-library', { sounds: customSoundList(peer.roomId) });
      return json(res,200,{ok:true,sounds:customSoundList(peer.roomId)});
    }


    if (req.method === 'POST' && pathname === '/api/profile') {
      const body = await readBody(req, PROFILE_BODY_LIMIT);
      const peer = authenticate(body);
      if (!peer) return json(res, 401, { error: 'Unauthorized' });
      if (!allowPeerAction(peer, 'profile', 40)) return json(res, 429, { error: 'Слишком много изменений профиля' });
      if ('name' in body) peer.name = cleanName(body.name);
      peer.profile = cleanProfile(body.profile);
      broadcast(peer.roomId, 'peer-profile', { peerId: peer.id, name: peer.name, profile: peer.profile });
      return json(res, 200, { ok: true, name: peer.name, profile: peer.profile });
    }

    if (req.method === 'POST' && pathname === '/api/activity') {
      const body = await readBody(req);
      const peer = authenticate(body);
      if (!peer) return json(res, 401, {error:'Unauthorized'});
      if (!allowPeerAction(peer, 'activity', 20)) return json(res, 429, {error:'Слишком много изменений активности'});
      peer.activity = cleanActivity(body.activity);
      broadcast(peer.roomId, 'peer-activity', {peerId:peer.id, activity:peer.activity});
      return json(res, 200, {ok:true, activity:peer.activity});
    }
    if (req.method === 'POST' && pathname === '/api/screen') {
      const body = await readBody(req);
      const peer = authenticate(body);
      if (!peer) return json(res, 401, {error:'Unauthorized'});
      const active = body.active === true;
      if (active && !peer.screenSharing && !allowPeerAction(peer, 'screen-start', 12)) return json(res, 429, {error:'Слишком много запусков трансляции'});
      if (active && peer.screenSharing && !allowPeerAction(peer, 'screen-audio', 90)) return json(res,429,{error:'Слишком много изменений звука трансляции'});
      // Up to three people may show their screens at once; a viewer picks whose to watch.
      if (active && !peer.screenSharing && roomPeers(peer.roomId).filter(other => other.id !== peer.id && other.screenSharing).length >= MAX_SCREEN_SHARES) return json(res, 409, {error:`В комнате уже ${MAX_SCREEN_SHARES} трансляции. Дождись, пока одна закончится.`});
      peer.screenSharing = active;
      peer.screenAudio = active && body.audio === true;
      // paused: viewers keep the last frame; marks: may viewers point and draw over the picture (the presenter decides).
      peer.screenPaused = active && (typeof body.paused === 'boolean' ? body.paused : Boolean(peer.screenPaused));
      peer.screenMarks = !active || (typeof body.marks === 'boolean' ? body.marks : peer.screenMarks !== false);
      broadcast(peer.roomId, 'peer-screen', {peerId:peer.id, active, audio:peer.screenAudio, paused:peer.screenPaused, marks:peer.screenMarks});
      return json(res, 200, {ok:true, active, audio:peer.screenAudio, paused:peer.screenPaused, marks:peer.screenMarks});
    }
    if (req.method === 'POST' && pathname === '/api/state') {
      const body = await readBody(req);
      const peer = authenticate(body);
      if (!peer) return json(res, 401, { error: 'Unauthorized' });
      if (!allowPeerAction(peer, 'state', 300)) return json(res, 429, { error: 'Слишком много обновлений состояния' });
      peer.muted = Boolean(body.muted) || (peer.canSpeak === false && rooms.get(peer.roomId)?.ownerPeerId !== peer.id);
      peer.deafened = Boolean(body.deafened);
      peer.speaking = !peer.muted && Boolean(body.speaking);
      peer.voiceLevel = peer.speaking ? Math.max(0, Math.min(1, Number(body.voiceLevel) || 0)) : 0;
      broadcast(peer.roomId, 'peer-state', { peerId: peer.id, muted: peer.muted, deafened:peer.deafened, speaking: peer.speaking, voiceLevel: peer.voiceLevel });
      return json(res, 200, { ok: true });
    }

    if (req.method === 'POST' && pathname === '/api/leave') {
      const body = await readBody(req);
      const peer = authenticate(body);
      if (peer) removePeer(peer.id);
      return json(res, 200, { ok: true });
    }

    if((req.method==='GET'||req.method==='HEAD')&&/^\/api\/avatars\/[a-f0-9]{64}\.(?:png|jpeg|webp|gif)$/.test(pathname)){
      const file=path.join(DATA_DIR,'avatars',path.basename(pathname));
      if(!fs.existsSync(file))return json(res,404,{error:'Avatar not found'});
      const stat=fs.statSync(file);res.writeHead(200,{'Content-Type':'image/'+path.extname(file).slice(1),'Content-Length':stat.size,'Cache-Control':'public, max-age=31536000, immutable','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'});
      if(req.method==='HEAD')return res.end();const stream=fs.createReadStream(file);stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res);return;
    }
    if ((req.method === 'GET' || req.method === 'HEAD') && pathname.startsWith('/updates/')) return serveUpdate(req, res, pathname.slice(9));
    if (req.method === 'GET' || req.method === 'HEAD') return serveStatic(req, res, pathname);
    return json(res, 405, { error: 'Method not allowed' });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Request failed';
    return json(res, 400, { error: message });
  }
}


// ---- Built-in TURN (12.0): a relay for people whose networks do not let a direct connection through. --------------
// UDP only, on the same port as the built-in STUN. Credentials are the time-limited ones this server issues itself
// (the same scheme coturn uses), every request is signed, relaying to private addresses is refused, each allocation
// has a traffic cap. Relay sockets take UDP ports TURN_MIN_PORT–TURN_MAX_PORT: they must be open in the firewall.
const BUILTIN_TURN = BUILTIN_STUN && !['0','false','off','no'].includes(String(process.env.BUILTIN_TURN || '1').toLowerCase());
const TURN_MIN_PORT = boundedNumber(process.env.TURN_MIN_PORT, 49160, 1024, 65535);
const TURN_MAX_PORT = Math.max(TURN_MIN_PORT, boundedNumber(process.env.TURN_MAX_PORT, 49200, 1024, 65535));
const TURN_MAX_KBPS = boundedNumber(process.env.TURN_MAX_KBPS, 3000, 64, 100000);
const TURN_MAX_ALLOCATIONS = Math.min(TURN_MAX_PORT - TURN_MIN_PORT + 1, boundedNumber(process.env.TURN_MAX_ALLOCATIONS, 40, 1, 2000));
const TURN_PER_ADDRESS = boundedNumber(process.env.TURN_PER_ADDRESS, 8, 1, 200);
const TURN_ALLOW_PRIVATE = process.env.TURN_ALLOW_PRIVATE === '1';   // tests and closed networks only
const TURN_EXTERNAL_IP = String(process.env.TURN_EXTERNAL_IP || '').trim();
const TURN_BUILTIN_SECRET = TURN_SECRET || crypto.randomBytes(24).toString('hex');
const TURN_REALM = 'voxora', STUN_COOKIE = 0x2112A442, COOKIE_BYTES = [0x21, 0x12, 0xA4, 0x42];
const turn = { allocations: new Map(), byRelayPort: new Map(), externalIp: TURN_EXTERNAL_IP, lookedUp: '', nonceKey: crypto.randomBytes(16), relayedBytes: 0 };
const ipv4 = (s) => { const o = String(s).split('.').map(Number); return o.length === 4 && o.every((x) => Number.isInteger(x) && x >= 0 && x <= 255) ? o : null; };
function turnPrivate(ip) {
  const o = ipv4(ip); if (!o) return true;
  const [a, b] = o;
  return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224;
}
function turnExternal() {
  if (turn.externalIp) return turn.externalIp;
  for (const list of Object.values(os.networkInterfaces())) for (const item of list || []) if (item.family === 'IPv4' && !item.internal) return item.address;
  return '127.0.0.1';
}
// The relayed address given to clients must be the public one: learn it once from the name people use to reach us.
function turnLearnHost(host) {
  if (turn.externalIp || !host || turn.lookedUp === host) return;
  if (ipv4(host)) { turn.externalIp = host; return; }
  turn.lookedUp = host;
  dns.lookup(host, { family: 4 }, (error, address) => { if (!error && address && !turn.externalIp) turn.externalIp = address; });
}
function turnOfferedTo(host) {
  if (!BUILTIN_TURN || !host || host.includes(':')) return false;
  if (TURN_ALLOW_PRIVATE) return true;
  return host !== 'localhost' && !(ipv4(host) && turnPrivate(host));
}
function turnCredentials(peerId, ttlSeconds) {
  const username = `${Math.floor(Date.now() / 1000) + ttlSeconds}:${peerId}`;
  return { username, credential: crypto.createHmac('sha1', TURN_BUILTIN_SECRET).update(username).digest('base64') };
}
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n >>> 0, 0); return b; };
function stunParse(message) {
  const attrs = []; let at = 20; const end = Math.min(message.length, 20 + message.readUInt16BE(2));
  while (at + 4 <= end) { const type = message.readUInt16BE(at), length = message.readUInt16BE(at + 2); if (at + 4 + length > end) break; attrs.push({ type, value: message.subarray(at + 4, at + 4 + length), offset: at }); at += 4 + length + ((4 - (length % 4)) % 4); }
  return { type: message.readUInt16BE(0), tid: message.subarray(8, 20), attrs };
}
const stunAttr = (msg, type) => msg.attrs.find((a) => a.type === type)?.value;
function xorAddress(ip, port) { const o = ipv4(ip) || [0, 0, 0, 0], b = Buffer.alloc(8); b[1] = 1; b.writeUInt16BE((port ^ 0x2112) & 0xffff, 2); for (let i = 0; i < 4; i++) b[4 + i] = o[i] ^ COOKIE_BYTES[i]; return b; }
function unxorAddress(value) { if (!value || value.length < 8 || value[1] !== 1) return null; return { port: value.readUInt16BE(2) ^ 0x2112, address: [0, 1, 2, 3].map((i) => value[4 + i] ^ COOKIE_BYTES[i]).join('.') }; }
function stunBuild(type, tid, attrs, key = null) {
  let body = Buffer.concat(attrs.map(([t, v]) => { const b = Buffer.alloc(4 + v.length + ((4 - (v.length % 4)) % 4)); b.writeUInt16BE(t, 0); b.writeUInt16BE(v.length, 2); v.copy(b, 4); return b; }));
  const head = Buffer.alloc(20); head.writeUInt16BE(type, 0); head.writeUInt32BE(STUN_COOKIE, 4); Buffer.from(tid).copy(head, 8);
  if (key) { head.writeUInt16BE(body.length + 24, 2); const mi = Buffer.alloc(24); mi.writeUInt16BE(0x0008, 0); mi.writeUInt16BE(20, 2); crypto.createHmac('sha1', key).update(Buffer.concat([head, body])).digest().copy(mi, 4); body = Buffer.concat([body, mi]); }
  head.writeUInt16BE(body.length, 2);
  return Buffer.concat([head, body]);
}
function stunError(method, tid, code, reason, extra = [], key = null) { const v = Buffer.alloc(4 + Buffer.byteLength(reason)); v[2] = Math.floor(code / 100); v[3] = code % 100; v.write(reason, 4); return stunBuild(method | 0x0110, tid, [[0x0009, v], ...extra], key); }
function turnNonce() { const ts = Math.floor(Date.now() / 1000).toString(16); return ts + crypto.createHmac('sha1', turn.nonceKey).update(ts).digest('hex').slice(0, 16); }
function turnNonceOk(nonce) { const s = String(nonce), ts = s.slice(0, -16); if (!/^[0-9a-f]{1,12}$/.test(ts)) return false; return s.slice(-16) === crypto.createHmac('sha1', turn.nonceKey).update(ts).digest('hex').slice(0, 16) && Date.now() / 1000 - parseInt(ts, 16) < 3600; }
function turnAuth(msg, raw) {
  const mi = msg.attrs.find((a) => a.type === 0x0008), user = stunAttr(msg, 0x0006)?.toString('utf8'), nonce = stunAttr(msg, 0x0015)?.toString('utf8');
  if (!mi || !user || !nonce) return { error: [401, 'Unauthorized'] };
  if (!turnNonceOk(nonce)) return { error: [438, 'Stale Nonce'] };
  const expires = Number(user.split(':')[0]);
  if (!Number.isFinite(expires) || expires * 1000 < Date.now() || user.length > 200) return { error: [401, 'Unauthorized'] };
  const password = crypto.createHmac('sha1', TURN_BUILTIN_SECRET).update(user).digest('base64');
  const key = crypto.createHash('md5').update(`${user}:${TURN_REALM}:${password}`).digest();
  const head = Buffer.from(raw.subarray(0, mi.offset)); head.writeUInt16BE(mi.offset - 20 + 24, 2);
  const mac = crypto.createHmac('sha1', key).update(head).digest();
  if (mi.value.length !== 20 || !crypto.timingSafeEqual(mac, mi.value)) return { error: [401, 'Unauthorized'] };
  return { key, user };
}
const turnAllowed = (ip) => TURN_ALLOW_PRIVATE || !turnPrivate(ip) || ip === turnExternal();
const turnPermitted = (alloc, ip) => (alloc.permissions.get(ip) || 0) > Date.now();
function turnBudget(alloc, bytes) { const now = Date.now(); if (now - alloc.bucketAt >= 1000) { alloc.bucketAt = now; alloc.bucket = 0; } alloc.bucket += bytes; return alloc.bucket <= TURN_MAX_KBPS * 125; }
function turnFree(alloc) { turn.allocations.delete(alloc.id); turn.byRelayPort.delete(alloc.port); try { alloc.relay.close(); } catch {} }
async function turnAllocate(id, rinfo, auth, socket) {
  const span = TURN_MAX_PORT - TURN_MIN_PORT + 1, start = crypto.randomInt(span);
  for (let i = 0; i < span; i++) {
    const port = TURN_MIN_PORT + ((start + i) % span); if (turn.byRelayPort.has(port)) continue;
    const relay = dgram.createSocket('udp4');
    const bound = await new Promise((resolve) => { relay.once('error', () => resolve(false)); relay.bind(port, STUN_BIND, () => resolve(true)); });
    if (!bound) { try { relay.close(); } catch {} continue; }
    if (turn.allocations.has(id)) { try { relay.close(); } catch {} return turn.allocations.get(id); }   // a retransmitted request raced us
    const alloc = { id, client: { address: rinfo.address, port: rinfo.port }, user: auth.user, main: socket, relay, port, permissions: new Map(), channels: new Map(), channelOf: new Map(), lifetime: 600, expires: Date.now() + 600_000, bucket: 0, bucketAt: Date.now() };
    relay.removeAllListeners('error'); relay.on('error', () => {});
    relay.on('message', (data, from) => turnRelayIn(alloc, from.address, from.port, data));
    relay.unref?.();
    turn.allocations.set(id, alloc); turn.byRelayPort.set(port, alloc);
    return alloc;
  }
  return null;
}
// From the client out to a peer. Two people relayed by this same server are joined inside it (no trip to the network).
function turnRelayOut(alloc, address, port, data) {
  if (!turnBudget(alloc, data.length)) return;
  turn.relayedBytes += data.length;
  if (address === turnExternal() && turn.byRelayPort.has(port)) { turnRelayIn(turn.byRelayPort.get(port), turnExternal(), alloc.port, data); return; }
  if (!turnAllowed(address)) return;
  alloc.relay.send(data, port, address, () => {});
}
// From a peer back to the client: only from addresses the client allowed.
function turnRelayIn(alloc, address, port, data) {
  if (!turn.allocations.has(alloc.id) || !turnPermitted(alloc, address) || !turnBudget(alloc, data.length)) return;
  const channel = alloc.channelOf.get(`${address}:${port}`);
  let packet;
  if (channel !== undefined) { packet = Buffer.alloc(4 + data.length); packet.writeUInt16BE(channel, 0); packet.writeUInt16BE(data.length, 2); data.copy(packet, 4); }
  else packet = stunBuild(0x0017, crypto.randomBytes(12), [[0x0012, xorAddress(address, port)], [0x0013, data]]);
  alloc.main.send(packet, alloc.client.port, alloc.client.address, () => {});
}
// Returns true when the datagram was a TURN one (handled or dropped), false when it is plain STUN for the code below.
function turnHandle(message, rinfo, socket) {
  if (!BUILTIN_TURN || !message.length) return false;
  const id = `${rinfo.address}:${rinfo.port}`;
  if (message[0] >= 0x40 && message[0] <= 0x7F) {
    const alloc = turn.allocations.get(id); if (!alloc || message.length < 4) return true;
    const peer = alloc.channels.get(message.readUInt16BE(0)), length = message.readUInt16BE(2);
    if (peer && message.length >= 4 + length && turnPermitted(alloc, peer.address)) turnRelayOut(alloc, peer.address, peer.port, message.subarray(4, 4 + length));
    return true;
  }
  if (message.length < 20 || message.readUInt32BE(4) !== STUN_COOKIE) return false;
  const type = message.readUInt16BE(0), method = type & 0x000F, cls = type & 0x0110;
  if (type === 0x0001 || (type & 0xFEE0) !== 0 || ![3, 4, 6, 8, 9].includes(method)) return false;
  let msg; try { msg = stunParse(message); } catch { return true; }
  const send = (buffer) => socket.send(buffer, rinfo.port, rinfo.address, () => {});
  const alloc = turn.allocations.get(id);
  if (method === 6) {
    if (cls !== 0x0010) return true;
    const peer = unxorAddress(stunAttr(msg, 0x0012)), data = stunAttr(msg, 0x0013);
    if (alloc && peer && data && turnPermitted(alloc, peer.address)) turnRelayOut(alloc, peer.address, peer.port, data);
    return true;
  }
  if (cls !== 0) return true;
  const auth = turnAuth(msg, message);
  if (auth.error) { send(stunError(method, msg.tid, auth.error[0], auth.error[1], [[0x0014, Buffer.from(TURN_REALM)], [0x0015, Buffer.from(turnNonce())]])); return true; }
  const ok = (attrs) => send(stunBuild(method | 0x0100, msg.tid, attrs, auth.key)), fail = (code, reason) => { send(stunError(method, msg.tid, code, reason, [], auth.key)); return true; };
  if (method === 3) {
    if (alloc) return alloc.user === auth.user ? (ok([[0x0016, xorAddress(turnExternal(), alloc.port)], [0x000D, u32(alloc.lifetime)], [0x0020, xorAddress(rinfo.address, rinfo.port)]]), true) : fail(437, 'Allocation Mismatch');
    if (stunAttr(msg, 0x0019)?.[0] !== 17) return fail(442, 'Unsupported Transport Protocol');
    let sameAddress = 0; for (const a of turn.allocations.values()) if (a.client.address === rinfo.address) sameAddress++;
    if (turn.allocations.size >= TURN_MAX_ALLOCATIONS || sameAddress >= TURN_PER_ADDRESS) return fail(486, 'Allocation Quota Reached');
    turnAllocate(id, rinfo, auth, socket).then((a) => { if (a) ok([[0x0016, xorAddress(turnExternal(), a.port)], [0x000D, u32(a.lifetime)], [0x0020, xorAddress(rinfo.address, rinfo.port)]]); else fail(508, 'Insufficient Capacity'); }).catch(() => {});
    return true;
  }
  if (!alloc || alloc.user !== auth.user) return fail(437, 'Allocation Mismatch');
  if (method === 4) {
    const want = stunAttr(msg, 0x000D)?.length >= 4 ? stunAttr(msg, 0x000D).readUInt32BE(0) : 600;
    if (want === 0) { turnFree(alloc); ok([[0x000D, u32(0)]]); return true; }
    alloc.lifetime = Math.min(3600, Math.max(60, want)); alloc.expires = Date.now() + alloc.lifetime * 1000; ok([[0x000D, u32(alloc.lifetime)]]); return true;
  }
  if (method === 8) {
    const peers = msg.attrs.filter((a) => a.type === 0x0012).map((a) => unxorAddress(a.value));
    if (!peers.length || peers.some((p) => !p)) return fail(400, 'Bad Request');
    if (peers.some((p) => !turnAllowed(p.address))) return fail(403, 'Forbidden');
    for (const p of peers) alloc.permissions.set(p.address, Date.now() + 300_000);
    ok([]); return true;
  }
  if (method === 9) {
    const numberAttr = stunAttr(msg, 0x000C), number = numberAttr?.length >= 2 ? numberAttr.readUInt16BE(0) : 0, peer = unxorAddress(stunAttr(msg, 0x0012));
    if (!peer || number < 0x4000 || number > 0x7FFE) return fail(400, 'Bad Request');
    if (!turnAllowed(peer.address)) return fail(403, 'Forbidden');
    const key = `${peer.address}:${peer.port}`, bound = alloc.channels.get(number);
    if ((bound && bound.key !== key) || (alloc.channelOf.get(key) ?? number) !== number) return fail(400, 'Bad Request');
    alloc.channels.set(number, { address: peer.address, port: peer.port, key }); alloc.channelOf.set(key, number); alloc.permissions.set(peer.address, Date.now() + 300_000);
    ok([]); return true;
  }
  return true;
}
setInterval(() => { const now = Date.now(); for (const alloc of [...turn.allocations.values()]) { if (alloc.expires < now) turnFree(alloc); else for (const [ip, until] of alloc.permissions) if (until < now) alloc.permissions.delete(ip); } }, 15_000).unref?.();

let stunSocket = null;
async function startBuiltinStun() {
  if (!BUILTIN_STUN) return;
  const socket = dgram.createSocket('udp4');
  socket.on('message', (message, rinfo) => {
    try {
      if (turnHandle(message, rinfo, socket)) return;
      if (message.length < 20) return;
      const type = message.readUInt16BE(0);
      const declaredLength = message.readUInt16BE(2);
      const cookie = message.readUInt32BE(4);
      if (type !== 0x0001 || cookie !== 0x2112A442 || message.length < 20 + declaredLength) return;
      const octets = String(rinfo.address).split('.').map(Number);
      if (octets.length !== 4 || octets.some((x) => !Number.isInteger(x) || x < 0 || x > 255)) return;

      const response = Buffer.alloc(32);
      response.writeUInt16BE(0x0101, 0);
      response.writeUInt16BE(12, 2);
      response.writeUInt32BE(0x2112A442, 4);
      message.copy(response, 8, 8, 20);
      response.writeUInt16BE(0x0020, 20);
      response.writeUInt16BE(8, 22);
      response[24] = 0;
      response[25] = 0x01;
      response.writeUInt16BE((rinfo.port ^ 0x2112) & 0xffff, 26);
      const cookieBytes = [0x21, 0x12, 0xA4, 0x42];
      for (let i = 0; i < 4; i++) response[28 + i] = octets[i] ^ cookieBytes[i];
      socket.send(response, rinfo.port, rinfo.address);
    } catch {}
  });
  await new Promise((resolve, reject) => {
    const firstError = (error) => reject(error);
    socket.once('error', firstError);
    socket.bind(STUN_PORT, STUN_BIND, () => {
      socket.off('error', firstError);
      stunSocket = socket;
      console.log(`Built-in STUN: udp://${STUN_BIND}:${STUN_PORT}`);
      resolve();
    });
  });
  socket.on('error', (error) => console.error(`Built-in STUN error: ${error.message}`));
  socket.unref?.();
}

loadRoomsIndex();

try {
  await startBuiltinStun();
} catch (error) {
  console.error(`VEYNELO cannot start built-in STUN on UDP ${STUN_PORT}: ${error.message}`);
  console.error('Close the program using this UDP port or change STUN_PORT in home.env.');
  process.exit(1);
}

let server;
const certPath = process.env.TLS_CERT;
const keyPath = process.env.TLS_KEY;
if (certPath && keyPath) {
  server = https.createServer({ cert: fs.readFileSync(certPath), key: fs.readFileSync(keyPath) }, handler);
} else {
  server = http.createServer(handler);
}

server.listen(PORT, HOST, () => {
  const scheme = certPath && keyPath ? 'https' : 'http';
  const preview = makeIceServers('startup');
  console.log(`VEYNELO ${VERSION}: ${scheme}://${HOST}:${PORT}`);
  console.log('Mode: P2P mesh. Media does not pass through the signaling server.');
  console.log(`Built-in STUN: ${BUILTIN_STUN ? `enabled on UDP ${STUN_PORT}` : 'disabled'}; TURN fallback: ${hasTurn(preview) ? 'configured' : 'not configured'}`);
  if (BUILTIN_TURN) console.log(`Built-in TURN: enabled on UDP ${STUN_PORT}, relay UDP ports ${TURN_MIN_PORT}-${TURN_MAX_PORT} (open them in the firewall)`);
  console.log(`Max room size: ${MAX_ROOM_SIZE}; server caps: ${MAX_TOTAL_PEERS} peers / ${MAX_ROOMS} rooms`);
});

setInterval(() => {
  const cutoff = Date.now() - PEER_TTL_MS;
  for (const peer of peers.values()) if (peer.lastSeen < cutoff) removePeer(peer.id);
  const now = Date.now();
  for (const [ip, times] of joinRate) {
    const recent = times.filter((t) => now - t < 60_000);
    if (recent.length) joinRate.set(ip, recent); else joinRate.delete(ip);
  }
}, 60_000).unref?.();

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    for (const peer of peers.values()) { try { peer.sse?.end(); } catch {} }
    flushChannels(); for (const res of channels.streams.keys()) { try { res.end(); } catch {} }
    try { stunSocket?.close(); } catch {}
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 1500).unref?.();
  });
}

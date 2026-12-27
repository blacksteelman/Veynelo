// Voice tuning (12.0), pure logic used by app.js:
//  • tuneVoiceSdp      — Opus loss protection (in-band FEC) and silence saving (DTX) for the voice section only;
//  • createAutoLevel   — evens out how loud other people are for you (slowly, within limits, your slider still rules);
//  • panFor            — where a voice sits between left and right for its place on the field;
//  • createLinkWatch   — when to say «плохая связь» and about whom;
//  • linkLine          — one readable line of delay / loss / quality for a person.

// RFC 9143, section 9.1.1. Reusing a payload type within a BUNDLE group
// requires the same codec configuration. Chromium often assigns 111 to
// both microphone and presentation audio. Giving just the first one a
// custom fmtp / packet time makes the browser report a payload collision.
function commonAudioPayload(lines,start,end,pt) {
  const mid=lines.slice(start+1,end).find(s=>s.startsWith('a=mid:'))?.slice(6).trim();
  if(!mid)return false;
  const groups=lines.slice(0,start).filter(s=>/^a=group:BUNDLE\s/i.test(s))
    .map(s=>s.trim().split(/\s+/).slice(1)).filter(g=>g.includes(mid));
  if(!groups.length)return false;
  let match=false,other='',bundleOnly=false,rejected=false;
  const shared=()=>match&&(!rejected||bundleOnly)&&groups.some(g=>g.includes(other));
  for(let i=end;i<lines.length;i++){
    const s=lines[i];
    if(s.startsWith('m=')){
      if(shared())return true;
      const [kind,port,,...types]=s.trim().split(/\s+/);
      match=kind==='m=audio'&&types.includes(pt);
      rejected=port==='0';bundleOnly=false;other='';
    } else if(match){
      if(s.startsWith('a=mid:'))other=s.slice(6).trim();
      if(s==='a=bundle-only')bundleOnly=true;
    }
  }
  return shared();
}

// Only tune a dedicated voice payload. On a shared transport keep the
// native FEC and packetization negotiation, and control the voice budget
// with RTCRtpSender. Never rewrite the presentation track's profile.
export function tuneVoiceSdp(sdp, {fec = true, dtx = false, ptime = 0, maxBitrate = 0, cbr = false} = {}) {
  if (typeof sdp !== 'string' || !sdp.includes('m=audio')) return sdp;
  const eol = sdp.includes('\r\n') ? '\r\n' : '\n', lines = sdp.split(/\r?\n/);
  const start = lines.findIndex(l => l.startsWith('m=audio')); if (start < 0) return sdp;
  let end = lines.findIndex((l, i) => i > start && l.startsWith('m=')); if (end < 0) end = lines.length;
  let map = -1, pt = '';
  for (let i = start; i < end; i++) { const m = /^a=rtpmap:(\d+) opus\/48000/i.exec(lines[i]); if (m) { map = i; pt = m[1]; break; } }
  if (map < 0 || commonAudioPayload(lines,start,end,pt)) return sdp;
  const at = lines.findIndex((l, i) => i > start && i < end && l.startsWith(`a=fmtp:${pt} `));
  const params = new Map();
  if (at >= 0) for (const part of lines[at].slice(`a=fmtp:${pt} `.length).split(';')) { const [k, ...v] = part.trim().split('='); if (k) params.set(k, v.join('=')); }
  params.set('minptime', '10');
  params.set('stereo', '0');
  params.set('sprop-stereo', '0');
  params.set('maxplaybackrate', '48000');
  params.set('useinbandfec', fec ? '1' : '0');
  if (dtx) params.set('usedtx', '1'); else params.delete('usedtx');
  if (Number.isFinite(maxBitrate) && maxBitrate >= 16000) params.set('maxaveragebitrate', String(Math.round(maxBitrate)));
  if (cbr) params.set('cbr', '1'); else params.delete('cbr');
  const fmtpIdx = at >= 0 ? at : map + 1;
  const line = `a=fmtp:${pt} ` + [...params].map(([k, v]) => (v === '' ? k : `${k}=${v}`)).join(';');
  if (at >= 0) lines[at] = line; else lines.splice(fmtpIdx, 0, line);
  if (ptime === 10 || ptime === 20) {
    end = lines.findIndex((l, i) => i > start && l.startsWith('m=')); if (end < 0) end = lines.length;
    const ptimeIdx = lines.findIndex((l, i) => i > start && i < end && l.startsWith('a=ptime:'));
    if (ptimeIdx >= 0) lines[ptimeIdx] = `a=ptime:${ptime}`;
    else lines.splice(fmtpIdx + 1, 0, `a=ptime:${ptime}`);
    end = lines.findIndex((l, i) => i > start && l.startsWith('m=')); if (end < 0) end = lines.length;
    const maxpIdx = lines.findIndex((l, i) => i > start && i < end && l.startsWith('a=maxptime:'));
    if (maxpIdx >= 0) lines[maxpIdx] = 'a=maxptime:40';
    else lines.splice(Math.min(end, (ptimeIdx >= 0 ? ptimeIdx : fmtpIdx + 1) + 1), 0, 'a=maxptime:40');
  }
  return lines.join(eol);
}

export const LATENCY_MODES = ['low', 'balanced', 'stable'];
export const CONNECTION_MODES = ['auto', 'direct-prefer', 'relay'];
export function targetPlayoutMs({mode = 'low', quality = 'good', jitterMs = 0, lossPct = 0} = {}) {
  if (mode === 'stable') return (quality === 'poor' || lossPct >= 3 || jitterMs >= 40) ? 160 : (quality === 'fair' || lossPct >= 1.5 || jitterMs >= 25) ? 120 : 80;
  if (mode === 'balanced') return (quality === 'poor' || lossPct >= 3 || jitterMs >= 40) ? 100 : (quality === 'fair' || lossPct >= 1.5 || jitterMs >= 22) ? 60 : 35;
  return (quality === 'poor' || lossPct >= 3 || jitterMs >= 40) ? 70 : (quality === 'fair' || lossPct >= 1.2 || jitterMs >= 20) ? 40 : 20;
}
export function applyReceiverLatency(receiver, targetMs) {
  const ms = Math.max(20, Math.min(250, Number(targetMs) || 20));
  if (!receiver) return ms;
  if ('jitterBufferTarget' in receiver) { try { receiver.jitterBufferTarget = ms; } catch {} }
  else if ('playoutDelayHint' in receiver) { try { receiver.playoutDelayHint = ms / 1000; } catch {} }
  return ms;
}

export const LEVEL_TARGET = .09, LEVEL_MIN = .6, LEVEL_MAX = 2.2;
// sample(id, {rms, speaking, now}) → the gain to apply (1 = untouched). Learns only while the person speaks; turns
// down within a second, turns up over several, never jumps.
export function createAutoLevel({target = LEVEL_TARGET, min = LEVEL_MIN, max = LEVEL_MAX} = {}) {
  const peers = new Map();
  return {
    sample(id, {rms = 0, speaking = false, now = 0} = {}) {
      const s = peers.get(id) || {avg: 0, gain: 1, at: now, heard: 0};
      const dt = Math.min(500, Math.max(0, now - s.at)); s.at = now;
      if (speaking && rms > .004 && dt > 0) {
        s.heard += dt;
        s.avg = s.avg ? s.avg + (rms - s.avg) * (1 - Math.exp(-dt / 1200)) : rms;
        if (s.heard >= 800) { const want = Math.max(min, Math.min(max, target / s.avg)); s.gain += (want - s.gain) * (1 - Math.exp(-dt / (want < s.gain ? 900 : 3500))); }
      }
      peers.set(id, s); return s.gain;
    },
    gain: id => peers.get(id)?.gain ?? 1,
    forget: id => peers.delete(id),
    reset: () => peers.clear(),
  };
}
// Your own slider multiplied by the automatic gain; a person you turned to 0 stays silent.
export function effectiveVolume(percent, gain = 1, enabled = true) {
  const p = Math.max(0, Math.min(200, Number(percent) || 0));
  if (!enabled || p === 0) return p;
  return Math.max(1, Math.min(200, Math.round(p * (Number(gain) || 1))));
}
// −0.7 … 0.7: never fully into one ear, so a voice at the edge is still comfortable in headphones.
export function panFor(dx, halfWidth, strength = .7) {
  if (!Number.isFinite(dx) || !Number.isFinite(halfWidth) || halfWidth <= 0) return 0;
  return Math.round(Math.max(-1, Math.min(1, dx / halfWidth)) * strength * 100) / 100;
}

// update(now, [{id, quality}]) → [{kind: 'self'} | {kind: 'peer', id}] to announce now.
// A person is "bad" after three poor checks in a row. If most of the people are bad at once, it is your own link.
export function createLinkWatch({need = 3, cooldown = 120000} = {}) {
  const streak = new Map(), told = new Map();
  return {
    update(now, links = []) {
      const live = new Set(links.map(l => l.id));
      for (const id of [...streak.keys()]) if (!live.has(id)) { streak.delete(id); told.delete(id); }
      for (const l of links) streak.set(l.id, l.quality === 'poor' ? (streak.get(l.id) || 0) + 1 : 0);
      const bad = links.filter(l => (streak.get(l.id) || 0) >= need).map(l => l.id);
      if (!bad.length) return [];
      const fresh = key => now - (told.get(key) ?? -Infinity) >= cooldown;
      if (links.length >= 2 && bad.length >= 2 && bad.length / links.length >= .6) {
        if (!fresh('self')) return [];
        told.set('self', now); for (const id of bad) told.set(id, now);
        return [{kind: 'self'}];
      }
      const out = [];
      for (const id of bad) if (fresh(id)) { told.set(id, now); out.push({kind: 'peer', id}); }
      return out;
    },
    streak: id => streak.get(id) || 0,
  };
}
const QUALITY_WORD = {good: 'хорошая', fair: 'средняя', poor: 'плохая', checking: 'проверяется'};
export function linkLine(link) {
  if (!link) return '';
  const rtt = Math.max(link.rttMs ?? 0, link.remoteRttMs ?? 0), loss = Math.max(link.lossPct ?? 0, link.remoteLossPct ?? 0);
  const jitter = Math.max(link.jitterMs ?? 0, link.remoteJitterMs ?? 0);
  const parts = [];
  if (Number.isFinite(link.rttMs) || Number.isFinite(link.remoteRttMs)) parts.push(`задержка ${rtt} мс`);
  if (Number.isFinite(link.jitterMs) || Number.isFinite(link.remoteJitterMs)) parts.push(`джиттер ${jitter} мс`);
  if (Number.isFinite(link.jitterBufferMs) && link.jitterBufferMs > 0) parts.push(`буфер ${link.jitterBufferMs} мс`);
  if (link.lossPct != null || link.remoteLossPct != null) parts.push(`потери ${String(Math.round(loss * 10) / 10).replace('.', ',')} %`);
  if (Number.isFinite(link.txKbps) || Number.isFinite(link.rxKbps)) parts.push(`${link.txKbps ?? '—'}/${link.rxKbps ?? '—'} Кбит/с`);
  if (link.concealedPct > 0) parts.push(`маскировка ${String(link.concealedPct).replace('.', ',')} %`);
  if (link.codec) parts.push(link.codec);
  if (link.pathTypes && link.protocol) parts.push(`${link.pathTypes} (${String(link.protocol).toUpperCase()})`);
  parts.push(`связь ${QUALITY_WORD[link.quality] || QUALITY_WORD.checking}`);
  if (link.route === 'turn') parts.push('через резервный сервер');
  return parts.join(' · ');
}

// 13.0: «только слушать». The server says who may speak (canSpeak); the voice goes from person to person, so the
// server cannot cut it itself — every listener does: a person without the word is not played, whatever their app sends.
export function allowedPercent(percent, {canSpeak = true, owner = false} = {}) { return canSpeak === false && !owner ? 0 : percent; }

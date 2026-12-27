import {targetPlayoutMs} from '../voice-tune.js';

// An audio presentation and a microphone may have identical codecs. Select by
// transceiver and MID, never by the order in which Chrome returns RTP reports.
export function speechOf(pc) {
  return pc.getTransceivers().find(t => !t.stopped && t.receiver?.track.kind === 'audio');
}
const valid = Number.isFinite;
const ms = value => valid(value) ? Math.round(value * 1000) : null;
const ratio = (x,n) => valid(x) && n > 0 ? Math.min(100,Math.round(x/n*1000)/10) : null;
function cursor(r,tx) {
  if (!r) return null;
  return {time:r.timestamp,ssrc:r.ssrc,id:r.id,bytes:tx?r.bytesSent:r.bytesReceived,
    packets:tx?r.packetsSent:r.packetsReceived,lost:r.packetsLost,emitted:r.jitterBufferEmittedCount,
    delay:r.jitterBufferDelay,samples:r.totalSamplesReceived,concealed:r.concealedSamples,
    silent:r.silentConcealedSamples,events:r.concealmentEvents};
}
function deltas(previous,current) {
  if (!current || !previous || previous.id !== current.id || previous.ssrc !== current.ssrc) return {};
  const time = current.time - previous.time;
  // Wake-up, repeated reads of a cached report and media restarts are NOT stalls.
  if (!(time > 0 && time <= 30000)) return {};
  const result = {time};
  for (const key of ['bytes','packets','lost','emitted','delay','samples','concealed','silent','events']) {
    const diff = current[key] - previous[key];
    if (valid(diff) && diff >= 0) result[key] = diff;
  }
  return result;
}

export function readSpeech(report,speech,previous) {
  let tx,rx;
  const mid = speech?.mid;
  if (mid == null) return null;
  for (const r of report.values()) {
    if (r.kind !== 'audio'||r.isRemote||r.mid !== mid) continue;
    if (r.type === 'inbound-rtp' && (!rx || r.timestamp > rx.timestamp)) rx = r;
    if (r.type === 'outbound-rtp' && (!tx || r.timestamp > tx.timestamp)) tx = r;
  }
  if (!rx && !tx) return null;
  const next = {rx:cursor(rx,false),tx:cursor(tx,true)};
  const out = deltas(previous?.tx,next.tx), incoming = deltas(previous?.rx,next.rx);
  if (!incoming.time && !out.time && previous && (next.rx?.time ?? 0) === (previous.rx?.time ?? 0) &&
    (next.tx?.time ?? 0) === (previous.tx?.time ?? 0)) return null;
  const remote = tx && (report.get(tx.remoteId) || [...report.values()].find(r =>
    r.type === 'remote-inbound-rtp' && r.localId === tx.id));
  const codec = report.get(tx?.codecId) || report.get(rx?.codecId);
  const sending = Number.isFinite(out.bytes), receiving = Number.isFinite(incoming.bytes);
  const lossPct = ratio(incoming.lost, incoming.lost + incoming.packets);
  const concealed = valid(incoming.concealed) && valid(incoming.silent)
    ? ratio(Math.max(0,incoming.concealed-incoming.silent), incoming.samples) : null;
  return {cursor:next,txDelta:out,rxDelta:incoming,metrics:{
    codec:codec?.mimeType?.split('/').pop().toLowerCase() || '',
    txKbps:sending ? Math.round(out.bytes*8/out.time) : null,
    rxKbps:receiving ? Math.round(incoming.bytes*8/incoming.time) : null,
    txFlowing:sending ? out.bytes > 0 : null,
    rxFlowing:receiving ? incoming.bytes > 0 : null,
    lossPct,remoteLossPct:valid(remote?.fractionLost)?ratio(Math.max(0,remote.fractionLost),1):null,
    jitterMs:ms(rx?.jitter),remoteJitterMs:ms(remote?.jitter),
    remoteRttMs:ms(remote?.roundTripTime),
    jitterBufferMs:incoming.emitted > 0 ? ms(incoming.delay/incoming.emitted) : null,
    concealedPct:concealed,concealmentEvents:incoming.events ?? null,
    inbandFec:codec?.sdpFmtpLine ? /(?:^|;)\s*useinbandfec=1(?:;|$)/.test(codec.sdpFmtpLine) : null
  }};
}

// Accelerate on impairments, shorten the receiver queue cautiously. Sender-side
// packet loss cannot be fixed by inflating *our* receiver's jitter buffer.
// The browser's own jitter buffer, FEC and PLC stay in control.
export function nextPlayout(link,mode,at) {
  const jitterMs = link.jitterMs ?? 0;
  const lossPct = Math.max(link.lossPct ?? 0,link.concealedPct ?? 0);
  const target = targetPlayoutMs({mode,jitterMs,lossPct});
  const current = link.appliedPlayoutMs;
  if (!current || link.playoutMode !== mode || target >= current) {
    link.playoutMode = mode;
    link.calmSince = null;
    return target;
  }
  if (link.jitterMs == null || !link.rxFlowing) return current;
  link.calmSince ??= at;
  return at-link.calmSince >= 6500 ? target : current;
}

// Require active audio and real, contiguous counter intervals, not a fixed
// number of calls. DTX, mute, listen-only and a sleeping tab are legitimate.
export function stalledSpeech(link,frame,{sending,receiving,connected}) {
  const accumulate = (duration,active,flow,elapsed) =>
    connected && active && flow === false && elapsed >= 450 && elapsed <= 15000 ?
      (duration || 0)+elapsed : 0;
  link.txStill = accumulate(link.txStill,sending,frame.metrics.txFlowing,frame.txDelta.time);
  link.rxStill = accumulate(link.rxStill,receiving,frame.metrics.rxFlowing,frame.rxDelta.time);
  if (link.txStill >= 9500) return 'outboundStalls';
  if (link.rxStill >= 9500) return 'mediaStalls';
  return '';
}

// Per-recipient cap in automatic mode. Never reconfigure the presentation audio
// sender just because a microphone is missing. Serialise get/setParameters pairs.
export function budgetSpeech(link,ceiling,automatic) {
  if (!automatic) return ceiling;
  const {remoteJitterMs=0,remoteLossPct=0,remoteRttMs=0} = link;
  if (remoteLossPct >= 8 || remoteJitterMs >= 60 || remoteRttMs >= 350) return Math.min(ceiling,32000);
  if (remoteLossPct >= 3 || remoteJitterMs >= 32 || remoteRttMs >= 180) return Math.min(ceiling,48000);
  return ceiling;
}

const jobs = new WeakMap();
export async function programSpeech(sender,bitrate,dtx=false) {
  if (!sender?.getParameters || !sender?.setParameters) return false;
  const pending = jobs.get(sender);
  if (pending) {
    pending.requested = {bitrate,dtx};
    return pending.promise;
  }
  const current = {requested:{bitrate,dtx}};
  jobs.set(sender,current);
  current.promise = (async()=>{
    let ok = false;
    while (current.requested) {
      const {bitrate:rate,dtx:wantDtx} = current.requested;
      current.requested = 0;
      try {
        const p = sender.getParameters();
        const e = p.encodings?.[0];
        if (!e) return false;
        // DTX on an encoding is optional. Do not claim it or create a JS
        // expando when a particular WebView does not expose the option.
        const value=wantDtx?'enabled':'disabled';
        const changeDtx='dtx' in e && e.dtx!==value;
        if (e.maxBitrate===rate&&e.priority==='high'&&!changeDtx) {ok=true;continue;}
        const apply=params=>{
          const encoding=params.encodings[0];
          encoding.maxBitrate=rate;
          encoding.priority='high';
          if('networkPriority' in encoding)encoding.networkPriority='high';
          return sender.setParameters(params);
        };
        if(changeDtx){
          try {e.dtx=value;await apply(p);}
          catch{await apply(sender.getParameters());}
        } else await apply(p);
        ok = true;
      } catch { ok = false; } // Old WebView2: negotiated Opus defaults remain valid.
    }
    return ok;
  })().finally(()=>jobs.delete(sender));
  return current.promise;
}

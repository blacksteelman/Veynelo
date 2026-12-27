// One in-flight read per peer for voice, video and diagnostics. Do not retain a
// report (contains ICE addresses) beyond a very short sampling window.
const inflight = new WeakMap();
export function samplePeer(pc, windowMs = 440) {
  const current = inflight.get(pc);
  if (current && (current.busy || performance.now() - current.time < windowMs)) return current.report;
  const pending = {busy:true};
  pending.report = pc.getStats().finally(() => {
    pending.time = performance.now();
    pending.busy = false;
    setTimeout(() => { if (inflight.get(pc) === pending) inflight.delete(pc); }, windowMs);
  });
  inflight.set(pc,pending);
  return pending.report;
}

export function selectedPair(report) {
  let fallback;
  for (const entry of report.values()) {
    if (entry.type === 'transport' && entry.selectedCandidatePairId) {
      const selected = report.get(entry.selectedCandidatePairId);
      if (selected) return selected;
    }
    if (entry.type === 'candidate-pair' && entry.state === 'succeeded' && entry.nominated) fallback = entry;
  }
  return fallback;
}

const numeric = value => Number.isFinite(value) ? value : null;
const milliseconds = seconds => Number.isFinite(seconds) ? +(seconds*1000).toFixed(2) : null;
const delta = (current,previous) =>
  Number.isFinite(current) && Number.isFinite(previous) && current >= previous ? current - previous : null;
const perFrame = (amount,frames) => amount !== null && frames > 0 ? milliseconds(amount / frames) : null;

export function readVideo(report, outgoing, previous) {
  const direction = outgoing ? 'outbound-rtp' : 'inbound-rtp';
  let rtp;
  for (const stat of report.values()) {
    if (stat.type !== direction || stat.kind !== 'video' || stat.isRemote) continue;
    if (!rtp || stat.timestamp > rtp.timestamp || (stat.bytesSent || stat.bytesReceived) > (rtp.bytesSent || rtp.bytesReceived)) rtp = stat;
  }
  if (!rtp) return null;
  const remote = report.get(rtp.remoteId);
  const pair = selectedPair(report);
  const source = report.get(rtp.mediaSourceId);
  const now = {
    id:rtp.id, stamp:rtp.timestamp, ssrc:rtp.ssrc, codecId:rtp.codecId,
    frames:outgoing ? rtp.framesEncoded : rtp.framesDecoded,
    bytes:outgoing ? rtp.bytesSent : rtp.bytesReceived,
    packets:outgoing ? rtp.packetsSent : rtp.packetsReceived,
    lost:outgoing ? remote?.packetsLost : rtp.packetsLost,
    codecTime:outgoing ? rtp.totalEncodeTime : rtp.totalDecodeTime,
    dropped:rtp.framesDropped,source:source?.frames,
    buffer:rtp.jitterBufferDelay,emitted:rtp.jitterBufferEmittedCount,
  };
  const consistent = previous && now.id === previous.id && now.ssrc === previous.ssrc &&
    now.codecId === previous.codecId && now.stamp > previous.stamp && now.stamp-previous.stamp < 20000;
  const elapsed = consistent ? (now.stamp-previous.stamp)/1000 : null;
  const diff = key => consistent ? delta(now[key],previous[key]) : null;
  const frames = diff('frames'), lost = diff('lost'), packets = diff('packets'), bytes = diff('bytes');
  const total = packets === null || lost === null ? 0 : packets + (outgoing ? 0 : lost);
  const stats = {
    direction:outgoing ? 'send' : 'receive',
    width:numeric(rtp.frameWidth), height:numeric(rtp.frameHeight),
    fps:frames === null ? numeric(rtp.framesPerSecond) : +(frames / elapsed).toFixed(1),
    kbps:bytes === null ? null : Math.round(bytes * 8 / (elapsed * 1000)),
    packets, lost, lossPct:total > 0 ? +Math.min(100,100*lost/total).toFixed(2) : null,
    rttMs:milliseconds(outgoing && Number.isFinite(remote?.roundTripTime) ? remote.roundTripTime : pair?.currentRoundTripTime),
    jitterMs:milliseconds(outgoing ? remote?.jitter : rtp.jitter),
    bufferMs:perFrame(diff('buffer'),diff('emitted')), codecMs:perFrame(diff('codecTime'),frames),
    dropped:diff('dropped'), totalDropped:numeric(now.dropped),
    freezes:numeric(rtp.freezeCount),frozenMs:milliseconds(rtp.totalFreezesDuration),
    targetKbps:Number.isFinite(rtp.targetBitrate) ? Math.round(rtp.targetBitrate/1000) : null,
    availableKbps:Number.isFinite(pair?.availableOutgoingBitrate) ? Math.round(pair.availableOutgoingBitrate/1000) : null,
    codec:report.get(rtp.codecId)?.mimeType?.split('/').at(-1) || '',
    powerEfficient:(outgoing ? rtp.powerEfficientEncoder : rtp.powerEfficientDecoder) ?? null,
    implementation:(outgoing ? rtp.encoderImplementation : rtp.decoderImplementation) || '',
    limit:rtp.qualityLimitationReason || '', seconds:elapsed, frames,
    inputFps:numeric(source?.framesPerSecond), inputFrames:diff('source')
  };
  // Only stats (never the internal key or report) can be exposed to UI.
  return {cursor:now,stats};
}

// Sample an actual presented frame. requestVideoFrameCallback is armed just once
// per visible sampling interval, not on every frame of every stream.
const pendingFrame = new WeakMap();
export function playerDelay(video) {
  if (!video?.requestVideoFrameCallback || video.paused) return null;
  const old = pendingFrame.get(video);
  if (old?.waiting && old.stream===video.srcObject) return null;
  if (old?.waiting) cancelFrame(video);
  const stream = video.srcObject;
  const current = {waiting:true,stream,ms:null};
  pendingFrame.set(video,current);
  current.id = video.requestVideoFrameCallback((now,meta) => {
    current.waiting = false;
    if (stream !== video.srcObject || !Number.isFinite(meta.captureTime) || meta.captureTime <= 0) return;
    const elapsed = meta.presentationTime - meta.captureTime;
    if (Number.isFinite(elapsed) && elapsed >= 0) current.ms = +elapsed.toFixed(1);
  });
  return old?.stream === stream ? old.ms : null;
}
export function cancelFrame(video) {
  const frame = pendingFrame.get(video);
  if (frame?.waiting) video.cancelVideoFrameCallback?.(frame.id);
  pendingFrame.delete(video);
}

import {cameraBitrate} from './camera.js';
// Congestion is local to each RTCPeerConnection. A viewer on Wi-Fi must not
// reduce the capture resolution for the room. The browser still drives GCC/RTX.
// Ordinary pressure uses a slow ladder. A verified collapse takes a faster path.
const clamp = (n,low,high) => Math.min(high,Math.max(low,n));
const ratios = [1,.72,.48,.30,.18,.11];
const scale = [1,1,1.33,1.5,2,3];
export function createBudget() {
  return {level:0,slow:0,clear:0,since:10,reason:'',stall:0,codecOverride:'',emergency:0,critical:0};
}

export function updateBudget(budget, stats, ceilings) {
  const sample = stats.seconds;
  if (!(sample>0) || sample > 6 || !Number.isFinite(stats.frames)) {
    // A paused window or SSRC reset breaks a sequence of consecutive samples.
    budget.clear=budget.critical=budget.slow=budget.stall=0;
    return false;
  }
  const s = Math.min(3,sample);
  const loss = stats.lossPct;
  const available=stats.availableKbps*1000;
  const motion=stats.frames>0 && Math.max(stats.frames,stats.inputFrames||0)>2*sample;
  const idle=!stats.frames&&!stats.inputFrames;
  const severe = loss >= 7 && stats.packets > 20;
  const constrained = (loss >= 2.5 && stats.packets > 15) ||
    (stats.limit === 'bandwidth' && stats.availableKbps > 0 && stats.availableKbps * 1000 < ceilings.bitrate * .86);
  const queued = stats.rttMs >= 280 && stats.limit === 'bandwidth';
  const congested = !idle && (constrained || queued);
  const critical=congested && ((stats.packets>20 && loss>=12) ||
    (queued && available>0 && available<ceilings.bitrate*.7));
  budget.critical=critical?budget.critical+s:0;
  budget.slow = congested ? budget.slow + s : Math.max(0,budget.slow - s*1.3);
  budget.clear = !congested && stats.frames > 0 && stats.limit !== 'cpu' &&
    (stats.rttMs === null || stats.rttMs < 250) && (loss === null || loss < .8)
    ? budget.clear + s : 0;
  budget.since += s;
  // Static slides, minimized sources and pause are not encoder stalls.
  budget.stall = stats.frames === 0 && stats.inputFrames > 0 && stats.limit !== 'bandwidth'
    ? budget.stall + s : 0;
  if (budget.stall >= 5 && !budget.codecOverride && stats.codec && stats.codec !== 'H264') {
    budget.codecOverride = 'H264';
    budget.stall = 0;
    return true;
  }
  // A lone loss report or a busy encoder cannot trigger this. Require a
  // moving source, a burst of measured loss, a growing queue and a low GCC
  // estimate together. This is per receiver, never a global capture change.
  const collapsed=!budget.emergency && budget.level<3 && budget.since>=5 && motion &&
    sample>=.7 && stats.limit!=='cpu' && stats.packets>25 && loss>=15 &&
    stats.rttMs>=235 && available>0 && available<ceilings.bitrate*.4;
  // The first estimate during queue overflow can be below the sustained
  // rate. Keep room for GCC to probe. This is a floor on the temporary
  // ceiling only, never a forced minimum or a change to the capture.
  const recovered=budget.clear>=7 && stats.rttMs<220 && available>=budget.emergency*.82;
  const fastRecovery=budget.clear>=4 && stats.rttMs<90 && available>=budget.emergency*.6;
  if(collapsed){
    budget.level=3;
    budget.reason='loss';
    // Round once into a fixed band to avoid repeated parameter changes.
    // GCC still has authority to send less, voice retains higher priority.
    budget.emergency=clamp(Math.round(available*1.05/75000)*75000,675000,3600000);
  }else if(budget.emergency && budget.since>=7 && (recovered||fastRecovery) &&
      Number.isFinite(loss) && Number.isFinite(stats.rttMs)){
    // Recover the requested size before removing the last bitrate cap.
    budget.emergency=0;
    budget.level=1;
  }else if(budget.since>=5 && budget.level<ratios.length-1 &&
      (budget.emergency ? budget.critical>=5 : budget.slow>=4 || (severe&&budget.slow>=2))){
    budget.level++;
    budget.reason = severe || loss >= 2.5 ? 'loss' : queued ? 'delay' : 'bandwidth';
  }else if(budget.level && budget.clear>=16 && budget.since>=16){
    if(--budget.level<3)budget.emergency=0;
    if(budget.level===0)budget.reason='';
  } else return false;
  budget.since = budget.slow = budget.clear = budget.critical = 0;
  return true;
}

export function videoCeilings(profile, budget, economy = false, source = {}, program = false) {
  const step = clamp(budget?.level || 0,0,ratios.length-1);
  const smooth = profile.priority === 'motion';
  const cap=step>=3&&budget?.emergency?budget.emergency*[1,.72,.52][step-3]:0;
  const sourceHeight = Number(source?.height) || profile.height;
  const sourceWidth = Number(source?.width) || profile.width;
  const base = Math.max(1,sourceHeight / profile.height,sourceWidth / profile.width);
  // A detail preset favours a 540p intermediate raster for 720p text.
  // A 2/3 reduction erased narrow strokes in the line-pair tests. Motion
  // instead prioritizes cadence, with the same bitrate limit.
  // Only a separately negotiated, active program stream competes for
  // this extra bandwidth. The microphone and other viewers are untouched.
  const detailThreshold=program && profile.source!=='camera'?1600000:950000;
  const target=cap<500000?360:cap<detailThreshold?(smooth?480:540):cap<2000000?720:1080;
  const quality=cap ? Math.min(sourceHeight,sourceWidth)/(base*target) : scale[step];
  const requestedScale=Math.max(quality,economy?2:1);
  const factor = Math.min(Math.max(1, Math.min(sourceHeight,sourceWidth)/180),base*requestedScale);
  const rate=profile.source==='camera'
    ? Math.min(profile.bitrate,cameraBitrate(Math.min(sourceHeight,sourceWidth),
      Number(source.frameRate)||profile.fps,profile.priority))
    : profile.bitrate;
  const fps = [120,60,smooth ? 60 : 30,30,smooth ? 30 : 20,15][step];
  return {
    bitrate:Math.round(Math.max(175000,Math.min(cap||Infinity,rate * Math.min(economy ? 1/3 : 1,ratios[step])))),
    fps:Math.min(profile.fps,economy ? 30 : 120,fps),
    scale:Math.max(1,Math.round(factor*1000)/1000),
    degradationPreference: smooth ? 'maintain-framerate' : 'maintain-resolution'
  };
}

export function programActive(sender) {
  const t=sender?.track;
  return t?.kind==='audio' && t.readyState==='live' && t.enabled && !t.muted;
}

export async function commitProgram(sender, audio, budget) {
  if(!sender)return;
  if(sender.track!==audio)await sender.replaceTrack(audio);
  if(!audio || sender.track!==audio || audio.readyState!=='live')return;
  // The browser may only expose an encoding after negotiation. Retry at
  // the next budget/source transition, without reattaching a live track.
  try {
    const params=sender.getParameters(), encoding=params.encodings?.[0];
    const cap=budget?.emergency && programActive(sender)?64_000:128_000;
    if(encoding && encoding.maxBitrate!==cap){
      encoding.maxBitrate=cap;
      await sender.setParameters(params);
    }
  } catch {} // Negotiated defaults keep working on older WebView2 versions.
}

export function chooseVideoCodec(params, choice, preferences, override) {
  const codecs=params.codecs || [];
  const byName = name => codecs.find(c => c.mimeType?.toUpperCase() === 'VIDEO/'+name);
  if (override) return byName(override) || byName('VP8') || byName('VP9');
  return (choice !== 'auto' && byName(choice)) || preferences.map(byName).find(Boolean);
}

export async function commitSender(sender, caps, codec) {
  // Read fresh transaction IDs after *each* rejected attempt. Some WebView2
  // versions support bitrate but reject per-encoding codec or network priority.
  let last;
  for (const mode of ['full','portable','bitrate']) {
    const params=sender.getParameters();
    if (!params.encodings?.length) return 'pending';
    const encoding=params.encodings[0];
    encoding.maxBitrate=caps.bitrate;
    if (mode !== 'bitrate') {
      encoding.maxFramerate=caps.fps;
      encoding.scaleResolutionDownBy=caps.scale;
      params.degradationPreference=caps.degradationPreference;
    }
    if (mode === 'full') {
      // Voice has priority in a congested bundle.
      encoding.priority='medium';
      encoding.networkPriority='medium';
      if (codec) encoding.codec=codec;
      else delete encoding.codec;
    }
    try { await sender.setParameters(params); return mode; }
    catch (error) {
      last = error;
      if (error?.name === 'InvalidStateError') break;
    }
  }
  throw last;
}

const perLink = new WeakMap();
export function serializeVideo(link, action) {
  const previous = perLink.get(link) || Promise.resolve();
  const work = previous.catch(()=>{}).then(action);
  perLink.set(link,work);
  const clear = () => { if (perLink.get(link) === work) perLink.delete(link); };
  work.then(clear,clear);
  return work;
}

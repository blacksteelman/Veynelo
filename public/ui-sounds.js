// VEYNELO sound design. One engine for interface cues and the soundboard.
// Interface cues: soft "wooden" tones (sine + a quiet, fast-decaying 4th partial,
// like a marimba), 10–15 ms attack, 180–500 ms exponential decay, gentle
// low-pass. Every event has its own small motif; all sit at the same loudness.
// Soundboard: every clip (built-in or uploaded) is loudness-normalised from its
// own audio, trimmed with a fade instead of a hard cut, passed through a
// limiter, and ducked while someone speaks so it never covers a voice.
const N=(f,t,d,g=1)=>({f,t,d,g});
export const UI_SOUNDS=Object.freeze({
  connected:{notes:[N(587,0,.36),N(740,.09,.36),N(880,.18,.52)],level:.9},
  // 15.0: the signals of people and messages are "bars of sound", like the mark: two to six short, clear strokes on one
  // five-note scale (D E F♯ A B). Up — somebody or something arrives; down — leaves; the same pair turned over for the microphone.
  start:{notes:[N(880,0,.12,.8),N(740,.06,.12,.7),N(587,.12,.16,.8),N(587,.2,.12,.6),N(740,.26,.14,.7),N(1175,.32,.5,.8)],level:.55,bar:true},   // the six bars of the mark: down and up, a «V»
  disconnected:{notes:[N(440,0,.4),N(330,.13,.6)],level:.8,dark:true},
  join:{notes:[N(587,0,.16),N(880,.07,.18),N(1175,.14,.34)],level:.6,bar:true},
  leave:{notes:[N(1175,0,.14),N(880,.07,.16),N(587,.14,.36)],level:.5,dark:true,bar:true},
  message:{notes:[N(880,0,.12),N(988,.06,.26,.8)],level:.5,bar:true},
  mute:{notes:[N(440,0,.1),N(294,.06,.24)],level:.62,dark:true,bar:true},
  unmute:{notes:[N(294,0,.1),N(440,.06,.22)],level:.58,bar:true},
  deafen:{notes:[N(392,0,.22),N(262,.07,.34)],level:.75,dark:true},
  undeafen:{notes:[N(262,0,.18),N(392,.07,.3)],level:.7},
  'ptt-on':{notes:[N(740,0,.1)],level:.45},
  'ptt-off':{notes:[N(554,0,.12)],level:.4,dark:true},
  'detent-low':{notes:[N(392,0,.08)],level:.35,dark:true},
  'detent-mid':{notes:[N(784,0,.07)],level:.35},
  'detent-high':{notes:[N(1175,0,.07)],level:.3},
  reaction:{notes:[N(1175,0,.18),N(1568,.05,.26)],level:.42},
  greet:{notes:[N(523,0,.3),N(659,.07,.3),N(784,.14,.46)],level:.7},
  hand:{notes:[N(740,0,.14),N(1175,.09,.3)],level:.5,bar:true},
  status:{notes:[N(587,0,.16),N(698,.05,.24)],level:.45},
  mention:{notes:[N(880,0,.1),N(988,.055,.1),N(1319,.11,.34)],level:.58,bar:true},
  'game-win':{notes:[N(587,0,.12),N(740,.08,.12),N(880,.16,.14),N(1175,.25,.42)],level:.6,bar:true}   // the wheel of choice has stopped
});
// the voice of a "bar": the tone, a soft octave and a trace of the fifth above it — clearer and shorter than the wooden cues
const WOOD=[[1,1,1],[4.02,.16,.35],[2,.08,.6]],BAR=[[1,1,1],[2,.2,.5],[3,.05,.3]];
// A small, dark room: short decaying stereo noise used as a convolution impulse (built once per context).
const ROOMS=new WeakMap();
function roomImpulse(ctx){
  let ir=ROOMS.get(ctx);if(ir)return ir;
  const seconds=.55,len=Math.round(ctx.sampleRate*seconds);ir=ctx.createBuffer(2,len,ctx.sampleRate);
  for(let c=0;c<2;c++){const d=ir.getChannelData(c);let lp=0;for(let i=0;i<len;i++){lp=lp*.6+(Math.random()*2-1)*.4;d[i]=lp*Math.pow(1-i/len,3.2);}}
  ROOMS.set(ctx,ir);return ir;
}
// Tone engine: returns the total duration in seconds.
export function playCue(ctx,destination,kind,volume=1){
  const pattern=UI_SOUNDS[kind];if(!pattern||!ctx)return 0;
  const now=ctx.currentTime+.012,out=ctx.createGain(),tone=ctx.createBiquadFilter();
  out.gain.value=Math.max(0,Math.min(1,volume))*(pattern.level??.7)*.24;
  tone.type='lowpass';tone.frequency.value=pattern.dark?1900:3800;tone.Q.value=.4;
  out.connect(tone);tone.connect(destination);
  // A touch of room (12 %) softens the attack and makes cues feel less "digital".
  const room=ctx.createConvolver(),wet=ctx.createGain();room.buffer=roomImpulse(ctx);wet.gain.value=.12;tone.connect(room);room.connect(wet);wet.connect(destination);
  let end=0;
  for(const note of pattern.notes){
    const start=now+note.t,stop=start+note.d;end=Math.max(end,note.t+note.d);
    for(const [mul,share,decay] of pattern.bar?BAR:WOOD){
      const osc=ctx.createOscillator(),gain=ctx.createGain();osc.type='sine';
      osc.frequency.setValueAtTime(note.f*mul,start);
      if(pattern.bend)osc.frequency.exponentialRampToValueAtTime(note.f*mul*pattern.bend,start+note.d);
      const peak=Math.max(.0002,note.g*share),tail=start+Math.max(.04,note.d*decay);
      gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(peak,start+.012);gain.gain.exponentialRampToValueAtTime(.0001,tail);
      osc.connect(gain);gain.connect(out);osc.start(start);osc.stop(tail+.02);
    }
  }
  if(!(typeof OfflineAudioContext!=='undefined'&&ctx instanceof OfflineAudioContext))setTimeout(()=>{try{out.disconnect();tone.disconnect();room.disconnect();wet.disconnect();}catch{}},Math.ceil((end+.7)*1000));
  return end;
}
// Loudness of the part that will actually be played.
export function clipGain(buffer,maxSeconds=3.2,targetDb=-23,ceilingDb=-3){
  const frames=Math.min(buffer.length,Math.floor(buffer.sampleRate*maxSeconds));let sum=0,peak=0,n=0;
  for(let c=0;c<buffer.numberOfChannels;c++){const d=buffer.getChannelData(c);for(let i=0;i<frames;i++){const v=d[i];sum+=v*v;n++;const a=v<0?-v:v;if(a>peak)peak=a;}}
  const rms=Math.sqrt(sum/Math.max(1,n));if(!(rms>0))return 1;
  const toTarget=10**((targetDb-20*Math.log10(rms))/20),toCeiling=10**((ceilingDb-20*Math.log10(Math.max(peak,1e-6)))/20);
  return Math.min(toTarget,toCeiling,8);
}
// A shared soundboard bus: gain → limiter → destination.
export function createSoundBus(ctx){
  const input=ctx.createGain(),limiter=ctx.createDynamicsCompressor();
  limiter.threshold.value=-8;limiter.knee.value=6;limiter.ratio.value=12;limiter.attack.value=.003;limiter.release.value=.2;
  input.connect(limiter);limiter.connect(ctx.destination);return input;
}
// Plays a decoded clip with a short fade-in and a real fade-out; returns stop().
export function playClip(ctx,bus,buffer,{gain=1,maxSeconds=3.2,fade=.18}={}){
  const src=ctx.createBufferSource(),env=ctx.createGain(),now=ctx.currentTime+.01;
  const length=Math.min(buffer.duration,maxSeconds),end=now+length;
  src.buffer=buffer;env.gain.setValueAtTime(0,now);env.gain.linearRampToValueAtTime(gain,now+.012);
  if(length>fade+.05){env.gain.setValueAtTime(gain,end-fade);env.gain.exponentialRampToValueAtTime(.0001,end);}
  src.connect(env);env.connect(bus);src.start(now,0,length+.02);
  let stopped=false;
  const stop=()=>{if(stopped)return;stopped=true;const t=ctx.currentTime;try{env.gain.cancelScheduledValues(t);env.gain.setValueAtTime(env.gain.value,t);env.gain.exponentialRampToValueAtTime(.0001,t+.08);src.stop(t+.1);}catch{}};
  src.onended=()=>{stopped=true;try{env.disconnect();}catch{}};
  return {stop,pause:stop,duration:length};
}

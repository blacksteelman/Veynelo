// VEYNELO sound design. One engine for interface cues and the soundboard.
// Call controls use short wooden tones. Social events use a softer bell with
// distinct rising and falling intervals that stay recognizable at low volume.
// Soundboard: every clip (built-in or uploaded) is loudness-normalised from its
// own audio, trimmed with a fade instead of a hard cut, passed through a
// limiter, and ducked while someone speaks so it never covers a voice.
const N=(f,t,d,g=1)=>({f,t,d,g});
export const UI_SOUNDS=Object.freeze({
  connected:{notes:[N(440,0,.18,.7),N(587,.085,.2,.85),N(740,.17,.33)],level:.78,bell:true},
  start:{notes:[N(370,0,.24,.7),N(554,.11,.27,.8),N(740,.25,.45)],level:.52,bell:true},
  disconnected:{notes:[N(440,0,.16),N(294,.09,.32,.8)],level:.69,dark:true},
  join:{notes:[N(587,0,.16,.72),N(880,.075,.25)],level:.61,bell:true},
  leave:{notes:[N(740,0,.15),N(494,.08,.23,.7)],level:.56,dark:true,bell:true},
  message:{notes:[N(784,0,.18),N(1047,.055,.20,.68)],level:.54,bell:true},
  mute:{notes:[N(370,0,.09),N(247,.06,.16,.76)],level:.64,dark:true},
  unmute:{notes:[N(247,0,.095,.76),N(370,.06,.17)],level:.63},
  deafen:{notes:[N(494,0,.13),N(330,.08,.19),N(247,.16,.23,.7)],level:.63,dark:true},
  undeafen:{notes:[N(247,0,.13,.7),N(330,.08,.18),N(494,.16,.23)],level:.63},
  'ptt-on':{notes:[N(740,0,.1)],level:.45},
  'ptt-off':{notes:[N(554,0,.12)],level:.4,dark:true},
  'detent-low':{notes:[N(392,0,.08)],level:.35,dark:true},
  'detent-mid':{notes:[N(784,0,.07)],level:.35},
  'detent-high':{notes:[N(1175,0,.07)],level:.3},
  reaction:{notes:[N(1175,0,.18),N(1568,.05,.26)],level:.42},
  greet:{notes:[N(523,0,.3),N(659,.07,.3),N(784,.14,.46)],level:.7},
  hand:{notes:[N(880,0,.2),N(1175,.06,.32)],level:.55},
  status:{notes:[N(587,0,.16),N(698,.05,.24)],level:.45},
  mention:{notes:[N(784,0,.13,.8),N(784,.105,.14,.75),N(1175,.21,.24)],level:.58,bell:true},
  // Mini-game: get ready, go, win, false start.
  'game-ready':{notes:[N(523,0,.14),N(523,.18,.14)],level:.4},
  'game-go':{notes:[N(1319,0,.12),N(1760,.04,.24)],level:.8},
  'game-win':{notes:[N(784,0,.18),N(988,.09,.18),N(1175,.18,.2),N(1568,.28,.5)],level:.7},
  'game-foul':{notes:[N(247,0,.26),N(196,.1,.4)],level:.7,dark:true}
});
// A small, dark room: short decaying stereo noise used as a convolution impulse (built once per context).
const ROOMS=new WeakMap();
const WOOD=[[1,1,1],[4.02,.12,.35],[2,.08,.6]];
const BELL=[[1,1,1],[2,.14,.48],[2.76,.04,.31]];
function roomImpulse(ctx){
  let ir=ROOMS.get(ctx);if(ir)return ir;
  const seconds=.55,len=Math.round(ctx.sampleRate*seconds);ir=ctx.createBuffer(2,len,ctx.sampleRate);
  for(let c=0;c<2;c++){const d=ir.getChannelData(c);let lp=0;for(let i=0;i<len;i++){lp=lp*.6+(Math.random()*2-1)*.4;d[i]=lp*Math.pow(1-i/len,3.2);}}
  ROOMS.set(ctx,ir);return ir;
}
// Tone engine: returns the total duration in seconds.
export function playCue(ctx,destination,kind,volume=1){
  const pattern=UI_SOUNDS[kind];if(!pattern||!ctx||volume<=0)return 0;
  const now=ctx.currentTime+.012,out=ctx.createGain(),tone=ctx.createBiquadFilter();
  out.gain.value=Math.max(0,Math.min(1,volume))*(pattern.level??.7)*.24;
  tone.type='lowpass';tone.frequency.value=pattern.dark?1900:3800;tone.Q.value=.4;
  out.connect(tone);tone.connect(destination);
  const room=ctx.createConvolver(),wet=ctx.createGain();room.buffer=roomImpulse(ctx);wet.gain.value=pattern.bell ? .1 : .05;tone.connect(room);room.connect(wet);wet.connect(destination);
  let end=0;
  for(const note of pattern.notes){
    const start=now+note.t,stop=start+note.d;end=Math.max(end,note.t+note.d);
    for(const [mul,share,decay] of pattern.bell ? BELL : WOOD){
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
export function createSoundPlayback(onChange) {
  let current, timer;
  function stop() {
    const handle = current?.handle;
    current = null;
    clearTimeout(timer);
    handle?.stop();
    onChange(false);
  }
  return {
    stop,
    active: () => Boolean(current),
    begin() {
      stop();
      const request = {};
      current = request;
      onChange(true);
      return {
        isCurrent: () => current === request,
        play(handle) {
          if (current !== request) {
            handle.stop();
            return;
          }
          request.handle = handle;
          timer = setTimeout(stop, Math.ceil(handle.duration * 1000) + 30);
        },
        cancel() { if (current === request) stop(); }
      };
    }
  };
}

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

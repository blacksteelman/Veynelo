// Boost only the local playback stream; never touch the received source track.
// 12.0: every boosted voice shares ONE AudioContext (it used to be one per person — eleven in a full room).
const players=new WeakMap();
let shared=null,users=0;
function sharedContext(){
  if(shared&&shared.state!=='closed')return shared;
  const context=new AudioContext({latencyHint:'interactive'});
  // Same as the microphone chain: a suspended context would silently mute a boosted voice.
  context.onstatechange=()=>{if(shared===context&&users>0&&context.state==='suspended')context.resume().catch(()=>{});};
  shared=context;return context;
}
export function voiceVolume(value){const n=Number(value);return Number.isFinite(n)?Math.max(0,Math.min(200,n)):100;}
// Stereo placement applies to the local voice renderer only. Capture, AEC,
// screen sound and the device bound to the HTMLAudioElement stay untouched.
export const hasStereoPosition=()=>typeof globalThis.AudioContext?.prototype?.createStereoPanner==='function';
function placeChannel(player,value){
  const active=Number.isFinite(value);
  if(!active&&!player.pan)return;
  if(active&&!player.pan){
    // Create the new nodes before disconnecting a working route.
    const pan=player.context.createStereoPanner();
    pan.channelCountMode='explicit';
    pan.channelCount=1;
    pan.pan.value=value;
    pan.connect(player.limit);
    player.gain.disconnect();
    player.gain.connect(pan);
    player.pan=pan;
  }else if(!active){
    player.gain.disconnect();
    player.pan.disconnect();
    player.pan=null;
    player.gain.connect(player.limit);
  }else if(player.balance!==value){
    // No graph or stream changes while dragging a portrait around the dial.
    player.pan.pan.setTargetAtTime(value,player.context.currentTime,.028);
  }
  player.balance=value;
}
export async function setVoicePlayback(audio,stream,percent=100,balance=null){
  if(!stream?.getAudioTracks().length)throw new Error('Голос участника ещё не подключён');
  const volume=voiceVolume(percent);let player=players.get(audio);
  const active=Boolean(audio.srcObject&&!audio.paused);
  const select=stream=>{
    if(audio.srcObject===stream)return;
    audio.srcObject=stream;
    if(active)return audio.play().catch(error=>{if(error.name!=='AbortError'&&audio.srcObject===stream)throw error;});
  };
  // A level rider that crosses 100% repeatedly must not tear down the audio
  // graph and restart the HTMLMediaElement on each adjustment. Keep a warm
  // boosted path near the threshold. An explicit 0 always silences immediately.
  const position=Number.isFinite(balance)&&volume>0?Math.max(-.7,Math.min(.7,balance)):null;
  if(position===null&&volume<=100&&(!player||volume<=88||player.pan)){
    audio.volume=volume/100;
    const playing=select(stream);
    releaseVoicePlayback(audio);
    return playing;
  }
  if(!player){
    const context=sharedContext(),gain=context.createGain(),limit=context.createDynamicsCompressor(),sink=context.createMediaStreamDestination();
    limit.threshold.value=-2;limit.knee.value=0;limit.ratio.value=20;limit.attack.value=.003;limit.release.value=.15;
    gain.connect(limit);
    limit.connect(sink);
    player={context,gain,limit,sink,source:null,input:null};players.set(audio,player);users++;
  }
  try{
    placeChannel(player,position);
  }catch(error){
    // A failed panner setup must leave the direct/boost route in service.
    if(!player.input)releaseVoicePlayback(audio);
    throw error;
  }
  if(player.input!==stream){
    player.source?.disconnect();player.input=stream;player.source=player.context.createMediaStreamSource(stream);player.source.connect(player.gain);
    // Chromium feeds Web Audio silence from a remote WebRTC stream that no media element is playing.
    // Once the audible element switches to the boosted stream, keep the original alive in a muted one.
    if(!player.keeper){player.keeper=new Audio();player.keeper.muted=true;player.keeper.autoplay=true;}
    player.keeper.srcObject=stream;void player.keeper.play().catch(()=>{});
  }
  if (player.volume!==volume) {
    player.gain.gain.setTargetAtTime(volume/100,player.context.currentTime,.015);
    player.volume=volume;
  }
  // Re-assigning srcObject (even the same stream) restarts the element; do it only on a real switch.
  const playing=select(player.sink.stream);
  audio.volume=1;
  if (player.context.state!=='running')await Promise.all([player.context.resume(),playing]);
  else return playing;
}
export function updateVoiceVolume(audio,percent,balance=null){
  const player=players.get(audio);
  return setVoicePlayback(audio,player?.input||audio.srcObject,percent,balance);
}
export function resumeBoost(audio){
  const player=players.get(audio);
  if(!player||player.sink.stream!==audio.srcObject)return;
  const {context,keeper}=player;
  if(context.state==='suspended'||context.state==='interrupted')void context.resume().catch(()=>{});
  if(keeper?.paused&&keeper.muted&&keeper.srcObject?.active)void keeper.play().catch(()=>{});
}
export const voiceContexts=()=>({shared:shared&&shared.state!=='closed'?1:0,users});
export function releaseVoicePlayback(audio){
  const player=players.get(audio);if(!player)return;players.delete(audio);users=Math.max(0,users-1);
  if(player.keeper){player.keeper.pause();player.keeper.srcObject=null;}
  player.source?.disconnect();player.gain.disconnect();player.pan?.disconnect();player.limit.disconnect();player.sink.stream.getTracks().forEach(t=>t.stop());
  // The last boosted voice is gone: give the audio device back.
  if(!users&&shared){const context=shared;shared=null;void context.close().catch(()=>{});}
}

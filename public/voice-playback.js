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
export async function setVoicePlayback(audio,stream,percent=100){
  if(!stream?.getAudioTracks().length)throw new Error('Голос участника ещё не подключён');
  const volume=voiceVolume(percent);let player=players.get(audio);
  if(volume<=100){
    if(audio.srcObject!==stream)audio.srcObject=stream;
    audio.volume=volume/100;
    releaseVoicePlayback(audio);
    return;
  }
  if(!player){
    const context=sharedContext(),gain=context.createGain(),limit=context.createDynamicsCompressor(),sink=context.createMediaStreamDestination();
    limit.threshold.value=-2;limit.knee.value=0;limit.ratio.value=20;limit.attack.value=.003;limit.release.value=.15;
    gain.connect(limit);
    limit.connect(sink);
    player={context,gain,limit,sink,source:null,input:null};players.set(audio,player);users++;
  }
  if(player.input!==stream){
    player.source?.disconnect();player.input=stream;player.source=player.context.createMediaStreamSource(stream);player.source.connect(player.gain);
    // Chromium feeds Web Audio silence from a remote WebRTC stream that no media element is playing.
    // Once the audible element switches to the boosted stream, keep the original alive in a muted one.
    if(!player.keeper){player.keeper=new Audio();player.keeper.muted=true;player.keeper.autoplay=true;}
    player.keeper.srcObject=stream;void player.keeper.play().catch(()=>{});
  }
  player.gain.gain.setTargetAtTime(volume/100,player.context.currentTime,.015);
  // Re-assigning srcObject (even the same stream) restarts the element; do it only on a real switch.
  if(audio.srcObject!==player.sink.stream)audio.srcObject=player.sink.stream;
  audio.volume=1;
  return player.context.resume();
}
export function updateVoiceVolume(audio,percent){const player=players.get(audio);return setVoicePlayback(audio,player?.input||audio.srcObject,percent);}
export const voiceContexts=()=>({shared:shared&&shared.state!=='closed'?1:0,users});
export function releaseVoicePlayback(audio){
  const player=players.get(audio);if(!player)return;players.delete(audio);users=Math.max(0,users-1);
  if(player.keeper){player.keeper.pause();player.keeper.srcObject=null;}
  player.source?.disconnect();player.gain.disconnect();player.limit.disconnect();player.sink.stream.getTracks().forEach(t=>t.stop());
  // The last boosted voice is gone: give the audio device back.
  if(!users&&shared){const context=shared;shared=null;void context.close().catch(()=>{});}
}

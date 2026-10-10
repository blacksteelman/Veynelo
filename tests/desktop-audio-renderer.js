import {attachApplicationAudio} from '/process-audio.js';
export async function run(){
  const stream=new MediaStream(),canvas=document.createElement('canvas');canvas.width=640;canvas.height=360;
  const video=canvas.captureStream(30).getVideoTracks()[0];stream.addTrack(video);
  let stop,context,a,b,player;
  try {
    stop=await attachApplicationAudio(stream,window.voxoraDesktop);
    const track=stream.getAudioTracks()[0];if(!track||track.readyState!=='live')throw Error('Missing native audio track');
    context=new AudioContext({sampleRate:48000});await context.resume();
    a=new RTCPeerConnection({iceServers:[]});b=new RTCPeerConnection({iceServers:[]});
    const qa=[],qb=[];
    a.onicecandidate=({candidate})=>{if(candidate)b.remoteDescription?b.addIceCandidate(candidate):qb.push(candidate);};
    b.onicecandidate=({candidate})=>{if(candidate)a.remoteDescription?a.addIceCandidate(candidate):qa.push(candidate);};
    const received=new Promise(resolve=>b.ontrack=event=>resolve(event.track));
    a.addTrack(track,stream);
    await a.setLocalDescription(await a.createOffer());await b.setRemoteDescription(a.localDescription);await b.setLocalDescription(await b.createAnswer());await a.setRemoteDescription(b.localDescription);
    await Promise.all([...qa.map(c=>a.addIceCandidate(c)),...qb.map(c=>b.addIceCandidate(c))]);
    const inbound=await received,inboundStream=new MediaStream([inbound]);
    player=new Audio();player.srcObject=inboundStream;player.volume=0;await player.play();
    const source=context.createMediaStreamSource(inboundStream),analyser=context.createAnalyser();analyser.fftSize=32768;analyser.smoothingTimeConstant=0;source.connect(analyser);
    await new Promise(resolve=>setTimeout(resolve,3500));
    const bins=new Float32Array(analyser.frequencyBinCount);analyser.getFloatFrequencyData(bins);
    const peak=hz=>Math.max(...bins.slice(Math.floor((hz-8)*analyser.fftSize/48000),Math.ceil((hz+8)*analyser.fftSize/48000)));
    const wanted=peak(440),unrelated=peak(880);
    if(!(wanted>-80&&wanted-unrelated>25))throw Error('Native -> IPC -> Worklet -> Opus isolation failed '+JSON.stringify({wanted,unrelated}));
    stop();if(track.readyState!=='ended')throw Error('Native audio track did not stop');
    return {pass:true,selectedDb:wanted,excludedDb:unrelated,isolationDb:wanted-unrelated,stopped:track.readyState};
  }finally{player?.pause();if(player)player.srcObject=null;stop?.();stream.getTracks().forEach(t=>t.stop());a?.close();b?.close();await context?.close();}
}

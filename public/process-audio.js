export async function attachApplicationAudio(stream,bridge){
  const context=new AudioContext({sampleRate:48000,latencyHint:'interactive'});
  let id=null,unsubscribe=()=>{},stopped=false,node;
  const destination=context.createMediaStreamDestination();
  const stop=()=>{if(stopped)return;stopped=true;unsubscribe();if(id)bridge.stopApplicationAudio(id).catch(()=>{});node?.disconnect();destination.stream.getTracks().forEach(t=>t.stop());context.close().catch(()=>{});};
  try {
    await context.audioWorklet.addModule('/process-audio-worklet.js');
    node=new AudioWorkletNode(context,'voxora-process-audio',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2]});node.connect(destination);
    node.onprocessorerror=()=>{const track=destination.stream.getAudioTracks()[0];track.stop();track.dispatchEvent(new Event('ended'));stop();};
    await context.resume();
    const pending=[];let remainder=new Uint8Array(0);
    const receive=packet=>{if(packet.id!==id){if(!id&&pending.length<4)pending.push(packet);return;}
      if(packet.ended){const track=destination.stream.getAudioTracks()[0];track.stop();track.dispatchEvent(new Event('ended'));stop();return;}
      const incoming=new Uint8Array(packet.pcm),combined=new Uint8Array(remainder.length+incoming.length);combined.set(remainder);combined.set(incoming,remainder.length);
      const size=combined.length-combined.length%4,bytes=combined.slice(0,size);remainder=combined.slice(size);
      if(size)node.port.postMessage(bytes.buffer,[bytes.buffer]);bridge.ackApplicationAudio(id);
    };
    unsubscribe=bridge.onApplicationAudio(receive);
    const info=await bridge.startApplicationAudio();id=info.id;
    pending.forEach(receive);
    const track=destination.stream.getAudioTracks()[0];stream.addTrack(track);
    stream.getVideoTracks()[0].addEventListener('ended',stop,{once:true});
    return stop;
  }catch(error){stop();throw error;}
}

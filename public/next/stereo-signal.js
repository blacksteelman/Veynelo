// Short, low-level channel identification pulse. No system loopback, mic
// permission, oscillator left running, media recorder or connection to RTC.
export const lengthSeconds=.54;
export function fillChannel(buffer,channel) {
  if(buffer.numberOfChannels!==2||![-1,1].includes(channel))throw Error('Stereo output required');
  const target=channel<0?0:1;
  buffer.getChannelData(1-target).fill(0);
  const samples=buffer.getChannelData(target);
  for(let i=0;i<samples.length;i++){
    const t=i/buffer.sampleRate;
    const envelope=Math.sin(Math.PI*Math.min(1,i/(samples.length-1)))**2;
    samples[i]=.06*envelope*Math.sin(2*Math.PI*(540*t+130*t*t));
  }
  return buffer;
}

export function outputName(state){
  const id=state.selectedOutput||'default';
  const label=state.outputDevices.find(d=>d.deviceId===id)?.label?.trim();
  return label||(id==='default'?'Системное устройство':'Выбранное устройство');
}

// Check for route changes after each async boundary. The normal voice
// router may have recovered by going back to the OS default meanwhile.
export async function testChannel({state,router,channel,signal,started}){
  if(state.outputTestBusy||state.outputSwitchBusy)throw Error('busy');
  if(state.phase==='room'&&state.deafened)throw Error('quiet');
  const chosen=state.selectedOutput||'default';
  let ctx,sink,destination,node,finish,stopped=false;
  function stop(){
    if(stopped)return;
    stopped=true;
    if(node){
      node.onended=null;
      try{node.stop();}catch{}
      node.disconnect();
    }
    if(sink){sink.pause();sink.srcObject=null;}
    for(const track of destination?.stream.getTracks()||[])track.stop();
    ctx?.close().catch(()=>{});
    finish?.();
  }
  function verify(){
    signal.throwIfAborted();
    if(state.phase==='room'&&state.deafened)throw Error('quiet');
    if((state.selectedOutput||'default')!==chosen||(router.preferred()||'default')!==chosen||
      (sink.sinkId||'default')!==chosen)throw Error('route');
  }
  state.outputTestBusy=true;
  signal.addEventListener('abort',stop,{once:true});
  let watchdog;
  try{
    signal.throwIfAborted();
    const AudioCtx=window.AudioContext||window.webkitAudioContext;
    ctx=new AudioCtx({latencyHint:'interactive'});
    destination=ctx.createMediaStreamDestination();
    destination.channelCount=2;
    destination.channelCountMode='explicit';
    sink=new Audio();
    sink.srcObject=destination.stream;
    sink.volume=Math.min(1,Math.max(0,state.outputVoiceLevel/100));
    state.outputTestAudio=sink;
    // A driver being unplugged may never settle a routing promise.
    const cancelled=new Promise((_,reject)=>{
      finish=()=>reject(new DOMException('Closed','AbortError'));
      watchdog=setTimeout(()=>reject(Error('route')),4500);
    });
    await Promise.race([router.apply(sink),cancelled]);verify();
    await Promise.race([ctx.resume(),cancelled]);verify();
    await Promise.race([sink.play(),cancelled]);verify();
    clearTimeout(watchdog);
    const buffer=ctx.createBuffer(2,Math.round(lengthSeconds*ctx.sampleRate),ctx.sampleRate);
    node=ctx.createBufferSource();node.buffer=fillChannel(buffer,channel);
    node.connect(destination);
    await new Promise((resolve,reject)=>{
      finish=resolve;
      node.onended=resolve;
      watchdog=setTimeout(()=>reject(Error('playback')),1600);
      node.start();started();
    });
    verify();
    // A media element has its own playout queue.
    await new Promise(resolve=>{finish=resolve;setTimeout(resolve,96);});
    verify();
  }finally{
    stop();clearTimeout(watchdog);
    signal.removeEventListener('abort',stop);
    if(state.outputTestAudio===sink)state.outputTestAudio=null;
    state.outputTestBusy=false;
  }
}

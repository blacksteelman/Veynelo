// One 48 kHz graph for the microphone, including its read-only VAD tap.
// Only the gain node feeds the sender. No local monitoring or external requests.
let library, binary;
function moduleCode(){
  return library ||= import('./vendor/noise/dist/index.js').catch(error=>{library=null;throw error;});
}
function loadBinary(){
  return binary ||= fetch('/vendor/noise/dist/rnnoise.wasm',{signal:AbortSignal.timeout(9000)})
    .then(r=>{if(!r.ok)throw Error('Не удалось загрузить модель шумоподавления');return r.arrayBuffer();})
    .catch(error=>{binary=null;throw error;});
}
export function warmNoise(){
  if(globalThis.navigator?.connection?.saveData)return;
  Promise.all([moduleCode(),loadBinary()]).catch(()=>{});
}
function ready(node,signal){
  return new Promise((resolve,reject)=>{
    const finish=error=>{
      clearTimeout(timer);
      signal?.removeEventListener('abort',cancel);
      node.port.onmessage = node.onprocessorerror = null;
      if(error)reject(error);else resolve();
    };
    const cancel=()=>finish(signal.reason);
    const timer=setTimeout(()=>finish(Error('RNNoise не запустился за 5 секунд')),5000);
    signal?.addEventListener('abort',cancel,{once:true});
    node.port.onmessage=({data})=>{
      if(data==='ready')finish();
      else if(data?.error)finish(Error('Не удалось запустить RNNoise'));
    };
    node.onprocessorerror=()=>finish(Error('Ошибка процессора RNNoise'));
    if(signal?.aborted)cancel();
  });
}
const volume=value=>Math.max(0,Math.min(1,Number.isFinite(+value)?Number(value)/100:1));
const reopen = () => new DOMException('Изменение обработки требует повторного открытия микрофона','ReopenAudio');
export async function captureProcessed(audio,options={}) {
  const open=async platform=>{
    options.signal?.throwIfAborted();
    const constraints={...audio,noiseSuppression:platform?{exact:true}:false};
    let raw;
    try {
      if (options.verify)constraints[options.verify]={exact:audio[options.verify]};
      raw=await navigator.mediaDevices.getUserMedia({audio:constraints,video:false});
      const actual=raw.getAudioTracks()[0]?.getSettings();
      if (options.verify && actual?.[options.verify]!==audio[options.verify])
        throw new DOMException('Устройство не подтвердило настройку обработки','ProcessingDeferred');
      if (platform && actual?.noiseSuppression!==true) throw Error('Система не подтвердила шумоподавление');
      return await processMicrophone(raw,{...options,platform,enabled:audio.noiseSuppression});
    } catch(error) {
      raw?.getTracks().forEach(t=>t.stop());
      if (options.verify && error.name==='OverconstrainedError')
        throw new DOMException('Устройство занято или не поддерживает изменение обработки','ProcessingDeferred');
      if (platform && error.name==='OverconstrainedError' && error.constraint==='noiseSuppression')
        throw Error('На этом устройстве не удалось включить системное шумоподавление');
      throw error;
    }
  };
  try { return await open(false); }
  catch(error) {
    if (error?.name!=='ReopenAudio' || !audio.noiseSuppression)throw error;
    return open(true);
  }
}
export async function processMicrophone(raw,{platform=false,enabled=true,gateMode='balanced',clickGuard=false,signal,voiceLevel=100}={}){
  const input=raw.getAudioTracks()[0];
  let context,source,node,filter,gate,output,level,meter,stopped=false;
  let processing=Boolean(enabled),engine='Off';
  const check=()=>{
    signal?.throwIfAborted();
    if(stopped||input?.readyState!=='live')throw Error('Микрофон недоступен');
  };
  const discard=()=>{
    try { node?.destroy(); } catch {}
    for(const part of [node,filter,gate])try { part?.disconnect(); } catch {}
    node=filter=gate=null;
  };
  const stop=()=>{
    if(stopped)return;
    stopped=true;
    raw.getTracks().forEach(t=>t.stop());
    discard();
    for(const part of [source,level,meter])try{part?.disconnect();}catch{}
    if(context){context.onstatechange=null;void context.close().catch(()=>{});}
  };
  const lost=()=>{
    if(stopped)return;
    output?.stop();
    output?.dispatchEvent(new Event('ended'));
  };
  async function prepare(){
    if(node)return;
    if(!context.audioWorklet)throw Error('Для RNNoise нужны AudioWorklet и HTTPS');
    const [{RnnoiseWorkletNode},wasmBinary]=await Promise.all([
      moduleCode(),loadBinary(),context.audioWorklet.addModule('/vendor/noise/dist/rnnoise/workletProcessor.js'),
      context.audioWorklet.addModule('/noise-gate.js')
    ]);
    check();
    node=new RnnoiseWorkletNode(context,{wasmBinary,maxChannels:1});
    await ready(node,signal);
    check();
    filter=context.createBiquadFilter();
    filter.type='highpass';filter.frequency.value=80;filter.Q.value=.707;
    gate=new AudioWorkletNode(context,'voxora-noise-gate',{processorOptions:{mode:gateMode,clicks:Boolean(clickGuard)}});
    node.onprocessorerror=gate.onprocessorerror=lost;
  }
  // Old WebView2 or damaged/missing local worklet: require confirmed platform
  // suppression, never pass an unprocessed mic off as RNNoise.
  async function choose(wanted,hardware={}) {
    const prior=engine;
    let next=wanted?'RNNoise':'Off';
    if (wanted && !node) {
      if(platform || engine==='System')next='System';
      else try {await prepare();} catch(error) {
        discard();check();
        if(!navigator.mediaDevices?.getSupportedConstraints?.().noiseSuppression)throw error;
        next='System';
      }
    }
    const usingSystem=next==='System';
    if (!output && usingSystem && input.getSettings().noiseSuppression!==true)throw reopen();
    const hardwareChange=Object.entries(hardware).some(([k,v])=>input.getSettings()[k]!==v);
    if (output && (hardwareChange || (usingSystem!==(prior==='System')))) {
      const base=input.getConstraints?.()||{};
      const constraints={...base,...hardware,noiseSuppression:usingSystem?{exact:true}:false};
      try {
        await input.applyConstraints(constraints);
        const actual=input.getSettings();
        if((actual.noiseSuppression===true)!==usingSystem || Object.entries(hardware).some(([k,v])=>actual[k]!==v))throw reopen();
      } catch(error) {
        try { await input.applyConstraints(base); } catch {}
        if (error.name==='OverconstrainedError')throw reopen();
        throw error;
      }
    }
    check();
    processing=!!wanted;
    engine=next;
  }
  function connect(){
    for(const part of [source,filter,node,gate])part?.disconnect();
    if(engine==='RNNoise'){
      source.connect(filter);filter.connect(node);node.connect(gate);gate.connect(level);
    } else source.connect(level);
  }
  signal?.addEventListener('abort',stop,{once:true});
  try {
    check();
    context=new AudioContext({sampleRate:48000,latencyHint:'interactive'});
    await context.resume();
    context.onstatechange=()=>{
      if(!stopped&&['suspended','interrupted'].includes(context.state))context.resume().catch(()=>{});
    };
    await choose(enabled);
    source=context.createMediaStreamSource(raw);
    const sink=context.createMediaStreamDestination();
    sink.channelCount=1;
    level=context.createGain();
    level.gain.value=volume(voiceLevel);
    level.connect(sink);
    connect();
    output=sink.stream.getAudioTracks()[0];
    const nativeStop=output.stop.bind(output);
    output.stop=()=>{nativeStop();stop();};
    const settings=output.getSettings.bind(output);
    output.getSettings=()=>({...settings(),...input.getSettings(),noiseSuppression:processing});
    Object.defineProperty(output,'label',{value:input.label,configurable:true});
    output.applyConstraints=async constraints=>{
      const {noiseSuppression=processing,noiseGate,clickGuard:guard,...hardware}=constraints;
      check();
      if(noiseGate)gateMode=noiseGate;
      if(guard!==undefined)clickGuard=Boolean(guard);
      const previous=engine;
      await choose(noiseSuppression,hardware);
      if(previous!==engine)connect();
      if(noiseGate)gate?.port.postMessage(noiseGate);
      if(guard!==undefined)gate?.port.postMessage({clicks:clickGuard});
    };
    input.addEventListener('ended',lost,{once:true});
    for(const event of ['mute','unmute'])input.addEventListener(event,()=>output.dispatchEvent(new Event(event)));
    sink.stream.voxoraProcessing={get engine(){return engine;},context,raw,
      setLevel(percent){if(!stopped)level.gain.setTargetAtTime(volume(percent), context.currentTime, .01);},
      analyser(){
        if(!meter){
          meter=context.createAnalyser();meter.fftSize=2048;meter.smoothingTimeConstant=0;
          level.connect(meter);
        }
        return meter;
      }
    };
    return sink.stream;
  } catch(error) {
    output?.stop();stop();throw error;
  } finally { signal?.removeEventListener('abort',stop); }
}

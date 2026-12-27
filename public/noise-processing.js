// RNNoise runs in a local 48 kHz AudioWorklet. Never monitor to speakers.
let library,binary;
// 15.1: the noise model (150 KB) and its library are fetched once, ahead of time, while the app is idle — entering a
// room used to wait for them (seconds on a real network, since the server sends files with «no-store»).
const loadBinary=()=>binary ||= fetch('/vendor/noise/dist/rnnoise.wasm',{signal:AbortSignal.timeout(12000)}).then(r=>{if(!r.ok)throw Error('Не удалось загрузить модель шумоподавления');return r.arrayBuffer();}).catch(e=>{binary=null;throw e;});
export function warmNoise(){try{library ||= import('./vendor/noise/dist/index.js');library.catch(()=>{library=null;});loadBinary().catch(()=>{});}catch{}}
export async function processMicrophone(raw,{enabled=true,gateMode='balanced',clickGuard=false,signal,voiceLevel=100}={}){
  const input=raw.getAudioTracks()[0];let context,source,node,filter,gate,output,stopped=false;
  const stop=()=>{if(stopped)return;stopped=true;raw.getTracks().forEach(t=>t.stop());try{source?.disconnect();filter?.disconnect();gate?.disconnect();node?.destroy();node?.disconnect();}catch{}context?.close().catch(()=>{});};
  signal?.addEventListener('abort', stop, {once:true});
  try{
    if(signal?.aborted)throw new DOMException('Отменено','AbortError');
    if(!input||input.readyState==='ended')throw Error('Микрофон недоступен');
    context=new AudioContext({sampleRate:48000,latencyHint:'interactive'});await context.resume();
    // Sleep, a Bluetooth profile switch or a device change can suspend the context while the output
    // track stays "live" and silent — nobody would hear us and no event would say so. Resume at once.
    context.onstatechange=()=>{if(!stopped&&context.state!=='running'&&context.state!=='closed')context.resume().catch(()=>{});};
    if(!context.audioWorklet)throw Error('Для RNNoise нужен браузер с AudioWorklet и HTTPS.');
    library ||= import('./vendor/noise/dist/index.js');
    const {RnnoiseWorkletNode}=await library;
    const wasmBinary=await loadBinary();
    await context.audioWorklet.addModule('/vendor/noise/dist/rnnoise/workletProcessor.js');
    await context.audioWorklet.addModule('/noise-gate.js');
    if(signal?.aborted)throw new DOMException('Отменено','AbortError');
    node=new RnnoiseWorkletNode(context,{wasmBinary,maxChannels:1});
    await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('RNNoise не запустился за 5 секунд')),5000);node.port.onmessage=({data})=>{if(data==='ready'){clearTimeout(timer);resolve();}else if(data?.error){clearTimeout(timer);reject(Error('Не удалось запустить RNNoise: '+data.error));}};node.onprocessorerror=()=>{clearTimeout(timer);reject(Error('Ошибка процессора RNNoise'));};});
    if(signal?.aborted)throw new DOMException('Отменено','AbortError');
    if(input.readyState==='ended')throw Error('Микрофон отключён во время подготовки');
    source=context.createMediaStreamSource(raw);const sink=context.createMediaStreamDestination();
    filter=context.createBiquadFilter();filter.type='highpass';filter.frequency.value=80;filter.Q.value=.707;
    gate=new AudioWorkletNode(context,'voxora-noise-gate',{processorOptions:{mode:gateMode,clicks:Boolean(clickGuard)}});
    let processing=enabled;
    // Apply the user's attenuation after RNNoise so its thresholds and the raw test stay unchanged.
    const level=context.createGain();
    level.gain.value=voiceLevel/100;
    level.connect(sink);
    const connect=()=>{source.disconnect();node.disconnect();filter.disconnect();gate.disconnect();if(processing){source.connect(filter);filter.connect(node);node.connect(gate);gate.connect(level);}else source.connect(level);};connect();
    output=sink.stream.getAudioTracks()[0];const nativeStop=output.stop.bind(output);
    output.stop=()=>{nativeStop();stop();};
    const settings=output.getSettings.bind(output);
    output.getSettings=()=>({...settings(),...input.getSettings(),noiseSuppression:processing});
    Object.defineProperty(output,'label',{value:input.label,configurable:true});
    output.applyConstraints=async constraints=>{
      const {noiseSuppression,noiseGate,clickGuard:guard,...hardware}=constraints;
      if(Object.keys(hardware).length)await input.applyConstraints({...hardware,noiseSuppression:false});
      if(stopped)throw Error('Микрофон уже отключён');
      if('noiseSuppression' in constraints){processing=Boolean(constraints.noiseSuppression);connect();}
      if(noiseGate)gate.port.postMessage(noiseGate);
      if('clickGuard' in constraints)gate.port.postMessage({clicks:Boolean(guard)});
    };
    input.addEventListener('ended',()=>{output.stop();output.dispatchEvent(new Event('ended'));},{once:true});
    for(const event of ['mute','unmute'])input.addEventListener(event,()=>output.dispatchEvent(new Event(event)));
    node.onprocessorerror=gate.onprocessorerror=()=>{console.error('Microphone processor failed');output.stop();output.dispatchEvent(new Event('ended'));};
    sink.stream.voxoraProcessing={engine:'RNNoise',context,raw,setLevel(percent){
      if(!stopped)level.gain.setTargetAtTime(percent/100, context.currentTime, .01);
    }};
    return sink.stream;
  }catch(error){output?.stop();stop();throw error;}
  finally { signal?.removeEventListener('abort', stop); }
}

// Gentle expander after RNNoise; hold/release avoid chopping between syllables.
// Click guard (12.0, optional): while the gate is closed it opens only for sound that lasts — a key click or a mouse
// click is over in a few milliseconds, speech is not. Once you are speaking the guard does nothing.
export const CLICK_GUARD_MS=45,CLICK_GUARD_FLOOR=.006;
export function createNoiseGate(rate=48000){
 let gain=1,hold=0,threshold=.0025,guard=false,above=0;
 const attack=1-Math.exp(-1/(rate*.008)),release=1-Math.exp(-1/(rate*.14)),holdFor=rate*.18;
 return {setMode(mode){
   if(mode&&typeof mode==='object'){if('clicks' in mode)guard=Boolean(mode.clicks);if(mode.mode)this.setMode(mode.mode);return;}
   if (mode==='off'){above=0;hold=0;}
   threshold=mode==='strong'?.005:mode==='off'?0:.0025;
  },process(input,output){
  let power=0;
  for(let i=0;i<input.length;i++)power+=input[i]*input[i];
  const rms=Math.sqrt(power/Math.max(1,input.length));
  const loud=rms>=threshold;
  if(guard&&threshold>0){
   // Sustained = above the guard floor for CLICK_GUARD_MS in a row.
   above=rms>=Math.max(threshold,CLICK_GUARD_FLOOR)?above+input.length:0;
   if(loud&&(hold>0||above>=rate*CLICK_GUARD_MS/1000))hold=holdFor;else hold=Math.max(0,hold-input.length);
  }else if(loud)hold=holdFor;else hold=Math.max(0,hold-input.length);
  const target=hold>0||threshold===0?1:.03,coefficient=target>gain?attack:release;
  for(let i=0;i<input.length;i++){gain+=(target-gain)*coefficient;output[i]=input[i]*gain;}
 }};
}
if(typeof AudioWorkletProcessor!=='undefined'){
 class VoxoraNoiseGate extends AudioWorkletProcessor{
  constructor(options){super();this.gate=createNoiseGate(sampleRate);this.gate.setMode(options.processorOptions?.mode);this.gate.setMode({clicks:Boolean(options.processorOptions?.clicks)});this.port.onmessage=e=>this.gate.setMode(e.data);}
  process(inputs,outputs){const input=inputs[0]?.[0],output=outputs[0]?.[0];if(input&&output)this.gate.process(input,output);return true;}
 }
 registerProcessor('voxora-noise-gate',VoxoraNoiseGate);
}

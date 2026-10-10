// How loud a voice LOOKS. Detector levels are linear (rms/0.12): ordinary speech
// lands in 0.05–0.3, which is visually flat. People hear in decibels, so the
// display maps -48…-12 dBFS to 0…1: a whisper is small but visible, a loud
// voice fills the range, silence is zero.
const clamp=(v,min=0,max=1)=>Math.max(min,Math.min(max,v));
export const LEVEL_TO_RMS=.12;
export function loudness(level){
  const rms=(Number(level)||0)*LEVEL_TO_RMS;
  if(!(rms>0))return 0;
  return clamp((20*Math.log10(rms)+48)/36);
}
// Syllable onsets: a wave is born when loudness rises above its own recent
// floor, so waves follow the rhythm of speech instead of a metronome.
export function createOnsetTracker({rise=.12,gap=120,floorFall=.004}={}){
  const voices=new Map();
  return {
    sample(id,value,now){
      const v=voices.get(id)||{floor:0,last:-Infinity,peak:0};voices.set(id,v);
      const onset=value-v.floor>rise&&now-v.last>gap&&value>.18;
      if(onset){v.last=now;v.peak=value;}
      // The floor follows quickly down and slowly up, like a listener's attention.
      v.floor=value<v.floor?value:v.floor+(value-v.floor)*floorFall*16;
      return onset?value:0;
    },
    forget(id){voices.delete(id);}
  };
}

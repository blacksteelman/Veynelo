import {createVoiceActivityDetector} from './voice-activity.js';
// Level of what this device actually receives from each participant. The
// server-relayed speaking flag arrives ~2-4 times per second and late; the
// avatar needs the real signal at display rate. Analysers never touch playback.
export function createVoiceMeters({onLevel,keepLevels=()=>false,interval=40,now=()=>performance.now(),hidden=()=>document.hidden}={}){
  let context=null,timer=null;const meters=new Map();
  const ensureContext=()=>{
    if(context&&context.state!=='closed')return context;
    const Ctx=globalThis.AudioContext||globalThis.webkitAudioContext;if(!Ctx)return null;
    const created=new Ctx({latencyHint:'playback'});context=created;
    // A suspended meter context freezes every speaking light without any error; resume it.
    created.onstatechange=()=>{if(context===created&&created.state==='suspended'&&meters.size)created.resume().catch(()=>{});};
    return created;
  };
  const tick=()=>{
    timer=null;if(!meters.size)return;
    if(!hidden()||keepLevels()){
      const at=now();
      for(const [id,meter] of meters){
        meter.analyser.getFloatTimeDomainData(meter.data);
        let sum=0;for(let i=0;i<meter.data.length;i++){const v=meter.data[i];sum+=v*v;}
        const rms=Math.sqrt(sum/meter.data.length);meter.rms=rms;const {speaking,level}=meter.detector.sample({rms,now:at,automatic:true});
        if(speaking!==meter.speaking||Math.abs(level-meter.level)>.004||(keepLevels()&&speaking&&at-(meter.sampled||0)>125)){meter.sampled=at;meter.speaking=speaking;meter.level=level;onLevel?.(id,level,speaking,rms);}
      }
    }
    if(meters.size&&(!hidden()||keepLevels()))timer=setTimeout(tick,hidden()?125:interval);
  };
  return {
    attach(id,stream){
      const track=stream?.getAudioTracks?.()[0];const existing=meters.get(id);
      if(!track||existing?.track===track)return;
      this.detach(id);const ctx=ensureContext();if(!ctx)return;
      void ctx.resume?.().catch(()=>{});
      const source=ctx.createMediaStreamSource(new MediaStream([track])),analyser=ctx.createAnalyser();
      analyser.fftSize=512;analyser.smoothingTimeConstant=0;source.connect(analyser);
      meters.set(id,{track,source,analyser,data:new Float32Array(analyser.fftSize),detector:createVoiceActivityDetector(),speaking:false,level:0});
      if(!timer)timer=setTimeout(tick,interval);
    },
    detach(id){const meter=meters.get(id);if(!meter)return;meters.delete(id);if (!meters.size){clearTimeout(timer); timer=null;}try{meter.source.disconnect();meter.analyser.disconnect();}catch{}if(meter.speaking||meter.level)onLevel?.(id,0,false);},
    has(id){return meters.has(id);},
    state(id){const meter=meters.get(id);return meter?{speaking:meter.speaking,level:meter.level,rms:meter.rms||0}:null;},
    resume(){if(!timer&&meters.size)timer=setTimeout(tick,0);void context?.resume?.().catch(()=>{});},
    close(){for(const id of [...meters.keys()])this.detach(id);if(timer)clearTimeout(timer);timer=null;const ctx=context;context=null;void ctx?.close?.().catch(()=>{});}
  };
}

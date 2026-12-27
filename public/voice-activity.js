// Voice state has one authority: this detector, never the avatar renderer.
export function createVoiceActivityDetector(){
  let active=false,attackAt=null,lastVoiceAt=-Infinity,floor=.003,lastTime=null;
  return {
    reset(){active=false;attackAt=null;lastVoiceAt=-Infinity;lastTime=null;floor=.003;},
    sample({rms,now,muted=false,automatic=true,sensitivity=55}){
      rms=Number.isFinite(rms)?Math.max(0,rms):0;
      const delta=lastTime===null?40:Math.max(0,Math.min(200,now-lastTime));lastTime=now;
      const manual=.075-Math.max(0,Math.min(100,Number(sensitivity)||0))*.0006;
      const threshold=automatic?Math.max(.008,Math.min(.04,floor*2.8+.003)):manual;
      if(muted){active=false;attackAt=null;lastVoiceAt=-Infinity;return {speaking:false,level:0,threshold};}
      if(!active&&rms<threshold*.7){const weight=1-Math.exp(-delta/1400);floor+=(rms-floor)*weight;}
      if(rms>threshold*(active ? .65 : 1)){
        lastVoiceAt=now;if(attackAt===null)attackAt=now;
        if(now-attackAt>=65)active=true;
      }else if(!active)attackAt=null;
      if(active&&now-lastVoiceAt>=260){active=false;attackAt=null;}
      return {speaking:active,level:active?Math.min(1,rms/.12):0,threshold};
    }
  };
}
export function visibleVoiceState(peer,now,timeout=2200){
  const fresh=peer.voiceUpdatedAt==null||now-peer.voiceUpdatedAt<=timeout;
  const speaking=peer.speaking===true&&!peer.muted&&fresh;
  return {speaking,voiceLevel:speaking?Math.max(0,Math.min(1,Number(peer.voiceLevel)||0)):0};
}

// The voice track belongs to a different transceiver. The only tracks
// touched by this gate are the current capture and its optional programme
// audio. Do not accidentally resume a replacement or a previously muted track.
export function createShareGate(){
  let claim=null,sound=null;
  return {
    pending:()=>Boolean(claim),
    resumeSound(track){return Boolean(track&&sound===track&&track.readyState==='live');},
    replacePausedSound(track){sound=track?.readyState==='live'?track:null;if(sound)sound.enabled=false;},
    stop(){claim=null;sound=null;},
    async transition(stream,pausing,{local,announce}){
      if(!stream||claim)return;
      const operation=claim={};
      const track=stream.getAudioTracks()[0];
      if(pausing){
        sound=track?.enabled&&track.readyState==='live'?track:null;
        for(const tr of stream.getTracks())tr.enabled=false;
        local(true,false);
      }
      const audio=!pausing&&Boolean(track&&track===sound&&track.readyState==='live');
      try{
        await announce(pausing,audio);
        if(claim!==operation||pausing)return;
        const canHear=audio&&track.readyState==='live'&&stream.getAudioTracks().includes(track);
        if(canHear)track.enabled=true;
        for(const v of stream.getVideoTracks())if(v.readyState==='live')v.enabled=true;
        sound=null;
        local(false,canHear);
      }finally{
        if(claim===operation)claim=null;
      }
    }
  };
}

// Chromium can reject setSinkId on a playing, video-only MediaStream. This
// must not block switching a headset for the rest of the voice conversation.
export function hasProgramAudio({self,watching,audio,stream}){
  return Boolean(!self&&watching&&audio&&stream?.getAudioTracks().some(t=>t.readyState==='live'));
}

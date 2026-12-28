// Resume the private voice elements (never the music or presentation player).
// The session's existing stats loop doubles as the silent-pause fallback.
// No polling timer is kept in the lobby or after the last peer leaves.
export function voiceRecovery({live,onBlocked,restart=()=>{},checkBoost=()=>{},
                               defer=setTimeout,cancel=clearTimeout,now=()=>performance.now()}){
  const rows=new Map();
  let blocked=false;

  function permission(audio,value){
    const row=rows.get(audio);
    if(row)row.denied=value;
    const any=[...rows.values()].some(x=>x.denied);
    if(blocked!==any){blocked=any;onBlocked(any);}
  }
  function valid(row,stream){
    return rows.get(row.audio)===row && row.audio.srcObject===stream &&
      stream && stream.active!==false && live(row.peerId,row.audio);
  }
  function schedule(row,delay){
    if(row.timer!=null||row.denied||!row.audio.paused)return;
    row.timer=defer(()=>{row.timer=null;void probe(row,true);},delay);
  }
  async function probe(row,fromPause=false){
    const {audio}=row,stream=audio.srcObject;
    if(!valid(row,stream)||row.denied||row.pending===stream)return;
    if(!audio.paused){
      // Web Audio suspension can affect the boosted path without pausing
      // the listening element. Never change .muted, volume or output device.
      checkBoost(audio);
      return;
    }
    const time=now();
    const wait=(row.cooldown.get(stream)??0)-time;
    if(wait>0){
      // Keep one trailing attempt for an actual pause inside the backoff.
      // Waiting for another stats tick can otherwise cost several seconds.
      if(fromPause)schedule(row,Math.ceil(wait));
      return;
    }
    row.cooldown.set(stream,time+1000);
    row.pending=stream;
    try{
      await audio.play();
      if(valid(row,stream)&&!audio.paused)restart(row.peerId);
    }catch(error){
      if(valid(row,stream)&&error?.name==='NotAllowedError')permission(audio,true);
      // AbortError is normal when a replacement track wins this race.
    }finally{
      if(row.pending===stream)row.pending=null;
    }
  }
  function forget(audio){
    const row=rows.get(audio);
    if(!row)return;
    rows.delete(audio);
    audio.removeEventListener('pause',row.pause);
    if(row.timer!=null)cancel(row.timer);
    if(row.denied)permission(audio,false);
  }
  function watch(peerId,audio){
    forget(audio);
    const row={audio,peerId,cooldown:new WeakMap()};
    row.pause=()=>{
      // setSinkId and swapping a gain path can produce a transient pause.
      schedule(row,140);
    };
    rows.set(audio,row);
    audio.addEventListener('pause',row.pause);
  }
  return {
    watch,forget,permission,
    check(){for(const row of rows.values())void probe(row);},
    clear(){for(const audio of rows.keys())forget(audio);}
  };
}

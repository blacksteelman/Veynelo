// Negotiated via the existing room-only signal relay. Each sender owns one
// publication. A viewer can select a delivery mode for its own link only.
// There are no heartbeats or attention/visibility reports. No state is saved.
const modes=new Set(['watch','preview','off']);
const positive=n=>Number.isSafeInteger(n)&&n>0;
export function screenInterest(value){
  if(!value||typeof value!=='object'||value.v!==1||!positive(value.session))return null;
  if(value.action==='offer')return {action:'offer',session:value.session};
  if(!positive(value.seq)||!modes.has(value.mode)||!['set','ack'].includes(value.action))return null;
  const {action,session,seq,mode}=value;
  return {action,session,seq,mode};
}

export function previewCeiling(caps,source){
  const w=Number(source?.width),h=Number(source?.height);
  return {...caps,
    bitrate:Math.min(caps.bitrate,340000),
    fps:Math.min(caps.fps,12),
    scale:Math.max(caps.scale,w>0&&h>0?Math.max(w,h)/480:2)};
}

export function selectedVideoModes(owners,active,watching,layout,self){
  const next=new Map();
  for(const owner of owners){
    if(owner.id===self)continue;
    const main=owner.id===active;
    const mode=main?(watching?'watch':'off'):watching&&layout!=='focus'?'preview':'off';
    next.set(owner.id,mode);
  }
  return next;
}

export function createScreenInterest({known,send,apply,changed,schedule=setTimeout,cancel=clearTimeout}){
  const supported=new Set(),waiting=new Map(),receivers=new Map(),publishers=new Map();
  let sequence=0,publication=0,live=false,selected=new Map();
  function post(id,payload){
    if(!known(id))return;
    try{Promise.resolve(send(id,{screenView:{v:1,...payload}})).catch(()=>{});}catch{}
  }
  function stopWaiting(id){
    cancel(waiting.get(id));
    waiting.delete(id);
  }
  // Skip a speculative keyframe and audio on a negotiated link. Old clients
  // make no capability announcement and get the ordinary track immediately.
  // One dropped offer is retried. If the control channel is unavailable we
  // return to the standard .41 behaviour until a mode actually arrives.
  function advertise(id){
    if(!live||!supported.has(id)||!known(id))return;
    const offer=()=>post(id,{action:'offer',session:publication});
    if(!receivers.has(id)&&!waiting.has(id)){
      waiting.set(id,schedule(()=>{
        if(!waiting.has(id))return;
        waiting.set(id,schedule(()=>{
          if(!waiting.delete(id)||!live||!known(id)||receivers.has(id))return;
          Promise.resolve().then(()=>apply(id)).catch(()=>{});
        },1550));
        offer();
      },850));
    }
    offer();
  }
  function capability(id,hello=false){
    if(!known(id))return;
    const fresh=!supported.has(id);
    supported.add(id);
    if(fresh||hello)advertise(id);
  }
  function start(){
    stop();live=true;publication++;
    for(const id of supported)advertise(id);
  }
  function stop(){
    live=false;
    for(const item of receivers.values())cancel(item.timer);
    receivers.clear();
    for(const timer of waiting.values())cancel(timer);
    waiting.clear();
  }
  // The receiver never gets to override another connection or adjust the
  // microphone. The signalling layer supplies id, never the JSON payload.
  function delivery(id){
    if(!live)return 'unknown';
    return receivers.get(id)?.mode||(waiting.has(id)?'pending':'unknown');
  }
  function ack(id,item){
    post(id,{action:'ack',session:publication,seq:item.seq,mode:item.mode});
  }
  function request(id,msg){
    if(!live||msg.session!==publication||!supported.has(id))return;
    stopWaiting(id);
    const old=receivers.get(id);
    if(old&&msg.seq<old.seq)return;
    if(old&&msg.seq===old.seq){
      if(msg.mode!==old.mode)return;
      if(old.applied)ack(id,old);
      if(old.applied||old.running||old.timer!=null)return;
    }
    cancel(old?.timer);
    const item={mode:msg.mode,seq:msg.seq,applied:false,running:false,timer:null};
    receivers.set(id,item);
    const current=()=>live&&receivers.get(id)===item&&known(id);
    async function commit(){
      item.timer=null;
      if(!current())return;
      item.running=true;
      try{
        await apply(id);
        if(!current())return;
        item.applied=true;
        ack(id,item);
        changed();
      }catch{
        // No success receipt on a rejected replaceTrack. A retry with the
        // same revision may reapply it. A new connection reads delivery().
        if(current())changed();
      }finally{item.running=false;}
    }
    if(old?.applied&&old.mode===msg.mode){
      item.applied=true;ack(id,item);return;
    }
    // Coalesce rapid tab changes and never queue work on the audio path.
    item.timer=schedule(commit,65);
    changed();
  }
  function choose(id,entry,mode,force=false){
    if(!mode||(!force&&entry.mode===mode))return;
    cancel(entry.timer);
    entry.mode=mode;
    entry.ack=false;
    entry.failed=false;
    const seq=entry.seq=++sequence;
    const intervals=[1200,2800,6000];
    let count=0;
    function submit(){
      entry.timer=null;
      if(entry.seq!==seq||entry.ack||!known(id)||publishers.get(id)!==entry||selected.get(id)!==mode)return;
      post(id,{action:'set',session:entry.session,seq,mode});
      if(entry.ack)return;
      if(count<intervals.length)entry.timer=schedule(submit,intervals[count++]);
      else if(mode==='watch')entry.timer=schedule(()=>{
        entry.timer=null;
        if(entry.seq!==seq||entry.ack||!known(id)||publishers.get(id)!==entry||selected.get(id)!==mode)return;
        entry.failed=true;
        changed(id);
      },2500);
    }
    entry.timer=schedule(submit,55);
  }
  function receive(id,signal){
    if(!known(id))return;
    const msg=screenInterest(signal);
    if(!msg)return;
    if(msg.action==='set'){request(id,msg);return;}
    const previous=publishers.get(id);
    if(msg.action==='offer'){
      if(previous&&previous.session>msg.session)return;
      cancel(previous?.timer);
      const entry={session:msg.session,seq:0,mode:null,timer:null,ack:false};
      publishers.set(id,entry);
      choose(id,entry,selected.get(id));
      changed(id);
    }else if(previous?.session===msg.session&&previous.seq===msg.seq&&previous.mode===msg.mode){
      previous.ack=true;cancel(previous.timer);previous.timer=null;
      if(previous.failed){previous.failed=false;changed(id);}
    }
  }
  function select(next){
    selected=next;
    for(const [id,entry] of publishers){
      const mode=selected.get(id);
      if(mode)choose(id,entry,mode);
      else{
        cancel(entry.timer);
        entry.mode=null;
        entry.failed=false;
        entry.timer=null;
      }
    }
  }
  function retry(id){
    const entry=publishers.get(id);
    if(!entry||!known(id)||selected.get(id)!=='watch')return;
    choose(id,entry,'watch',true);
    changed(id);
  }
  function resume(){
    // Re-send only on an actual signal session recovery. A viewer may have
    // tried to open the player while its SSE channel was down.
    for(const [id,entry] of publishers)choose(id,entry,selected.get(id),true);
    if(live)for(const id of supported)advertise(id);
  }
  function remove(id){
    supported.delete(id);stopWaiting(id);
    cancel(publishers.get(id)?.timer);publishers.delete(id);
    cancel(receivers.get(id)?.timer);receivers.delete(id);
    selected.delete(id);
  }
  function prune(){
    for(const list of [supported,publishers,receivers]){
      for(const id of list.keys())if(!known(id))remove(id);
    }
  }
  function clear(){
    stop();
    for(const entry of publishers.values())cancel(entry.timer);
    publishers.clear();supported.clear();selected.clear();
  }
  // A request is evidence of an open player, not of a human looking at it.
  // Rows stay unknown until a delivery change has been applied.
  function status(id){
    return receivers.get(id)?.applied?delivery(id):'unknown';
  }
  return {start,stop,select,capability,delivery,receive,resume,prune,clear,status,retry,
    failed:id=>Boolean(publishers.get(id)?.failed),
    negotiated:id=>publishers.has(id)};
}

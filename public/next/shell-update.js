// A verified new shell waits as a whole. The old controller keeps serving the
// complete lazy graph until every app window is safe to restart. No conversation
// ID, text or file info is shared with the worker, just a yes/no vote.
const VOTE='veynelo:idle-vote';
const TRY='veynelo:request-promotion';

export function coordinateShell(reg,{busy,tell,service=navigator.serviceWorker}){
  let retry=0,seen,disposed=false;
  const watched=new WeakSet();
  function schedule(delay){
    if(disposed||retry||!reg.waiting)return;
    retry=setTimeout(()=>{retry=0;consider();},delay);
  }
  function consider(){
    const worker=reg.waiting;
    if(disposed||!worker||worker.state!=='installed')return;
    const pending=busy();
    if(seen!==worker){
      seen=worker;
      if(pending)tell(pending);
    }
    if(pending)return schedule(2200);
    // Another window may be busy, asleep or closing. Votes are always fresh.
    try{worker.postMessage({type:TRY});}catch{}
    schedule(16000);
  }
  function decide(event){
    if(disposed||event.data?.type!==VOTE||!event.ports?.[0])return;
    const port=event.ports[0];
    const worker=reg.waiting;
    const reason=busy();
    try{port.postMessage(worker===event.source&&!reason);}finally{port.close();}
    if(worker&&reason)schedule(2200);
  }
  function discovered(){
    const worker=reg.installing;
    if(!worker||watched.has(worker))return;
    watched.add(worker);
    function change(){
      if(worker.state==='installed')consider();
      if(worker.state==='redundant'||worker.state==='activating'||worker.state==='activated'){
        worker.removeEventListener('statechange',change);
        if(worker===seen){clearTimeout(retry);retry=0;}
      }
    }
    worker.addEventListener('statechange',change);
    change();
  }
  function wake(){if(!document.hidden&&reg.waiting)consider();}
  function activated(){clearTimeout(retry);retry=0;seen=null;}
  service.addEventListener('message',decide);
  service.addEventListener('controllerchange',activated);
  reg.addEventListener('updatefound',discovered);
  document.addEventListener('visibilitychange',wake);
  window.addEventListener('pageshow',wake);
  discovered();
  consider();
  return ()=>{
    disposed=true;
    activated();
    service.removeEventListener('message',decide);
    service.removeEventListener('controllerchange',activated);
    reg.removeEventListener('updatefound',discovered);
    document.removeEventListener('visibilitychange',wake);
    window.removeEventListener('pageshow',wake);
  };
}

// Only an attested match from the actual incoming controller suppresses
// a reload. A stock worker (rollback) is unaware of this request.
export function controlsDocument(controller,slot,limit=750){
  if(!controller||typeof slot!=='string'||!/^vnext-[a-f0-9]{20}$/.test(slot)||
     typeof MessageChannel!=='function')return Promise.resolve(false);
  return new Promise(resolve=>{
    let channel,timeout,done=false;
    const finish=same=>{
      if(done)return;
      done=true;
      clearTimeout(timeout);
      channel?.port1.close();
      resolve(same);
    };
    try{
      channel=new MessageChannel();
      timeout=setTimeout(()=>finish(false),limit);
      channel.port1.onmessage=e=>finish(e.data===slot);
      channel.port1.onmessageerror=()=>finish(false);
      controller.postMessage({type:'veynelo:current-slot'},[channel.port2]);
    }catch{
      channel?.port2.close();
      finish(false);
    }
  });
}

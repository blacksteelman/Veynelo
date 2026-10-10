// One bounded operation. Cancellation never cancels a newer attempt.
export function createJoinAttempt({onCancel=()=>{},onStage=()=>{},setTimer=setTimeout,clearTimer=clearTimeout}={}) {
  const controller=new AbortController();
  let active=true,timer=null,stage='microphone';
  const clear=()=>{if(timer!==null)clearTimer(timer);timer=null;};
  const attempt={
    get active(){return active;},get stage(){return stage;},signal:controller.signal,
    advance(next){
      if(!active)return false;
      if(!['microphone','server'].includes(next))throw new Error('Unknown join stage');
      clear();stage=next;
      timer=setTimer(()=>attempt.cancel('timeout'),stage==='microphone'?60000:30000);
      onStage(stage);return true;
    },
    cancel(reason='user'){
      if(!active)return false;
      active=false;clear();controller.abort();onCancel(reason,stage);return true;
    },
    finish(){if(!active)return false;active=false;clear();return true;}
  };
  return attempt;
}

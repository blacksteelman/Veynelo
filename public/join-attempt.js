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

export async function releaseJoinSession(peerId, token, {request = fetch, sendBeacon = (...args) => navigator.sendBeacon?.(...args)} = {}) {
  if (!peerId || !token) return;
  const body = JSON.stringify({peerId, token});
  try {
    const response = await request('/api/leave', {
      method:'POST', headers:{'Content-Type':'application/json'}, body,
      keepalive:true, signal:AbortSignal.timeout(5000)
    });
    if (response.ok) return;
  } catch {}
  try { sendBeacon('/api/leave', new Blob([body], {type:'application/json'})); } catch {}
}

export async function observeJoinResult(response, isCurrent, release) {
  const joined = await response;
  if (isCurrent()) return joined;
  void release(joined);
  return null;
}

// Room-owned timers. Audio never waits for an animation frame. A hidden
// room still ages remote state, adjusts gain and runs the connection watchdog.
import {visibleVoiceState} from '../voice-activity.js';

export const REPORT_LIFETIME=2200;

// One pass covers every reported participant. Local measurements keep owning
// the actual meter. The next pass is due only if a speaking report remains.
export function ageVoiceReports(peers, selfId, now, clear) {
  let next=Infinity;
  for(const peer of peers) {
    if(peer.id===selfId || !peer.speaking)continue;
    if(!Number.isFinite(peer.voiceUpdatedAt))peer.voiceUpdatedAt=now;
    if(visibleVoiceState(peer,now,REPORT_LIFETIME).speaking){
      next=Math.min(next,peer.voiceUpdatedAt+REPORT_LIFETIME+1-now);
    }else{
      peer.speaking=false;
      if(!peer.meterSpeaking)clear(peer.id);
    }
  }
  // Group close expirations. Bound work under a burst of different speakers.
  return Number.isFinite(next)?Math.max(80,Math.min(REPORT_LIFETIME+1,Math.ceil(next))):0;
}

export function roomTasks({expire,levels,overlay,uptime,gameTime,activity},timers=globalThis) {
  let active=false,generation=0;
  const tasks=new Map();
  function remove(key) {
    const task=tasks.get(key);
    if(!task)return;
    tasks.delete(key);
    if(task.repeat)timers.clearInterval(task.id);
    else timers.clearTimeout(task.id);
  }
  function schedule(key,fn,ms,repeat=false){
    if(!active||!fn||!ms||tasks.has(key))return;
    const owner=generation;
    const task={repeat};
    const run=()=>{
      if(owner!==generation||tasks.get(key)!==task)return;
      if(!repeat)tasks.delete(key);
      fn();
    };
    task.id=repeat?timers.setInterval(run,ms):timers.setTimeout(run,ms);
    tasks.set(key,task);
  }
  function check(){
    const owner=generation,ms=expire();
    if(owner===generation)schedule('reports',check,ms);
  }
  function end(){
    active=false;
    ++generation;
    for(const key of tasks.keys())remove(key);
  }
  return {
    begin(){
      end();
      active=true;
      schedule('uptime',uptime,10_000,true);
      schedule('game',gameTime,30_000,true);
      schedule('activity',activity,5_000,true);
      check();
    },
    end,
    report(){schedule('reports',check,REPORT_LIFETIME+1);},
    sample(){schedule('levels',levels,400);},
    watchOverlay(enabled){
      if(enabled)schedule('overlay',overlay,250,true);
      else remove('overlay');
    }
  };
}

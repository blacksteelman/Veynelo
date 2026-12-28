// A captured Chromium tab can stop producing frames on an unchanged page.
// If the first frame preceded the local player, ask this one track for a
// fresh sample. Do not start another stream, timer loop or video decoder.
const players=new WeakMap(), active=new WeakMap();

export function cancelFirstFrame(video) {
  players.get(video)?.close();
  players.delete(video);
}

// A user, source switch or the CPU adaptation path owns subsequent limits.
export function changeCaptureLimit(track) {
  active.get(track)?.supersede();
}

const picture=video=>video.readyState>=2 || video.videoWidth>0;
const same=(a,b)=>a===b || (!!a && !!b && typeof a==='object' && typeof b==='object' &&
  Object.keys(a).length===Object.keys(b).length && Object.keys(a).every(k=>same(a[k],b[k])));

export function firstFrame(video,stream,clock=globalThis) {
  const track=stream?.getVideoTracks()[0];
  const previous=players.get(video);
  if (previous && previous.stream===stream && previous.track===track) return;
  if(previous)cancelFirstFrame(video);
  if(!track || picture(video) || !track.applyConstraints || !track.getConstraints ||
      track.getSettings?.().displaySurface!=='browser' || track.readyState!=='live')return;
  let timer,closed=false,changed=false,retired=false,original,requested;
  const task={track,stream,close,supersede(){retired=true;close();}};
  function release(){
    if(active.get(track)===task)active.delete(track);
    if(!changed || retired || track.readyState!=='live')return;
    changed=false;
    // Leave any new profile alone, including one applied by the embedder.
    try {
      if(same(requested,track.getConstraints()))void track.applyConstraints(original).catch(()=>{});
    } catch {}
  }
  function close(){
    if(!closed){
      closed=true;
      clock.clearTimeout(timer);
      video.removeEventListener('loadeddata',close);
      video.removeEventListener('playing',close);
      track.removeEventListener('ended',close);
    }
    if(changed)release();
    // Retain the completed identity until the next attachment. A stage
    // rerender or a rejected browser constraint must never start a loop.
  }
  async function request(){
    try {
      if(closed || !video.isConnected || video.srcObject!==stream || stream.getVideoTracks()[0]!==track ||
          picture(video) || video.paused || !track.enabled || track.muted || track.readyState!=='live' ||
          active.has(track))return close();
      original=track.getConstraints();
      const rate=original.frameRate;
      if(rate!=null && (typeof rate!=='object' || rate.exact!=null || rate.max<1 || rate.min>=1))return close();
      requested={...original,frameRate:{...rate,min:1}};
      active.set(track,task);
      await track.applyConstraints(requested);
      changed=true;
      if(closed || picture(video))return close();
      timer=clock.setTimeout(close,1250);
    } catch {release();close();}
  }
  players.set(video,task);
  video.addEventListener('loadeddata',close);
  video.addEventListener('playing',close);
  track.addEventListener('ended',close);
  timer=clock.setTimeout(request,1200);
}

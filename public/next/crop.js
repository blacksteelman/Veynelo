export function cropSource(source,region,rate,onFailure) {
  const {width:sw=1920,height:sh=1080}=source.getSettings();
  const width=Math.max(2,Math.round(sw*region.w/2)*2),height=Math.max(2,Math.round(sh*region.h/2)*2);
  const fps=Math.min(60,rate||30);
  if (globalThis.MediaStreamTrackProcessor && globalThis.MediaStreamTrackGenerator &&
      globalThis.OffscreenCanvas && globalThis.VideoFrame && globalThis.Worker) {
    let worker, track, reader;
    try {
      worker=new Worker(new URL('./crop-worker.js',import.meta.url),{type:'module',name:'veynelo-crop'});
      reader=new MediaStreamTrackProcessor({track:source,maxBufferSize:1}).readable;
      track=new MediaStreamTrackGenerator({kind:'video'});
      const writable=track.writable;
      worker.onmessage=worker.onerror=()=>onFailure(track);
      worker.postMessage({readable:reader,writable,region,width,height,fps},[reader,writable]);
      return {track,stop() {
        worker.onerror=worker.onmessage=null;
        track.stop();
        worker.terminate();
      }};
    } catch {
      worker?.terminate();track?.stop();
      if (reader && !reader.locked) reader.cancel().catch(()=>{});
    }
  }
  // Fallback for WebView2 versions without transferable streams. Request a frame
  // only when a new source frame has actually arrived.
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d',{alpha:false,desynchronized:true});
  if (!ctx || !canvas.captureStream) throw new Error('Нет поддержки захвата области');
  const video=document.createElement('video');
  video.muted=true;video.playsInline=true;video.srcObject=new MediaStream([source]);
  const track=canvas.captureStream(fps).getVideoTracks()[0];
  let disposed=false, last=-Infinity, callback=0;
  const painted=typeof video.requestVideoFrameCallback==='function';
  function paint(now=performance.now()) {
    if (disposed) return;
    if (video.readyState>=2 && now-last>=960/fps) {
      const w=video.videoWidth,h=video.videoHeight;
      ctx.drawImage(video,region.x*w,region.y*h,region.w*w,region.h*h,0,0,width,height);
      last=now;
    }
    callback=painted ? video.requestVideoFrameCallback(paint) : setTimeout(paint,1000/fps);
  }
  video.play().then(()=>paint()).catch(()=>{ if (!disposed) onFailure(track); });
  return {track,stop() {
    disposed=true;
    if (painted) video.cancelVideoFrameCallback(callback); else clearTimeout(callback);
    video.pause();video.srcObject=null;
    track.stop();
    canvas.width=canvas.height=0;
  }};
}

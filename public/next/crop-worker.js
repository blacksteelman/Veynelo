// UI-independent crop. Only pixels inside the selected rectangle are copied.
// Keep source timestamps for A/V synchronisation. Bound the in-flight queue.
self.onmessage = async ({data}) => {
  const {readable,writable,region,width,height,fps}=data;
  const reader=readable.getReader();
  const writer=writable.getWriter();
  let canvas;
  try {
    canvas=new OffscreenCanvas(width,height);
    const ctx=canvas.getContext('2d',{alpha:false,desynchronized:true});
    if (!ctx) throw new Error('canvas');
    let last=-Infinity;
    for (;;) {
      const {done,value:frame}=await reader.read();
      if (done) break;
      let result;
      try {
        if (frame.timestamp>=last && frame.timestamp-last < 965000/fps) continue;
        last=frame.timestamp;
        const {displayWidth:w,displayHeight:h}=frame;
        ctx.drawImage(frame,region.x*w,region.y*h,region.w*w,region.h*h,0,0,width,height);
        result=new VideoFrame(canvas,{timestamp:frame.timestamp,alpha:'discard'});
      } finally { frame.close(); }
      try { await writer.write(result); }
      finally { result.close(); }
    }
    await writer.close();
  } catch {
    self.postMessage('stopped');
    await Promise.allSettled([reader.cancel(),writer.abort()]);
  } finally {
    if (canvas) canvas.width=canvas.height=0;
  }
};

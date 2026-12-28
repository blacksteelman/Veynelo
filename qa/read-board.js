async (speech=false) => {
  const video=document.querySelector('#screenStage video');
  if (!video || video.muted || !video.srcObject?.getAudioTracks().length)throw Error('The program audio track must be playing');
  const clock=()=>performance.timeOrigin+performance.now();
  const track=video.srcObject.getAudioTracks()[0];
  // Read a parallel copy of the real received program track. The viewer's
  // player stays attached and audible. We cannot measure analogue output here.
  const audio=new AudioContext({latencyHint:'interactive'});
  await audio.resume();
  const input=audio.createMediaStreamSource(new MediaStream([track]));
  const meter=audio.createAnalyser();meter.fftSize=512;
  input.connect(meter);
  const data=new Float32Array(meter.fftSize);
  let last=0,peak=0;
  const gate=speech ? .027 : .009;
  const sound=[];
  const interval=setInterval(()=>{
    meter.getFloatTimeDomainData(data);
    let power=0;
    for(const v of data)power+=v*v;
    const now=clock(),value=Math.sqrt(power/data.length);
    peak=Math.max(peak,value);
    if(value>gate&&now-last>650){sound.push(now);last=now;}
  },6);
  let index=0,frame=0;
  const received=[],times=[],pattern=[];
  const canv=document.createElement('canvas');
  canv.width=1280;canv.height=1;
  const ctx=canv.getContext('2d',{willReadFrequently:true});
  const collect=(now,m)=>{
    const w=video.videoWidth,h=video.videoHeight;
    if(w>0&&h>0){
      ctx.drawImage(video,0,h*.024,w,Math.max(1,h*.008),0,0,1280,1);
      const line=ctx.getImageData(0,0,1280,1).data;
      let num=0;
      for(let i=0;i<8;i++)if(line[4*(36*i+18)]>125)num|=(1<<i);
      if(num>index&&num<120){
        index=num;received.push({index,video:performance.timeOrigin+m.presentationTime});
      }
      const delay=m.captureTime>0&&m.presentationTime>=m.captureTime?m.presentationTime-m.captureTime:null;
      times.push([m.presentationTime,delay]);
      pattern.push([1,2,4].map((step,i)=>{
        const offset=880+i*132;
        let c=0;
        for(let j=0;j<128;j++)c+=line[4*(offset+j)]*((j&step)?-1:1);
        return c/(64*255);
      }));
    }
    frame=video.requestVideoFrameCallback(collect);
  };
  frame=video.requestVideoFrameCallback(collect);
  window.takeBoard=()=>({times:times.splice(0),pattern:pattern.splice(0),time:clock()});
  window.stopBoard=async()=>{
    video.cancelVideoFrameCallback(frame);clearInterval(interval);
    input.disconnect();meter.disconnect();await audio.close();
    return {sound,received,peak};
  };
  return {gate,latencyMs:audio.baseLatency*1000,sampleRate:audio.sampleRate};
}

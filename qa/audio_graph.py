"""Read actual Web Audio graph state in Chromium with RNNoise optional/failing."""
from local import browser,client,open_lobby
from fixture import Fixture
from pathlib import Path
import json,sys

probe="""async enabled=>{
  const {captureProcessed}=await import((document.documentElement.dataset.nextSlot?'/'+document.documentElement.dataset.nextSlot:'')+'/noise-processing.js?v=17.0.41');
  const stream=await captureProcessed({noiseSuppression:enabled,channelCount:1});
  const audio=stream.voxoraProcessing.raw;
  const g=stream.voxoraProcessing, track=stream.getAudioTracks()[0];
  const result={initial:g.engine,sampleRate:g.context.sampleRate,channels:track.getSettings().channelCount};
  const tap=g.analyser();
  result.sharedTap=tap.context===g.context && tap===g.analyser();
  await track.applyConstraints({noiseSuppression:true});
  result.enabled=g.engine;
  result.confirmed=track.getSettings().noiseSuppression===true &&
     (g.engine==='RNNoise' || audio.getAudioTracks()[0].getSettings().noiseSuppression===true);
  const values=new Float32Array(tap.fftSize);
  let sum=0;
  for(let i=0;i<56;i++){
    await new Promise(r=>setTimeout(r,40));tap.getFloatTimeDomainData(values);
    for(const v of values)sum+=v*v;
  }
  result.rms=Math.sqrt(sum/(values.length*56));
  g.setLevel(70);
  try { await track.applyConstraints({noiseSuppression:false});result.after=g.engine; }
  catch(error) { if(error.name!=='ReopenAudio')throw error;result.after=error.name; }
  track.stop();
  result.stopped=g.context.state==='closed'&&audio.getTracks().every(x=>x.readyState==='ended');
  return result;
}"""
def run(out):
    result={}
    with Fixture(turn=False) as f,browser() as app:
        for enabled,block in [(False,False),(True,False),(True,True)]:
            p=client(app,prefs={'voxora-noise':'0'})
            requests=[]
            def route(r):
                requests.append(True)
                if block:r.abort()
                else:r.continue_()
            p.route("**/rnnoise.wasm",route)
            open_lobby(p,f.origin)
            data=p.evaluate(probe,enabled)
            assert not p.faults,p.faults
            data['requests']=len(requests)
            print(data,flush=True)
            assert data['initial']==('Off' if not enabled else 'System' if block else 'RNNoise')
            assert data['enabled']==('System' if block else 'RNNoise')
            assert data['after'] in ('Off','ReopenAudio') and data['confirmed'] and data['stopped'] and data['sharedTap'] and data['rms']>0
            result['browserFallback' if block else 'enabled' if enabled else 'lazy']=data
            p.context.close()
    Path(out).write_text(json.dumps(result,indent=2)+'\n')

if __name__=='__main__':run(sys.argv[1])

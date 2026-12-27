"""Regression for the output dropout across 100%. Use real remote speech.
The analyser has no output connection. It only samples the stream actually
assigned to the listening element, upstream of the volume/muted attributes.
"""
import json,argparse,hashlib
from pathlib import Path
from local import browser,open_lobby,create,join,wait_audio,until
from compat_clients import continuous_speech,ORIGINAL
from fixture import Fixture
from video_clients import instrumented
from voice_checks import observe
CHECK=r"""async threshold=>{
 const pc=[...__qaPeers].find(p=>p.connectionState==='connected');
 const t=pc.getTransceivers().find(t=>t.receiver.track.kind==='audio');
 const audio=[...__sounds].find(a=>!a.autoplay&&a.srcObject?.getAudioTracks().length);
 const keeper=[...__sounds].filter(a=>a.autoplay&&a.srcObject&&a.muted&&!a.paused).length;
 if(!audio)throw Error('No audio renderer');
 const ctx=window.__tap||=new AudioContext();
 if(ctx.state==='suspended')await ctx.resume();
 const stream=audio.srcObject;
 const raw=stream.getAudioTracks()[0]===t.receiver.track;
 const source=ctx.createMediaStreamSource(stream), analyser=ctx.createAnalyser();
 analyser.fftSize=2048;
 source.connect(analyser);
 const samples = new Float32Array(analyser.fftSize);
 let sum=0, paused=0, minVolume=1, muted=0;
 const read=async()=>[...(await pc.getStats()).values()].find(r=>r.type==='inbound-rtp'&&r.kind==='audio'&&r.mid===t.mid);
 const first=await read();
 const n=30;
 for(let i=0;i<n;i++){
    await new Promise(resolve=>setTimeout(resolve,40));
    analyser.getFloatTimeDomainData(samples);
    minVolume=Math.min(minVolume,audio.volume);
    if(audio.paused)++paused;
    if(audio.muted)++muted;
    for(const v of samples)sum+=v*v;
 }
 source.disconnect();analyser.disconnect();
 const end=await read();
 return {threshold,raw,keeper,n,paused,muted,minVolume,volume:audio.volume,
    rms:+Math.sqrt(sum/(samples.length*n)).toFixed(6),
    rx:end.packetsReceived-first.packetsReceived,
    energy:+(end.totalAudioEnergy-first.totalAudioEnergy).toFixed(7),
    samples:end.totalSamplesReceived-first.totalSamplesReceived,
    unchanged:audio.srcObject===stream};
}"""

def exercise(server,original):
    with browser(continuous_speech) as app:
        a,b=[instrumented(app,prefs={'voxora-room-view':'grid','voxora-level-peers':'0'}) for _ in range(2)]
        for p in [a,b]:
            p.set_default_timeout(20000)
            p.add_init_script(script=observe)
        open_lobby(a,server.origin)
        create(a)
        join(b,a.url)
        for p in [a,b]:wait_audio(p,25000)
        if original:
            fader=a.locator('input[data-volume]').first
        else:
            if not a.is_visible('#vnMix'):a.click('#vnMixButton')
            fader=a.locator('[data-mix-user] input[type=range]').first
        fader.wait_for(state='attached')
        def turn(values):
            fader.evaluate("""(x,values)=>{for(const n of values){x.value=String(n);
               x.dispatchEvent(new Event('input',{bubbles:true}));
               x.dispatchEvent(new Event('change',{bubbles:true}))}}""",values)
        records=[]
        for values in [[100],[54],[125],[99],[120],[73],[150,64,159,51,141],[100],[42],[0],[88]]:
            turn(values)
            a.wait_for_timeout(140)
            rec=a.evaluate(CHECK,values[-1])
            rec['steps']=len(values)
            print('original' if original else 'next',rec,flush=True)
            records.append(rec)
        assert not a.faults and not b.faults
        a.evaluate("()=>__tap.close()")
        a.click('#leave')
        b.click('#leave')
        return records

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('output',type=Path)
    parser.add_argument('--baseline',type=Path)
    parser.add_argument('--public',type=Path,default=Path(__file__).resolve().parents[1]/'public')
    args=parser.parse_args()
    report={}
    if args.baseline:
        assert hashlib.sha256((args.baseline/'app.js').read_bytes()).hexdigest()==ORIGINAL
        with Fixture(public=args.baseline) as f:report['original']=exercise(f,True)
    with Fixture(public=args.public) as f:report['next']=exercise(f,False)
    args.output.write_text(json.dumps(report,indent=2)+'\n')
    for rec in report['next']:
        assert rec['unchanged'] and not rec['paused'] and not rec['muted'],rec
        if rec['threshold']:
            assert rec['volume']>0 and rec['rms']>.0001 and rec['rx']>0,rec
        else:assert rec['volume']==0,rec
        if not rec['raw']:assert rec['keeper']==1,rec
        else:assert rec['keeper']==0,rec

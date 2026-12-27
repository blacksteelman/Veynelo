"""Real VPx/H264 and Opus under reduced local TURN capacity, then recovery.

The same scripts run on the original release and on the working tree. The
manual peer volume preference isolates receiver gain from network behaviour.
Only aggregate RTCStats, not signalling data or user identifiers, are kept.
"""
import os,json,argparse,time,hashlib,statistics
from dataclasses import asdict
from pathlib import Path
from relay_conditions import Impaired,Conditions
from local import browser,open_lobby,create,join,wait_audio
from compat_clients import continuous_speech,ORIGINAL
from voice_checks import observe,audible
from voice_clients import capture as speech
from video_clients import instrumented,watch,start,capture,summaries,measure_frames

CAPS=r"""()=>{
  const pc=[...__qaPeers].find(pc=>pc.connectionState==='connected');
  const sender=pc?.getSenders().find(s=>s.track?.kind==='video');
  const params=sender?.getParameters(),e=params?.encodings[0];
  const s=window.__voxoraDebug.screenStats?.()?.find(x=>x.direction==='send');
  return {bitrate:e?.maxBitrate,fps:e?.maxFramerate,scale:e?.scaleResolutionDownBy,
    preference:params?.degradationPreference,priority:e?.priority,
    inputHeight:sender?.track?.getSettings()?.height,
    reason:s?.adapted,limit:s?.limit,available:s?.availableKbps,
    rttMs:s?.rttMs,remoteLoss:s?.lossPct};
}"""

# Measure the entire phase. A callback for an older window must not run
# again once a new window starts. Absent captureTime remains unmeasured.
EXTRA=r"""async()=>{
 const pc=[...__qaPeers].find(pc=>pc.connectionState==='connected');
 const rx=pc?.getReceivers().find(s=>s.track?.kind==='video');
 const stats=[...(await pc.getStats()).values()].find(s=>s.kind==='video'&&s.type==='inbound-rtp');
 return {target:rx?.jitterBufferTarget, total:stats?.totalFreezesDuration};
}"""

def sample(f,a,b,label,seconds,conditions):
    f.condition=conditions
    before=dict(f.counts)
    b.evaluate(measure_frames,4096)
    x=b.evaluate(EXTRA)
    sources=a.evaluate(capture,'outbound')
    sinks=b.evaluate(capture,'inbound')
    talk=speech([a,b],seconds)
    out=a.evaluate(capture,'outbound')
    inc=b.evaluate(capture,'inbound')
    sender=summaries(sources,out,'outbound')[0]
    receiver=summaries(sinks,inc,'inbound')[0]
    y=b.evaluate(EXTRA)
    receiver['hint']=y.get('target')
    if x.get('total') is not None and y.get('total') is not None:
        receiver['freezeMs']=round(1000*(y['total']-x['total']))
    times=inc['captureToPresentationMs']
    receiver['timedFrames']=len(times)
    if len(times)>1:receiver['captureToPresentationMsP95']=round(statistics.quantiles(times,n=20,method='inclusive')[-1],1)
    for key in ('freezeCount','nackCount','pliCount'):
        earlier=sinks['peers'][0].get(key)
        later=inc['peers'][0].get(key)
        if earlier is not None and later is not None:receiver[key]=later-earlier
    counts={k:n-before[k] for k,n in f.counts.items()}
    row={'step':label,'policy':asdict(conditions),'forwarder':counts,
         'voice':talk,'sender':sender,'videoConfig':a.evaluate(CAPS),'receiver':receiver}
    print(label,counts,[(v['rttMs'] if 'rttMs' in v else None,v.get('packetsLost'),v.get('target'),v.get('sendCeiling'),v['playback']['signal']) for v in talk],
          receiver['fps'],row['videoConfig'],flush=True)
    return row

def run(tree,path,quick=False,voice_profile='auto',limited=False):
    os.environ['QA_CHROMIUM_FPS']='30'
    with Impaired(public=tree) as f,browser(continuous_speech) as app:
        prefs={'voxora-level-peers':'0','voxora-room-view':'compact','voxora-audio-quality':voice_profile}
        a,b=[instrumented(app,prefs=prefs) for _ in range(2)]
        for p in [a,b]:
            p.add_init_script(script=observe)
            p.set_default_timeout(24000)
        open_lobby(a,f.origin)
        create(a,'Расстояние')
        join(b,a.url)
        for p in (a,b):wait_audio(p,24000)
        started=time.monotonic()
        start(a,720,30)
        watch(a);watch(b)
        order=bool(a.locator('#vnViews').count())
        if not order:assert hashlib.sha256((tree/'app.js').read_bytes()).hexdigest()==ORIGINAL
        result={'browser':app.version,'updated':order,'audioProfile':voice_profile,
          'startToVideoMs':round(1000*(time.monotonic()-started)),
          'scope':'Disposable loopback-only TURN TCP. Controlled delay and loss of complete channel frames downstream in both directions. Virtual WAV microphone, software capture requested 720p30, manual peer gain.',
          'steps':[]}
        a.wait_for_timeout(2500)
        normal=Conditions()
        poor=Conditions(delay_ms=114,jitter_ms=41,drop_every=16,rate_kbps=750,queue_ms=115)
        cases=[('clean',6,normal),('limited',7,poor),('sustained',10,poor),
               ('cleared',11,normal),('stable',14,normal),('restore',10,normal)]
        if quick:cases=cases[:2]
        elif limited:cases=cases[:4]
        for label,duration,stage in cases:
            result['steps'].append(sample(f,a,b,label,duration,stage))
            path.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
        a.click('#shareScreen')
        for p in [a,b]:
            p.wait_for_selector('#screenStage',state='hidden')
        for p in [b,a]:p.click('#leave')
        result['errors']=[*f.faults,*a.faults,*b.faults]
        assert not result['errors']
        result['stopped']=True
        path.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
        initial,limited=result['steps'][:2]
        assert all(s['forwarder']['channels']>0 for s in result['steps'])
        assert limited['forwarder']['discard']>0
        assert initial['receiver']['fps']>0
        if quick:return
        assert result['steps'][-1]['receiver']['fps']>0
        if not order:return
        for s in result['steps']:
            for v in s['voice']:
                assert v.get('route')=='relay' and v['packetsReceived'] and audible(v),v
        if voice_profile=='auto':
            assert min(v['sendCeiling'] for s in result['steps'][1:4] for v in s['voice'])<max(v['sendCeiling'] for v in initial['voice'])
        assert any(s['videoConfig'].get('reason') for s in result['steps'][1:4])
        assert min(s['videoConfig']['bitrate'] for s in result['steps'])<initial['videoConfig']['bitrate']

if __name__=='__main__':
    arg=argparse.ArgumentParser()
    arg.add_argument('output',type=Path)
    arg.add_argument('--public',type=Path,default=Path(__file__).resolve().parents[1]/'public')
    arg.add_argument('--quick',action='store_true')
    arg.add_argument('--limited',action='store_true')
    arg.add_argument('--voice-profile',choices=['auto','balanced'],default='auto')
    x=arg.parse_args()
    run(x.public,x.output,x.quick,x.voice_profile,x.limited)

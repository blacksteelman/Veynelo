"""Two independent VEYNELO clients. Local disposable Rust room and loopback TURN.
Capture counter deltas from the actual voice transceiver only. No SDP, IDs or keys saved.
"""
import json,sys,time,argparse
from pathlib import Path
from local import browser,open_lobby,join,create,wait_audio,until,validate
from video_clients import instrumented
from voice_checks import controls,observe,begin_taps,end_taps,audible

SNAP = r"""async()=>{
  const pc=[...window.__qaPeers].find(x=>x.connectionState==='connected');
  if(!pc)return null;
  const voice=pc.getTransceivers().find(t=>t.receiver.track.kind==='audio');
  const report=await pc.getStats(), all=Array.from(report.values());
  const rt=key=>all.find(x=>x.kind==='audio'&&x.mid===voice.mid&&x.type===key+'-rtp');
  const tx=rt('outbound'),rx=rt('inbound');
  if(!tx||!rx)return null;
  const pair=report.get(all.find(x=>x.type==='transport')?.selectedCandidatePairId);
  const settings=voice.sender.track?.getSettings()||{};
  return {time:rx.timestamp,packetsReceived:rx.packetsReceived,received:rx.bytesReceived,
    sent:tx.bytesSent,packetsSent:tx.packetsSent,packetsLost:rx.packetsLost,
    jitter:rx.jitter,energy:rx.totalAudioEnergy,seconds:rx.totalSamplesDuration,
    concealed:rx.concealedSamples,silentConcealed:rx.silentConcealedSamples,samples:rx.totalSamplesReceived,
    concealmentEvents:rx.concealmentEvents,inserted:rx.insertedSamplesForDeceleration,
    removed:rx.removedSamplesForAcceleration,delay:rx.jitterBufferDelay,count:rx.jitterBufferEmittedCount,
    jitterTarget:rx.jitterBufferTargetDelay,voiceEnabled:voice.sender.track?.enabled,
    rate:settings.sampleRate,noiseSuppression:settings.noiseSuppression,agc:settings.autoGainControl,aec:settings.echoCancellation,
    sendCodec:report.get(tx.codecId)?.mimeType,recvCodec:report.get(rx.codecId)?.mimeType,
    fec:/useinbandfec=1/.test(report.get(tx.codecId)?.sdpFmtpLine||''),route:report.get(pair?.localCandidateId)?.candidateType,
    rtt:pair?.currentRoundTripTime, sendCeiling:voice.sender.getParameters()?.encodings?.[0]?.maxBitrate,
    target:voice.receiver.jitterBufferTarget};
}"""
ENABLED = """()=>[...window.__qaPeers].find(x=>x.connectionState==='connected')?.getTransceivers()
    .find(x=>x.receiver.track.kind==='audio')?.sender.track?.enabled"""
ON="()=>("+ENABLED+")()===true"
OFF="()=>("+ENABLED+")()===false"

def capture(pages,duration,*,during=None):
    for p in pages:until(p,"async()=>Boolean(await ("+SNAP+")())")
    begin_taps(pages)
    before=[p.evaluate(SNAP) for p in pages]
    if during:during()
    if duration:pages[0].wait_for_timeout(int(duration*1000))
    after=[p.evaluate(SNAP) for p in pages]
    results=end_taps(pages)
    result=[]
    for a,b,played in zip(before,after,results):
        assert a and b
        d={k:round(b[k]-a[k],8) for k in ['time','sent','received','packetsSent','packetsReceived','packetsLost','energy',
            'count','delay','concealed','silentConcealed','samples','concealmentEvents','seconds','jitterTarget','inserted','removed'] if k in a and k in b}
        s={k:v for k,v in b.items() if k not in d and k not in ('jitter','rtt')}
        s.update({k:v for k,v in d.items() if k not in ('count','delay','time','sent','received','jitterTarget')})
        s['intervalSec']=round(d['time']/1000,2)
        for name in ('sent','received'):s[name+'Kbps']=round(8*d[name]/d['time'],1)
        for name in ('jitter','rtt'):
            if name in b:s[name+'Ms']=round(b[name]*1000,2)
        if d.get('count'):
            s['jitterBufferMs']=round(d['delay']/d['count']*1000,2)
            if 'jitterTarget' in d:s['jitterBufferTargetMs']=round(d['jitterTarget']/d['count']*1000,2)
        s['playback']=played
        result.append(s)
    return result

def listen(p):
    if not p.evaluate(ENABLED):p.locator('#mute').first.click()
    until(p,ON)

def run(base,output,seconds=14,extended=False):
    validate(base)
    with browser() as app:
        prefs={'voxora-level-peers':'0'} if extended else {}
        a,b=pages=[instrumented(app,prefs=prefs),instrumented(app)]
        for p in pages:p.add_init_script(script=observe)
        initial=time.monotonic()
        open_lobby(a,base)
        create(a,'Акустика','Мира')
        start=time.monotonic()
        join(b,a.url,'Роман')
        for p in pages:wait_audio(p)
        result={'browser':app.version,'fixture':'48 kHz mono (flite) · Chromium virtual devices',
                'joinToTwoWayMs':round((time.monotonic()-start)*1000)}
        for p in pages:listen(p)
        a.wait_for_timeout(1900)
        result['twoWay']=capture(pages,seconds)
        result['next']=a.locator('#vnViews').count()>0
        print('connected',result,flush=True)
        for m in result['twoWay']:
            assert m['sendCodec'].lower()==m['recvCodec'].lower()=='audio/opus'
            assert m['packetsSent']>0 and m['packetsReceived']>0
            if result['next']:assert audible(m),m
        if extended:controls(pages,result,SNAP,ON,OFF,capture)
        result['errors']=[p.faults for p in pages]
        assert not any(result['errors']),result['errors']
        result['durationSec']=round(time.monotonic()-initial,1)
        Path(output).write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')
        print('passed',flush=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('origin')
    parser.add_argument('output')
    parser.add_argument('--seconds',type=float,default=14)
    parser.add_argument('--controls',action='store_true')
    args=parser.parse_args()
    run(args.origin,args.output,args.seconds,args.controls)

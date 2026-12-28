"""Estimate digital speech lag from live microphone sender and playout inputs.

No recording, SDP, identifiers or real microphones. Each receiver is compared
against the *other* Chromium profile. Only aggregate correlations leave QA.
"""
import argparse
import json
import math
import hashlib
import tempfile
import shutil
import statistics
from pathlib import Path
from fixture import HERE
from local import browser, open_lobby, create, join, wait_audio
from video_clients import instrumented
from voice_clients import listen, capture
from voice_checks import observe
from compat_clients import continuous_speech
from relay_conditions import Conditions, Impaired


READY = r"""()=>{
  const a=[...window.__sounds].find(s=>s.srcObject?.getAudioTracks().length&&!s.autoplay);
  const pc=[...window.__qaPeers].find(p=>p.connectionState==='connected');
  const voice=pc?.getTransceivers().find(t=>t.receiver.track.kind==='audio');
  const raw=a?.srcObject?.getAudioTracks()[0]===voice?.receiver.track;
  return {ready:!!a&&!a.paused&&!a.muted&&a.volume>0&&!!voice?.sender.track?.enabled,
        audio:!!a,paused:a?.paused,muted:a?.muted,silent:a?.volume===0,
        renderer:!a?'none':raw?'raw':'processed',mic:!!voice?.sender.track?.enabled};
}"""
SETUP = r"""async()=>{
  const a=[...window.__sounds].find(s=>s.srcObject?.getAudioTracks().length&&!s.autoplay);
  const pc=[...window.__qaPeers].find(p=>p.connectionState==='connected');
  const voice=pc.getTransceivers().find(t=>t.receiver.track.kind==='audio');
  if (!a || a.paused || a.muted || !voice?.sender.track?.enabled) throw Error('Voice missing');
  const out=voice.sender.track, decoded=voice.receiver.track;
  let received=a.srcObject, swaps=0;
  const ctx=new AudioContext({sampleRate:48000,latencyHint:'interactive'});
  await ctx.resume();
  await ctx.audioWorklet.addModule('/playout-meter.js');
  const meter=new AudioWorkletNode(ctx,'qa-playout-meter',{numberOfInputs:4,numberOfOutputs:1});
  const sending=ctx.createMediaStreamSource(new MediaStream([out]));
  const decodedInput=ctx.createMediaStreamSource(new MediaStream([decoded]));
  let playing=ctx.createMediaStreamSource(received);
  const control=ctx.createDelay(1);
  control.delayTime.value=.080;
  sending.connect(meter,0,0);
  decodedInput.connect(meter,0,1);
  playing.connect(meter,0,3);
  sending.connect(control).connect(meter,0,2);
  // The node emits zero samples. Application playback is untouched.
  meter.connect(ctx.destination);
  const frames=[];
  meter.port.onmessage=({data})=>{
    const now=performance.timeOrigin+performance.now();
    frames.push({values:data,origin:now-ctx.currentTime*1000});
    if (a.srcObject && a.srcObject!==received) {
      playing.disconnect();
      received=a.srcObject;
      playing=ctx.createMediaStreamSource(received);
      playing.connect(meter,0,3);
      ++swaps;
    }
  };
  window.finishMeter=async()=>{
    const outcome={rate:ctx.sampleRate,frames,
      swaps,sameReceiver:decoded===voice.receiver.track, sameSender:out===voice.sender.track,
      playing:!a.muted&&!a.paused && a.volume>0, micActive:out.enabled};
    meter.port.close();
    for (const n of [meter,sending,decodedInput,playing,control]) n.disconnect();
    await ctx.close();
    delete window.finishMeter;
    return outcome;
  };
}"""


def estimate(a, b, interval, shift, span=(-60, 550)):
    # At 48 kHz a Chromium render quantum is 2 2/3 ms. Use non-overlapping
    # 3 s windows. Correlation is normalized, not a measure of perceived MOS.
    width = round(3000 / interval)
    margins = [round((n-shift)/interval) for n in span]
    first = max(0, -margins[0])
    stop = min(len(a), len(b)-margins[1])
    intervals = []
    for start in range(first,stop-width+1,width):
        ref = a[start:start+width]
        if ref.count(None)>.015*len(ref) or not any(v is not None and v>-52 for v in ref):
            continue
        scores = []
        for i in range(*margins):
            try:
                tail = b[start+i:start+i+width]
                if None in ref or None in tail:
                    pairs=[(x,y) for x,y in zip(ref,tail) if x is not None and y is not None]
                    if len(pairs)<width*.98:
                        continue
                    corr = statistics.correlation(*zip(*pairs))
                else:
                    corr = statistics.correlation(ref,tail)
            except statistics.StatisticsError:
                continue
            scores.append((corr,shift+i*interval))
        if not scores:
            continue
        peak, lag = max(scores)
        second = max((r for r,t in scores if abs(t-lag)>60), default=-1)
        intervals.append({'delayMs':round(lag,2), 'correlation':round(peak,4),
                          'confidenceGap':round(peak-second,4),
                          'accepted':peak>=.50 and peak-second>.10})
    accepted = [x['delayMs'] for x in intervals if x['accepted']]
    return {'segments':intervals,'accepted':len(accepted),
            'medianMs':round(statistics.median(accepted),2) if accepted else None}


def decode(item):
    state={k:v for k,v in item.items() if k!='frames'}
    print('meter',state,flush=True)
    intervals = item['frames']
    rate = item['rate']
    offsets = [row['origin'] for row in intervals]
    q = statistics.quantiles(offsets,n=20,method='inclusive')
    first=intervals[0]['values'][0]
    start = statistics.median(offsets)+first*1000/rate
    length = 128*1000/rate
    signals = [[],[],[],[]]
    missing=0
    for message in intervals:
        values=message['values']
        for index in range(0,len(values),5):
            slot=(values[index]-first)/128
            assert int(slot)==slot and slot>=len(signals[0])
            gap=int(slot)-len(signals[0])
            missing+=gap
            for channel in range(4):
                signals[channel].extend([None]*gap)
                value=values[index+1+channel]
                signals[channel].append(max(-60,20*math.log10(max(1e-6,value))))
    timing = {'stable':all(item[k] for k in ['sameReceiver','sameSender','micActive','playing']), 'sampleRate':rate, 'quantumMs':round(length,4),
              'playerStreamChanges':item['swaps'],'missingQuanta':missing,'clockSpreadP95MinusP05Ms':round(q[18]-q[0],2)}
    return signals, start, length, timing


def measure(f, app, impaired, settings):
    pages = [instrumented(app,prefs=settings),instrumented(app,prefs=settings)]
    a, b = pages
    for p in pages:
        p.add_init_script(script=observe)
    open_lobby(a, f.origin)
    create(a, 'Задержка голоса', 'Таня')
    join(b, a.url, 'Егор')
    for p in pages:
        wait_audio(p, 22000)
        listen(p)
    if impaired:
        f.condition = Conditions(delay_ms=62,jitter_ms=18,drop_every=0,rate_kbps=0,queue_ms=0)
    a.wait_for_timeout(2800)
    result = {'updated':bool(a.locator('#vnViews').count()), 'browser':app.version,
              'impaired':impaired, 'preflight':[p.evaluate(READY) for p in pages], 'directions':[]}
    print('players', result['preflight'],flush=True)
    if not all(v['ready'] for v in result['preflight']):
        # Still measure received packets and the independent playback probe.
        result['rejectedBeforeMeasurement']=capture(pages,11.5)
        for p in pages:
            assert not p.faults
            p.context.close()
        return result
    for p in pages:
        p.evaluate(SETUP)
    parts = capture(pages, 11.5)
    records = [decode(p.evaluate("()=>finishMeter()")) for p in pages]
    for p in pages:
        assert not p.faults
        p.context.close()
    for i,(channels,origin,quantum,clock) in enumerate(records):
        target, target_origin, step, _ = records[1-i]
        assert step==quantum
        control = estimate(channels[0],channels[2],quantum,0,span=(0,155))
        decoded = estimate(channels[0],target[1],quantum,target_origin-origin)
        rec = estimate(channels[0],target[3],quantum,target_origin-origin)
        row = parts[1-i]
        result['directions'].append({'clock':clock, 'control':control, 'decoded':decoded, 'playout':rec,
            'receiver':{key:row.get(key) for key in ('packetsReceived','packetsLost','concealed',
                'jitterBufferMs','rttMs','samples','route','target','recvCodec','receivedKbps','playback')}})
        print('lag',i,rec['medianMs'],rec['accepted'],'control',control['medianMs'],
              'spread',clock['clockSpreadP95MinusP05Ms'],row['route'],flush=True)
    return result


def validate(result):
    assert len(result['directions'])==2,'One or both players not ready'
    for d in result['directions']:
        assert d['receiver']['route']=='relay' and d['receiver']['packetsReceived']>0
        assert d['control']['accepted']>=2 and abs(d['control']['medianMs']-80)<=3
        assert d['decoded']['accepted']>=2, d['decoded']
        assert d['playout']['accepted']>=2, d['playout']
        tap=d['receiver']['playback']
        assert d['clock']['stable'] and tap['signal']>0 and not any(tap[k] for k in ('muted','paused','missing'))
        assert d['clock']['clockSpreadP95MinusP05Ms']<25
        assert d['clock']['missingQuanta']<40


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('out', type=Path)
    parser.add_argument('--public', type=Path, default=HERE/'public')
    parser.add_argument('--delay',action='store_true')
    parser.add_argument('--manual',action='store_true')
    parser.add_argument('--stereo',action='store_true')
    args = parser.parse_args()
    settings={'voxora-room-view':'grid'}
    if args.stereo:
        settings.update({'voxora-room-view':'field','veynelo-circle-stereo':'1','voxora-field-hint':'1'})
    if args.manual:settings['voxora-level-peers']='0'
    # Worklet requests are not intercepted by every Playwright build.
    # Serve the extra meter only in a temporary copy of the selected tree.
    with tempfile.TemporaryDirectory() as tmp:
        public=Path(tmp)/'public'
        shutil.copytree(args.public, public)
        shutil.copyfile(HERE/'qa/playout-meter.js', public/'playout-meter.js')
        with Impaired(public=public) as f, browser(speech=continuous_speech) as app:
            result=measure(f,app,args.delay,settings)
    result.update(method='RMS envelope cross-correlation from outbound speech track to remote playout stream, 3s windows. Virtual speech, loopback TURN/TCP. No physical outputs.',
                  automaticLevel=not args.manual, stereo=args.stereo,
                  appSHA256=hashlib.sha256((args.public/'app.js').read_bytes()).hexdigest())
    result['accepted']=False
    try:
        validate(result)
        result['accepted']=True
    finally:
        args.out.write_text(json.dumps(result,indent=2)+'\n')

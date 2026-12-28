"""Validate and summarise .41/Next playout trials. No audio or secrets."""
import argparse
import json
import re
import statistics
from pathlib import Path

CASES={
    'oldmanual':'17.0.41 · вручную','manual':'NEXT · вручную',
    'oldauto':'17.0.41 · автовыравнивание','automatic':'NEXT · автовыравнивание',
    'stereo':'NEXT · стерео и автовыравнивание',
    'olddelay':'17.0.41 · вручную, задержка','delay':'NEXT · вручную, задержка',
    'delayedauto':'NEXT · авто, задержка'
}
def med(values):
    a=[v for v in values if v is not None]
    return round(statistics.median(a),2) if a else None

def rejection(data):
    issues=[]
    if len(data['directions'])!=2:issues.append('playerNotReady')
    for d in data['directions']:
        r=d['receiver']
        if r.get('route')!='relay' or not r['packetsReceived']:issues.append('noRTP')
        c=d['control']
        if c['accepted']<2 or abs(c['medianMs']-80)>3:issues.append('calibration')
        if min(d['decoded']['accepted'],d['playout']['accepted'])<2:issues.append('correlation')
        tap=r['playback']
        if not d['clock']['stable'] or not tap['signal'] or any(tap[k] for k in ('paused','muted','missing')):
            issues.append('playback')
        if d['clock']['clockSpreadP95MinusP05Ms']>=25:issues.append('clockSpread')
        if d['clock']['missingQuanta']>=40:issues.append('clockGaps')
    return sorted(set(issues))

def summarize(folder):
    data={k:[] for k in CASES}
    excluded={}
    hashes={'old':set(),'new':set()}
    for p in sorted(folder.glob('*.json')):
        m=re.fullmatch('([a-z]+)([0-9]+)',p.stem)
        if not m:continue
        case=m.group(1)
        v=json.loads(p.read_text())
        old=case.startswith('old')
        assert (case=='stereo')==v['stereo']
        assert ('delay' in case)==v['impaired']
        assert (case.endswith('manual') or case.endswith('delay'))!=v['automaticLevel']
        assert old!=v['updated']
        hashes['old' if old else 'new'].add(v['appSHA256'])
        reasons=rejection(v)
        assert v['accepted']==(not reasons),p
        if reasons:excluded[p.name]=reasons
        data[case].append(v)
    result={}
    for case,all_runs in data.items():
        if not all_runs:continue
        valid=[row for row in all_runs if row['accepted']]
        observations=[d for row in valid for d in row['directions']]
        receivers=[r for row in all_runs for r in row.get('rejectedBeforeMeasurement',
                                   [e['receiver'] for e in row['directions']])]
        assert len(receivers)==2*len(all_runs)
        assert all(r['recvCodec']=='audio/opus' for r in receivers)
        taps=[r['playback'] for r in receivers]
        pause=sum(t['paused'] for t in taps)
        checks=sum(t['reads'] for t in taps)
        result[case]=dict(name=CASES[case],runs=len(all_runs),accepted=len(valid),
            medianToReceiverMs=med(d['decoded']['medianMs'] for d in observations),
            medianToPlayerMs=med(d['playout']['medianMs'] for d in observations),
            addedProcessingMs=med(d['playout']['medianMs']-d['decoded']['medianMs'] for d in observations),
            controlMs=med(d['control']['medianMs'] for d in observations),
            minCorrelation=min((q['correlation'] for d in observations for q in d['playout']['segments'] if q['accepted']),default=None),
            acceptedWindows=sum(d['playout']['accepted'] for d in observations),
            allRuns=dict(pausedChecks=pause,checks=checks,pausedPercent=round(100*pause/checks,3),
                maxPlaybackCheckGapMs=max(t['longestPlayCheckMs'] for t in taps),
                meanRMS=round(statistics.mean(t['rms'] for t in taps),6),
                medianJitterBufferMs=med(r['jitterBufferMs'] for r in receivers),
                packetsReceived=sum(r['packetsReceived'] for r in receivers),
                packetsLost=sum(r['packetsLost'] for r in receivers),
                bitrateKbps=med(r['receivedKbps'] for r in receivers),rttMs=med(r['rttMs'] for r in receivers)))
    print('case'.ljust(14),'pass/total', 'receiver / player (ms)', 'paused / checked', 'max check gap')
    for k,r in result.items():
        signal=r['allRuns']
        print(k.ljust(14),str(r['accepted'])+'/'+str(r['runs']),'     ',r['medianToReceiverMs'],r['medianToPlayerMs'],
              '          ',signal['pausedChecks'],signal['checks'],'       ',signal['maxPlaybackCheckGapMs'])
    print('exclusions',excluded)
    return dict(cases=result,excluded=excluded,appSHA256={k:sorted(v) for k,v in hashes.items()})

if __name__=='__main__':
    arg=argparse.ArgumentParser()
    arg.add_argument('folder',type=Path)
    arg.add_argument('--summary',type=Path)
    opts=arg.parse_args()
    out=summarize(opts.folder)
    if opts.summary:opts.summary.write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')

"""Validate screen + capture audio + speech trials and summarize per window.

    python3 qa/tab_policy_report.py results-a [results-b ...] --out matrix.json

Separate the program SSRC from mic audio. An A/V marker is not a measurement
of mouth-to-ear delay. Absence of timing feedback remains null.
"""
import argparse
import json
from pathlib import Path
from tab_report import read_trials,aggregate,median,STAGES

def collect(folders):
    measurements=[]
    hashes={}
    monitors={}
    for folder in folders:
        subset=read_trials(folder)
        seen={}
        for rec in subset:
            id=rec['id']
            if id not in seen:
                data=json.loads((folder/(id+'.json')).read_text())
                assert data['trial']['policy']==rec['variant']
                trace=data['trial']['scriptSHA256']
                if data['trial'].get('monitor'):
                    monitor=data['trial']['monitor']
                    assert monitors.setdefault(rec['variant'],monitor)==monitor
                assert hashes.setdefault(rec['variant'],trace)==trace, 'Different source in one variant'
                seen[id]={v['step']:v for v in data['steps']}
            phase=seen[id][rec['step']]
            program=phase['programAudio']
            assert program['trackMatched'] and program['playing']
            assert program['packets']>0 and program['energy']>0
            for key in ['sendKbps','receivedKbps','jitterBufferMs','lossPct','concealedPct']:
                rec['program_'+key]=program.get(key)
            rec['program_limitKbps']=program['capsEnd']['program'].get('kbps')
            rec['voice_signal']=rec['voiceSignals']==2
            rec['source']=folder.name
        assert subset
        measurements.extend(subset)
    labels=sorted({(x['policy'],x['variant']) for x in measurements})
    summary=[]
    for profile,name in labels:
        for stage in STAGES:
            cell=aggregate(measurements,profile,name,stage)
            assert cell
            matches=[x for x in measurements if
                (x['policy'],x['variant'],x['step'])==(profile,name,stage)]
            assert len(matches)==cell['n']
            for k in matches[0]:
                if k.startswith('program_'):cell[k]=median(item[k] for item in matches)
            cell['bothVoices']=sum(item['voice_signal'] for item in matches)
            cell['raster']={str(h):sum(item['height']==h for item in matches)
                          for h in sorted(set(item['height'] for item in matches if item['height']))}
            summary.append(cell)
    return dict(sources=hashes,monitors=monitors,windows=measurements,summary=summary)

def show(data,stages):
    keys=['policy','variant','step','n','fps','callbacks','frozenMs','medianMs','absoluteOffsetMs',
          'contrast2','contrast4','voiceLossPercent','concealedPercent','voiceBufferMs',
          'program_receivedKbps','program_concealedPct','program_jitterBufferMs','bothVoices','raster']
    print(' '.join(keys))
    for s in data['summary']:
        if s['step'] in stages:print(' '.join(map(str,[s[k] for k in keys])))

if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('folder',type=Path,nargs='+')
    cli.add_argument('--stages',choices=STAGES,nargs='+',default=['sustained'])
    cli.add_argument('--out',type=Path)
    args=cli.parse_args()
    if not __debug__:cli.error('Checks required')
    report=collect(args.folder)
    if args.out:args.out.write_text(json.dumps(report,indent=2)+'\n')
    show(report,args.stages)

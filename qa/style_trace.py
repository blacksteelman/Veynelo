"""Profiling helper for locally captured pacing.py traces.

Raw traces may contain invitation URLs and belong outside the project.
This reports numeric costs for known event types only. Keep the regular
measurement free of tracing overhead and do not compare the two directly.
"""
import argparse,bisect,json,re
from collections import defaultdict
from pathlib import Path
from benchmark import dist

TYPES='UpdateLayoutTree Layout PrePaint Paint Layerize Commit RunTask FunctionCall FireAnimationFrame TimerFire HitTest EventDispatch RunMicrotasks'.split()
def summarize(path):
    trace=json.loads(path.read_bytes())['traceEvents']
    points=sorted([(e['ts'],e['pid'],e['tid']) for e in trace if e.get('cat')=='blink.user_timing' and
                    re.fullmatch(r'switch\d+',e.get('name',''))])
    assert len(points)==10 and len({s[1:] for s in points})==1
    stamps=[t for t,*_ in points]
    primary=points[0][1:]
    by=defaultdict(lambda:defaultdict(list))
    elements=defaultdict(list)
    for event in trace:
        kind=event['name']
        if kind not in TYPES or event['ph']!='X' or primary!=(event['pid'],event['tid']):continue
        start=event['ts']
        i=bisect.bisect_right(stamps,start)-1
        if i<0:
            if start<stamps[0]-1_500_000:continue
            window='conversation'
        elif start-stamps[i]<100_000:
            window='openChat' if i%2==0 else 'closeChat'
        else:window='between'
        by[window][kind].append(event['dur']/1000)
        if kind=='UpdateLayoutTree':elements[window].append(event['args']['elementCount'])
    output={}
    for phase,kinds in by.items():
        output[phase]=dict(events={k:dict(msTotal=round(sum(v),3),**dist(v)) for k,v in kinds.items()},
                          restyled=dist(elements[phase]),over16ms=sum(t>16.72 for t in kinds['RunTask']))
    return output

def marks(data):
    keys=['UpdateLayoutTree','Layout','Paint','FunctionCall','RunMicrotasks']
    print('phase restyled events>16ms | inclusive ms within window',' '.join(keys))
    for name,row in data.items():
        print(name,row['restyled'],row['over16ms'],*[row['events'].get(k,{}).get('msTotal') for k in keys])

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('trace',type=Path,nargs='+')
    parser.add_argument('--out',type=Path)
    args=parser.parse_args()
    out=[]
    for file in args.trace:
        totals=summarize(file)
        marks(totals)
        out.append(totals)
    if args.out:args.out.write_text(json.dumps(out,indent=2)+'\n')

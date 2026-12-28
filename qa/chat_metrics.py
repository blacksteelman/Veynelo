"""Aggregate locally captured chat_timing runs. No network, no test server."""
import argparse,json,math,statistics
from pathlib import Path

def dist(values):
    data=sorted(values)
    if not data:return None
    return {'n':len(data),'median':round(statistics.median(data),2),
            'p95':round(data[math.ceil(len(data)*.95)-1],2),'max':round(data[-1],2)}

def describe(record,label):
    n=record['messages']
    devices=record['devices']
    result=[]
    for variant in record['source']:
        runs=[r for r in record['samples'] if r['variant']==variant]
        assert runs and all(r['sameTail'] and r['jsErrors']==0 and r['oneEventPerDevice'] for r in runs)
        for run in runs:
            assert len(run['timings'])==n*devices
            assert {(x['i'],x['device']) for x in run['timings']}=={(i,j) for i in range(1,n+1) for j in range(devices)}
            assert len(run['edits'])==devices
            if run.get('expanded'):
                assert run['expanded']['pages']==100 and run['expanded']['rows']>=5000
            if 'requests' in run:
                assert [r['i'] for r in run['requests']]==list(range(1,n+1))
        events=[x for r in runs for x in r['timings']]
        wire=[x for r in runs for x in r.get('requests',[])]
        mutations=[x for r in runs for x in r['edits']]
        summary=dict(source=label,variant=variant,shell=record['source'][variant],n=len(runs),
           seed=record['seed'],devices=devices,submissions=n*len(runs),events=len(events),
           everyEventOnce=True,sharedTail=True,jsErrors=0,
           edits={k:sum(e[k] for e in mutations) for k in mutations[0]},
           visibleArticlePeak=max(max(row) for r in runs for row in r['domMessages']),
           localScrollback=[r.get('expanded') for r in runs if r.get('expanded')],
           request={k:dist(x[k] for x in wire if k in x) for k in
                     ('keyToPending','keyToFetch','keyToWire','requestToResponse','keyToResponse','keyToBody')})
        labels=[('author',[x for x in events if x['role']=='author']),
                ('recipient',[x for x in events if x['role']=='recipient']),
                ('ownDevice',[x for x in events if x['role']=='companion'])]
        if summary['localScrollback']:labels.append(('fullRecipient',[x for x in events if x['device']==1 and x['role']=='recipient']))
        for name,subset in labels:
            if subset:
                summary[name]={k:dist(x[k] for x in subset) for k in ('keyToSubmit','keyToSSE','sseToDOM','keyToDOM','keyToFrames')}
        result.append(summary)
    return result

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('files',nargs='+',type=Path)
    p.add_argument('--out',type=Path)
    a=p.parse_args()
    if not __debug__:p.error('Checks must be enabled')
    data=[s for f in a.files for s in describe(json.loads(f.read_text()),f.stem)]
    print('series variant submissions events peak reinserts replacements | recipient: Enter→SSE, SSE→DOM, Enter→DOM, Enter→2rAF, p95 | pending, request→response (ms)')
    for s in data:
        role=s.get('fullRecipient',s['recipient'])
        print(s['source'],s['variant'],s['submissions'],s['events'],s['visibleArticlePeak'],
          s['edits']['reinserted'],s['edits']['identityLost'],'|',
          *(role[k]['median'] for k in ('keyToSSE','sseToDOM','keyToDOM','keyToFrames')),
          role['keyToFrames']['p95'],'|',*((s['request'][k] or {}).get('median','—') for k in ('keyToPending','requestToResponse')))
    if a.out:a.out.write_text(json.dumps(data,indent=2)+'\n')

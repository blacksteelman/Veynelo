"""Pair and summarize local performance trials. Independent of Playwright."""
from pathlib import Path
import argparse,json,math,statistics

def median(xs):return round(statistics.median(xs),3)

def summarize(rows):
    pairs={}
    for row in rows:
        i,v,values=row
        assert v in ('old','next') and v not in pairs.setdefault(i,{}),(i,v)
        pairs[i][v]=values
    assert pairs and all(len(v)==2 for v in pairs.values())
    keys=set(pairs[min(pairs)]['old'])
    assert keys and all(set(row)==keys and all(math.isfinite(x) for x in row.values())
                        for pair in pairs.values() for row in pair.values())
    def metric(name):
        cells=[[pair[v][name] for pair in pairs.values()] for v in ('old','next')]
        a,b=map(median,cells)
        return dict(old=a,next=b,percent=round(100*(b-a)/a,1) if a else None,
            delta=median(y-x for x,y in zip(*cells)),down=sum(y<x for x,y in zip(*cells)),n=len(pairs))
    return {name:metric(name) for name in sorted(keys)}

def period(row):
    vals={k:row[k] for k in ['cpu','gpuCpu','pss','serverCpu','serverRss','LayoutDuration',
        'ScriptDuration','RecalcStyleDuration','TaskDuration','Nodes','jsMiB']}
    assert vals['cpu']>=0
    assert not row['lostProcesses'],'A child exited during measurement. Review this pair.'
    return vals

def pacing(row):
    stats=period(row['call'])
    values=row['rawMs']['raf']
    assert len(values)==240 and not row['errors']
    stats.update(switchP50=row['clickToNextRafMs']['p50'],switchP95=row['clickToNextRafMs']['p95'],
                 handlerP50=row['synchronousMs']['p50'],p95=row['frames']['p95'],
                 firstP95=row['firstFive']['p95'],restP95=row['otherFrames']['p95'],
                 over25=sum(t>25 for t in values),over45=sum(t>45 for t in values),
                 rafHz=1000/statistics.mean(values))
    return stats

def paired(raw):
    groups={}
    def collect(section,measured):
        groups.setdefault(section,[]).append((data['run'],data['variant'],measured))
    for data in raw['tests']:
        name=data['scenario']
        r=data['result']
        if name!='benchmark':
            collect(name,pacing(r))
            continue
        assert not r['faults'] and r['views']==['grid','grid']
        for key in ('lobby','idle','call'):collect(key,period(r[key]))
        clicks=r['settings']
        collect('commands',{k+'ToTwoFrames':median(t[1] for t in times) for k,times in clicks.items()})
        assert len(r['startup'])==4
        for j,boot in enumerate(r['startup']):
            groups.setdefault('cold-grid',[]).append(((data['run'],j),data['variant'],boot))
    return {key:summarize(data) for key,data in groups.items()}

def windows(raw):
    assert raw['idle'] and all(row['resumed'] for row in raw['idle'])
    return {key:summarize([(r['run'],r['variant'],period(r[key])) for r in raw['idle']])
        for key in ['visible','hidden']}

def loading(raw):
    def data(r):
        fields=['mounted','first-contentful-paint','ready','bytes','resources','staticBytes','staticDone','TaskDuration']
        return {k:r[k] for k in fields}
    return summarize([(r['run'],r['name'],data(r)) for r in raw['cold']])

def main():
    ap=argparse.ArgumentParser()
    for arg in ['paired','windows','loading']:ap.add_argument('--'+arg,type=Path)
    ap.add_argument('--out',type=Path)
    opts=ap.parse_args()
    results={}
    for group,fn in [('paired',paired),('windows',windows),('loading',loading)]:
        p=getattr(opts,group)
        if not p:continue
        results[group]=fn(json.loads(p.read_bytes()))
    assert results
    if opts.out:opts.out.write_text(json.dumps(results,indent=2)+'\n')
    for group,data in results.items():
        for key,info in (data.items() if group!='loading' else [(group,data)]):
            print(key,' '.join(k+'='+str(t['old'])+'→'+str(t['next']) for k,t in info.items()
                if k in ('cpu','gpuCpu','pss','p95','over25','ready','bytes','staticDone','switchP50','restP95')))

if __name__=='__main__':main()

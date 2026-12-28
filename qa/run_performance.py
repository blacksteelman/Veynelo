"""Paired end-to-end A/B on the same .41 Rust host and private relay.

Alternate the order each run, fresh profiles, original isolated app assets,
fixed viewport, no CDP traces and no external URLs.
"""
from pathlib import Path
import argparse
import hashlib
import json
import os
import shutil
import tempfile
from benchmark import run as benchmark
from check_suite import baseline, digest
from fixture import Fixture, HERE
from pacing import run as pace


def fingerprint(path):
    files=sorted(p for p in path.rglob('*') if p.is_file())
    names=[digest(p)+'  '+p.relative_to(path).as_posix()+'\n' for p in files]
    return hashlib.sha256(''.join(names).encode()).hexdigest()


def compare(dest,old,new,n,view,skip):
    copied={}
    target=dest/'runs.json'
    dest.mkdir(parents=True,exist_ok=False)
    cgroup=Path('/sys/fs/cgroup/cpu.max')
    runtime=dict(cpuMax=cgroup.read_text().strip() if cgroup.exists() else None,
        server=digest(os.environ['VEYNELO_QA_SERVER']),relay=digest(os.environ['COTURN']),
        scenario='Chromium on Linux, local .41 with TURN over loopback TCP. Four fresh launches per benchmark. Two participants per room. Speech via virtual devices.',
        sources={},tests=[])
    if runtime['server']!='7d11225107a8b74d47e85cdaea2a5482abd52b495b1857e9a352b5e3564e6f90':
        raise ValueError('Expected .41 host')
    with tempfile.TemporaryDirectory() as tmp:
        base=baseline(old,tmp)
        for name,path in [('old',base),('next',new.resolve(strict=True))]:
            copy=Path(tmp)/('snap-'+name)
            shutil.copytree(path,copy)
            copied[name]=copy
            runtime['sources'][name]=dict(sha256=fingerprint(copy),app=digest(copy/'app.js'))
        for i in range(n):
            for j,mode in enumerate(([] if skip else ['benchmark'])+view):
                order=['old','next']
                if (i+j)%2:order.reverse()
                for kind in order:
                    root=copied[kind]
                    print('BEGIN',kind,mode,i+1,flush=True)
                    if mode=='benchmark':
                        with Fixture(public=root) as server:
                            row=benchmark(server.origin,server.host.pid)
                        assert not row['faults']
                        print('idle',row['idle']['cpu'],'startup',[r['ready'] for r in row['startup']],flush=True)
                    else:
                        row=pace(root,mode)
                    print('END',kind,mode,i+1,'cpu',row['call']['cpu'],'p95',row.get('frames',row.get('raf_summary'))['p95'],flush=True)
                    runtime['tests'].append(dict(run=i+1,variant=kind,scenario=mode,result=row))
                    target.write_text(json.dumps(runtime,ensure_ascii=False,indent=2)+'\n')
        assert len({r['result']['chromium'] for r in runtime['tests']})==1

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('--baseline',type=Path)
    parser.add_argument('--public',type=Path,default=HERE/'public')
    parser.add_argument('--runs',type=int,default=3,choices=range(1,11))
    parser.add_argument('--views',choices=['grid','field','compact','stage'],nargs='*',default=['field','grid'])
    parser.add_argument('--skip-benchmark',action='store_true')
    a=parser.parse_args()
    if not __debug__ or (a.skip_benchmark and not a.views):parser.error('Keep asserts and choose a scenario')
    compare(a.out,a.baseline,a.public,a.runs,a.views,a.skip_benchmark)

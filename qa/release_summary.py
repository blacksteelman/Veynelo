"""Verify result identities and keep every failed attempt in the release summary.
Usage: python3 qa/release_summary.py output.json installed_look29 ... repeat_name
"""
from pathlib import Path
import argparse, json, re
from check_suite import GROUPS, digest
base=Path(__file__).resolve().parent/'evidence'

def read(path):
    return json.loads((base/path).read_bytes())

def summarize(series):
    identity=read('joint-identity.json')
    equivalent=read('joint-equal.json')
    source=identity['source']
    reference=equivalent['joint29c']
    assert reference['jointSHA256']==identity['sha256']
    assert all(r['source']==source and r['servedTreeSHA256']==reference['servedTreeSHA256']
               and r['servedWorker']==reference['servedWorker'] for r in equivalent.values())
    assert read('reproduction-final.json')['reproduced']==identity['sha256']
    names={case:group for group,members in GROUPS.items() for case in members.split()}
    tested={n:[] for n in names}
    inventories={}
    for label in series:
        assert re.fullmatch('[a-zA-Z0-9_-]+',label) and label not in inventories
        d=base/label
        target=d/'results.json'
        report=read(target)
        assert report['serverSHA256']==identity['unchangedNative']['Linux/veynelo-server']
        if (d/'joint.json').is_file():
            meta=read(d/'joint.json')
            assert report['shellSHA256']==reference['servedWorker']
            assert meta['source']==source
            assert meta['jointSHA256'] in {r['jointSHA256'] for r in equivalent.values()}
            inventories[label]=dict(kind='served',sha256=meta['jointSHA256'])
        else:
            meta=read(d/'package.json')
            assert meta['inventorySHA256']==source
            inventories[label]=dict(kind='compiled',sha256=source)
        assert meta['resultsSHA256']==digest(target)
        inventories[label]['resultsSHA256']=meta['resultsSHA256']
        for test in report['tests']:
            case=test['case']
            assert case in tested and test['status'] in {'pass','fail'}
            assert not any(r['series']==label for r in tested[case])
            if 'sha256' in test:
                assert test['sha256']==digest(d/(case+'.json')),case
            elif test['status']=='pass':
                assert case=='video_matrix' and (d/case/'matrix.json').is_file(),case
                inventories[label]['videoMatrixSHA256']=digest(d/case/'matrix.json')
            tested[case].append(dict(series=label,status=test['status']))
    failures=[dict(case=k,series=row['series']) for k,v in tested.items() for row in v if row['status']=='fail']
    missing=[k for k,v in tested.items() if not v]
    open_issues=[k for k,v in tested.items() if v and v[-1]['status']=='fail']
    return dict(package=identity['sha256'],inventory=source,series=inventories,
        distinctPassedOnLastAttempt=sum(bool(v) and v[-1]['status']=='pass' for v in tested.values()),
        distinctScenarios=len(tested),attempts=sum(map(len,tested.values())),failures=failures,
        untested=missing,unresolved=open_issues,tests=tested)

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('series',nargs='+')
    a=parser.parse_args()
    if not __debug__:parser.error('Python checks must be enabled')
    result=summarize(a.series)
    with a.out.open('x') as f:json.dump(result,f,indent=2)
    for k in ('distinctPassedOnLastAttempt','distinctScenarios','attempts','failures','untested','unresolved'):
        print(k,result[k])
    if result['untested'] or result['unresolved']:raise SystemExit(1)

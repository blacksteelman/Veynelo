"""Compare non-privileged local verification of two issuer-approved files.
Both must have identical embedded bytes and version. No rollout / signing.
"""
import argparse,hashlib,re,os,sys,json,statistics,time
from pathlib import Path

def file_details(file,approved):
    raw=file.read_bytes()
    if not re.fullmatch('[0-9a-f]{64}',approved) or hashlib.sha256(raw).hexdigest()!=approved:
        raise ValueError('Use an authenticated digest for both test files')
    start=int(re.search(rb"payload_first_line='([0-9]+)'",raw[:800])[1])
    payload=raw.split(b'\n',start-1)[-1]
    return dict(sha256=approved,bytes=len(raw),embeddedBase64SHA256=hashlib.sha256(payload).hexdigest())

def measure(file,approved):
    start=time.perf_counter()
    with open(os.devnull,'wb') as silent:
        pid=os.posix_spawn('/bin/bash',['bash',str(file),approved,'--verify'],
                {'PATH':'/usr/bin:/bin','LANG':'C.UTF-8'},file_actions=[(os.POSIX_SPAWN_DUP2,silent.fileno(),1)])
        _,status,usage=os.wait4(pid,0)
    duration=round((time.perf_counter()-start)*1000,2)
    if os.waitstatus_to_exitcode(status)!=0:raise ValueError('Nonzero verification exit status')
    return dict(maxRssKiB=usage.ru_maxrss,wallMs=duration,cpuMs=round(1000*(usage.ru_utime+usage.ru_stime),2))

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('before',type=Path)
    parser.add_argument('hashA')
    parser.add_argument('after',type=Path)
    parser.add_argument('hashB')
    parser.add_argument('output',type=Path)
    parser.add_argument('--rounds',type=int,default=10)
    a=parser.parse_args()
    assert __debug__ and sys.platform=='linux' and not a.output.exists() and 2<=a.rounds<=40
    cases=dict(before=(a.before,a.hashA),after=(a.after,a.hashB))
    out={key:dict(**file_details(*pair),samples=[]) for key,pair in cases.items()}
    assert out['before']['embeddedBase64SHA256']==out['after']['embeddedBase64SHA256']
    for _ in range(a.rounds):
        for key in (list(cases) if _%2==0 else list(reversed(cases))):
            out[key]['samples'].append(measure(*cases[key]))
    for name,item in out.items():
        item['medians']={k:statistics.median(x[k] for x in item['samples']) for k in item['samples'][0]}
        print(name,item['medians'])
    out.update(scope='Local Linux x64. Alternating bash --verify. Peak RSS per process via wait4. No signing or services.',
            rounds=a.rounds)
    with a.output.open('x') as f:json.dump(out,f,indent=2)
if __name__=='__main__':main()

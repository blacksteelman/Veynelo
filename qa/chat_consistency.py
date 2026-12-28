"""Concurrent channel commits on a private, disposable 17.0.41.

Exercise distinct devices over the supported HTTP and SSE interfaces. Check
that the original server returns every acknowledged id once, in the same
order on all clients, including after a clean restart. No manual tokens,
public host, rate-limit overrides, retries or network outside loopback.
"""
import argparse,json,threading,time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
from pathlib import Path
from uuid import uuid4

from benchmark import dist
from check_suite import digest
from server_fixture import Lab,Stream,Client
from seed_chat import populate

def seed(f,size):
    if not size:return
    f.stop_host()
    folder=f.home/'seed'
    populate(folder,size)
    dest=f.profile/'data/channels/general.json'
    dest.parent.mkdir(exist_ok=True,parents=True,mode=0o700)
    if dest.exists():
        assert json.loads(dest.read_bytes())==[]
        dest.unlink()
    (folder/'channels/general.json').rename(dest)
    f.start_host()

def ids(rows):
    return [r['id'] for r in rows]

def metrics(accepted,all_events,history,restarted):
    unique=set(accepted)
    commits=[m for m in history if m['id'] in unique]
    canonical=ids(commits)
    durable=[m for m in restarted if m['id'] in unique]
    ordered=sorted(commits,key=lambda m:m['at'])
    live=[[m for m in observations if m['id'] in unique] for observations in all_events]
    by_ms=Counter(m['at'] for m in commits)
    return dict(
        acknowledged=len(accepted),uniqueAcks=len(unique),present=len(set(canonical)),
        missing=len(unique-set(canonical)),duplicates=len(canonical)-len(set(canonical)),
        completeStreams=sum(Counter(ids(x))==Counter(accepted.keys()) for x in live),
        streamsInHistoryOrder=sum(ids(x)==canonical for x in live),
        streamsInDisplayOrder=sum(ids(sorted(x,key=lambda m:m['at']))==ids(ordered) for x in live),
        timestampTies=sum(n-1 for n in by_ms.values()),historyMonotonic=canonical==ids(ordered),
        durableUnique=len(set(ids(durable))),unchangedAfterRestart=commits==durable,
        bodiesIntact=all(accepted[m['id']]==m['text'] for m in commits)
        and all(accepted[m['id']]==m['text'] for stream in live for m in stream))

def scenario(count,rounds,size,guard):
    assert count*rounds<=45
    with Lab(guarded=guard) as f:
        seed(f,size)
        report=dict(initial=size,guarded=guard,devices=count,batches=rounds,server=digest(f.server),lab=digest(f.lab))
        receipts={}
        acks=[]
        all_events=[[] for _ in range(count)]
        with ExitStack() as cleanup,ThreadPoolExecutor(max_workers=count) as pool:
            people=[]
            streams=[]
            for i in range(count):
                if i:time.sleep(1)
                actor=Client(f.origin,'Участник '+str(i+1))
                people.append(actor)
                actor.join('text-study-'+str(i//6+1))
                stream=Stream.channels(actor)
                cleanup.callback(stream.close)
                streams.append(stream)
            def history():
                return people[0].get('/api/channels/general/messages')['messages']
            initial=history()
            assert len(initial)==min(size,50)
            for r in range(rounds):
                if r:time.sleep(2)
                barrier=threading.Barrier(count,timeout=6)
                def post(i):
                    actor=people[i]
                    words=f'Встреча {r+1} / дорожка {i+1}'
                    headers={'X-Veynelo-Operation':str(uuid4())}
                    barrier.wait()
                    info=actor.post('/api/channels/general/send',dict(text=words,files=[],replyToId=''),extra=headers)
                    assert info['message']['text']==words
                    return info['message']['id'],words,actor.calls[-1][-1]
                batch=list(pool.map(post,range(count)))
                for mid,phrase,delay in batch:
                    receipts[mid]=phrase
                    acks.append(delay)
                def read(i):
                    for _ in batch:
                        all_events[i].append(streams[i].wait('channel-message')['message'])
                list(pool.map(read,range(count)))
            final=history()
            for person in people:person.leave()
        f.stop_host()
        f.start_host()
        on_disk=history()
        report.update(metrics(receipts,all_events,final,on_disk),ackMs=dist(acks),lastPageSize=len(final))
        report['pass']=all([
            report['acknowledged']==report['uniqueAcks']==report['present']==report['durableUnique']==count*rounds,
            report['duplicates']==0,report['completeStreams']==report['streamsInDisplayOrder']==count,
            report['bodiesIntact'],report['unchangedAfterRestart']])
        return report

if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('out',type=Path)
    cli.add_argument('--devices',type=int,choices=range(2,13),default=6)
    cli.add_argument('--rounds',type=int,choices=(1,2,3),default=2)
    cli.add_argument('--sizes',type=int,nargs='+',choices=(0,500,5000),default=[0,5000])
    config=cli.parse_args()
    if config.out.exists() or not __debug__:cli.error('Use a new filename and enable checks')
    checks=[]
    for size in config.sizes:
        for guard in (False,True):
            print('BEGIN',size,guard,flush=True)
            result=scenario(config.devices,config.rounds,size,guard)
            print('END',result,flush=True)
            checks.append(result)
            config.out.write_text(json.dumps(checks,indent=2)+'\n')
    assert all(c['pass'] for c in checks)

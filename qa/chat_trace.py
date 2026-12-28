"""Local delivery diagnosis. The .41 server and the browser are real.

Instrument only the recipient. Do not save CDP logs, raw profiles, origins,
account identifiers, URLs, event payloads, or message contents. This is a
cost breakdown, not a benchmark of production timings.
"""
import argparse,json,re,time
from collections import Counter
from pathlib import Path
from fixture import Fixture,HERE
from local import browser,client,open_lobby,until
from chat_clients import accounts,topic,textrow
from chat_timing import History,SCRIPT
from check_suite import digest
from benchmark import dist
from pacing import capture

SCALARS='LayoutCount RecalcStyleCount LayoutDuration RecalcStyleDuration ScriptDuration TaskDuration V8CompileDuration'.split()

def metrics(cdp):
    values=cdp.send('Performance.getMetrics')['metrics']
    return {r['name']:r['value'] for r in values if r['name'] in SCALARS}

def percent(before,after):
    return {k:round((after[k]-v)*(1000 if k.endswith('Duration') else 1),3) for k,v in before.items()}

def safe(profile):
    cpu=Counter()
    frames={r['id']:r['callFrame'] for r in profile['nodes']}
    for event,delta in zip(profile['samples'],profile['timeDeltas']):
        frame=frames[event]
        name=frame['functionName']
        if not re.fullmatch(r'[A-Za-z0-9_$. <>():-]{1,72}',name):name='anonymous'
        source=frame['url'].split('?')[0].split('/')[-1]
        if not re.fullmatch(r'[A-Za-z0-9_-]{1,30}\.js',source):source='browser'
        if name=='(idle)':continue
        cpu[f"{source}@{frame['lineNumber']+1} {name}"]+=max(0,delta)
    return [(name,round(total/1000,2)) for name,total in cpu.most_common(40)]

def run(tree,count,muted,seeded,trace=None):
    with (History if seeded else Fixture)(tree,turn=False) as f,browser(False) as app:
        a,b,_=accounts(f.origin)
        prefs={'voxora-member-key':a.key,'voxora-name':a.name}
        if muted:prefs['voxora-tones-off']='["message"]'
        p=client(app,prefs=prefs)
        p.add_init_script(script=SCRIPT.replace("item.sse??=time;","performance.mark('message'+i);item.sse??=time;")
                          .replace('rec.dom=time;', "performance.mark('appearance'+n);rec.dom=time;"))
        p.set_default_timeout(24000)
        open_lobby(p,f.origin)
        until(p,'()=>window.__ready')
        topic(p)
        if seeded:p.wait_for_selector('.channel-list article[data-mid]')
        cdp=p.context.new_cdp_session(p)
        cdp.send('Performance.enable')
        cdp.send('Profiler.enable')
        p.wait_for_timeout(900)
        p.evaluate('watchSequence()')
        flush=capture(cdp,p,trace,selectors=True)
        cdp.send('Profiler.start')
        cells=[]
        for i in range(count):
            tag=f'{i+1:03}'
            word=f'Точка {tag} · Следующий эфир будет вечером, проверяю доставку.'
            start=metrics(cdp)
            before=time.monotonic()
            assert b.post('/api/channels/general/send',dict(text=word,files=[],replyToId=''))['message']['id']
            response=(time.monotonic()-before)*1000
            until(p,'i=>__sequence[i]?.frames&&__sequence[i]?.sse',arg=tag)
            item=p.evaluate('i=>__sequence[i]',tag)
            textrow(p,word).wait_for()
            cells.append(dict(http=round(response,2),dom=round(item['dom']-item['sse'],2),
                frames=round(item['frames']-item['sse'],2),**percent(start,metrics(cdp))))
            p.wait_for_timeout(max(0,1100-(time.monotonic()-before)*1000))
        profile=cdp.send('Profiler.stop')['profile']
        flush()
        assert not p.faults,p.faults
        return dict(chromium=app.version,server=digest(f.server),worker=digest(tree/'sw.js'),
            extraTrace=bool(trace),seeded=seeded,muted=muted,messages=count,samples=cells,
            edits=p.evaluate('()=>__edits'),distribution={k:dist([d[k] for d in cells]) for k in cells[0]},
            topMs=safe(profile))

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('--public',type=Path,default=HERE/'public')
    parser.add_argument('--messages',type=int,choices=range(3,31),default=10)
    parser.add_argument('--muted',action='store_true')
    parser.add_argument('--empty',action='store_true')
    parser.add_argument('--private-trace',type=Path,help='Local temporary file only. Never include in results.')
    o=parser.parse_args()
    if o.out.exists() or not __debug__:parser.error('New path and assertions required')
    data=run(o.public.resolve(strict=True),o.messages,o.muted,not o.empty,o.private_trace)
    print('Median',{k:x['p50'] for k,x in data['distribution'].items()})
    print('Samples',data['topMs'][:12])
    o.out.write_text(json.dumps(data,indent=2)+'\n')

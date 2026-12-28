"""Paired Chromium benchmark. Use fresh, equivalent server data for A/B runs."""
import json, argparse, time, platform, statistics
from pathlib import Path
import psutil
from local import browser, client, create, join, wait_audio, validate, until

def dist(values):
    if not values:return None
    xs=sorted(values)
    return {k:round(fn(xs),2) for k,fn in (
        ('p50',statistics.median),('p95',lambda vs:vs[max(0,int(len(vs)*.95+.999)-1)]),
        ('max',max),('mean',statistics.mean))} | {'count':len(xs)}

def process_sample(bcdp,server):
    rows=bcdp.send('SystemInfo.getProcessInfo')['processInfo']
    def mem(pid):
        try:return psutil.Process(pid).memory_full_info().pss/(1024**2)
        except (psutil.NoSuchProcess,psutil.AccessDenied,AttributeError):return 0
    record={'time':time.monotonic(),'cpu':sum(p['cpuTime'] for p in rows),
            'pss':sum(mem(p['id']) for p in rows),'gpuCpu':sum(p['cpuTime'] for p in rows if p['type']=='GPU')}
    # Process totals alone can go backwards if a renderer or utility exits.
    # Keep ids in memory only. A process exiting between samples contributes
    # an unknown tail, so flag the result as a lower bound in that case.
    record['byProcess']={(p['id'],p['type']):p['cpuTime'] for p in rows}
    if server:
        times=server.cpu_times()
        record.update(serverCpu=times.user+times.system,serverRss=server.memory_info().rss/(1024**2))
    return record

def cpu_delta(before,after,dt):
    a=before['byProcess']
    b=after['byProcess']
    delta={k:v-a.get(k,0) for k,v in b.items()}
    changed=sum(v<0 for v in delta.values())
    return dict(cpu=round(sum(max(0,v) for v in delta.values())*100/dt,3),
                gpuCpu=round(sum(max(0,v) for k,v in delta.items() if k[1]=='GPU')*100/dt,3),
                lostProcesses=len(a.keys()-b.keys())+changed,newProcesses=len(b.keys()-a.keys()))

def perf(cdp):
    return {x['name']:x['value'] for x in cdp.send('Performance.getMetrics')['metrics']}

def period(p,cdp,bcdp,server,duration=6):
    start=perf(cdp)
    before=process_sample(bcdp,server)
    p.wait_for_timeout(duration*1000)
    after=process_sample(bcdp,server)
    end=perf(cdp)
    dt=after['time']-before['time']
    values=cpu_delta(before,after,dt)
    if server:values['serverCpu']=round((after['serverCpu']-before['serverCpu'])*100/dt,3)
    values.update({key:round(after[key],2) for key in ('pss','serverRss') if key in after})
    values.update({key:round((end[key]-start[key])*1000/dt,2) for key in ('ScriptDuration','LayoutDuration','RecalcStyleDuration','TaskDuration')})
    values.update({key:end[key] for key in ('Nodes','Documents','JSEventListeners')})
    values.update(jsMiB=round(end['JSHeapUsedSize']/2**20,2),seconds=round(dt,3),elements=p.locator('*').count())
    return values

def click_timing(page,selector):
    return page.evaluate("""async s=>{
        const node=document.querySelector(s);if(!node||!node.getClientRects().length)throw Error(s);
        const start=performance.now(); node.click();
        const sync=performance.now()-start;
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        return [sync,performance.now()-start]
    }""",selector)

def run(origin,pid,include_audio=True):
    validate(origin)
    server=psutil.Process(pid) if pid else None
    if server:assert server.name()=='veynelo-server'
    with browser() as b:
        bcdp=b.new_browser_cdp_session()
        result={'chromium':b.version,'platform':platform.system()+' '+platform.machine(),'viewport':[1440,900]}
        startup=[]
        for i in range(4):
            # The benchmark historically used the stock 'intro seen' fallback.
            # Pin that view in both builds so a new default is not a CPU win/loss.
            p=client(b,prefs={'voxora-room-view':'grid'})
            p.add_init_script("""const markWhenReady=()=>{
              const el=document.querySelector('#newRoomRail');
              if(el && el.getBoundingClientRect().width>0){
                let min=1; for(let n=el;n;n=n.parentElement)min*=parseFloat(getComputedStyle(n).opacity);
                if(min>.9){window.measuredReady=performance.now(); return}
              }
              requestAnimationFrame(markWhenReady)
            };requestAnimationFrame(markWhenReady);""")
            p.goto(origin+'/')
            until(p,'!!window.measuredReady')
            p.evaluate('document.fonts.ready.then(()=>true)')
            startup.append(p.evaluate("""()=>({ready:window.measuredReady,fcp:performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
                requests:performance.getEntriesByType('resource').length, bytes:performance.getEntriesByType('resource').reduce((s,r)=>s+r.encodedBodySize,0)})"""))
            if i!=3:p.context.close()
        result['startup']=startup
        cdp=p.context.new_cdp_session(p);cdp.send('Performance.enable')
        p.wait_for_timeout(3400)
        result['lobby']=period(p,cdp,bcdp,server,7)
        p.wait_for_timeout(5500)
        result['idle']=period(p,cdp,bcdp,server,7)
        timings={'open':[],'close':[]}
        for _ in range(6):
            timings['open'].append(click_timing(p,'#lobbySettings'))
            p.wait_for_timeout(360)
            timings['close'].append(click_timing(p,'#closeModal'))
            p.wait_for_timeout(330)
        result['settings']=timings
        for i in range(2):
            cdp.send('HeapProfiler.collectGarbage')
            result['heap'+str(i)]={'heapMiB':round(perf(cdp)['JSHeapUsedSize']/2**20,3),'nodes':perf(cdp)['Nodes'],'listeners':perf(cdp)['JSEventListeners']}
            if i==1:break
            for _ in range(12):
                p.evaluate("document.querySelector('#lobbySettings').click()")
                p.wait_for_timeout(140)
                p.evaluate("document.querySelector('#closeModal').click()")
                p.wait_for_timeout(120)
            p.wait_for_timeout(1300)
        if include_audio:
            create(p,title='Замер связи')
            q=client(b,prefs={'voxora-room-view':'grid'});join(q,p.url);p.bring_to_front();wait_audio(p);wait_audio(q)
            result['views']=[page.evaluate("document.documentElement.dataset.roomView") for page in (p,q)]
            assert result['views']==['grid','grid']
            p.wait_for_timeout(2300)
            result['call']=period(p,cdp,bcdp,server,8)
            result['webrtc']=[page.evaluate('__voxoraDebug.voiceStats()') for page in [p,q]]
            result['raf']=p.evaluate("""async()=>{
              const deltas=[];let prev=0,j=0;
              await new Promise(done=>requestAnimationFrame(function step(t){
                if(prev)deltas.push(t-prev);prev=t;
                if(j%24===0)document.querySelector('#chatToggle').click()
                if(++j>240)done();else requestAnimationFrame(step)
              }));return deltas
            }""")
            result['raf_summary']=dist(result['raf'])
            result['faults']=p.faults+q.faults
            for tab in (q,p):tab.click('#leave')
        return result

if __name__=='__main__':
    arg=argparse.ArgumentParser()
    arg.add_argument('origin');arg.add_argument('output',type=Path)
    arg.add_argument('--pid',type=int);arg.add_argument('--runs',type=int,default=3)
    arg.add_argument('--lobby-only',action='store_true')
    x=arg.parse_args();out=[]
    for i in range(x.runs):
        r=run(x.origin,x.pid,not x.lobby_only)
        out.append(r)
        x.output.write_text(json.dumps(out,indent=2,ensure_ascii=False)+'\n')
        print(i+1,{k:r[k]['cpu'] for k in ['lobby','idle','call'] if k in r},r.get('raf_summary'),r.get('faults'),flush=True)

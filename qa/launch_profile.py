"""Observe the .41 initial UI on loopback, without altering app code.

Run sequentially with --tree name=path/to/public repeated once per variant.
Cold profiles, no worker and no microphone. Optional CDP emulation is for
relative sensitivity only. Output contains no paths to accounts or API queries.
"""
from contextlib import ExitStack
from pathlib import Path
import argparse
import json
import os
import re
import time

from benchmark import perf
from fixture import Fixture
from local import browser,client,until
from run_performance import fingerprint,digest

INIT=r"""(() => {
    performance.setResourceTimingBufferSize(1000);
    const samples=window.__launch={tasks:[]};
    const mark=k=>samples[k]??=Math.round(performance.now());
    const watch=new MutationObserver(()=>{
      if(!document.getElementById('newRoomRail'))return;
      mark('mounted'); watch.disconnect();
    });
    watch.observe(document,{childList:true,subtree:true});
    if(PerformanceObserver.supportedEntryTypes.includes('longtask')){
      const obs=new PerformanceObserver(list=>{
        for(const t of list.getEntries())samples.tasks.push([Math.round(t.startTime),Math.round(t.duration)]);
      });
      obs.observe({type:'longtask',buffered:true});
    }
    function rendered(){
      const el=document.getElementById('newRoomRail');
      if(el && el.getBoundingClientRect().width>0){
        mark('visible');
        let opacity=1;
        for(let t=el;t;t=t.parentElement)opacity*=parseFloat(getComputedStyle(t).opacity);
        if(opacity>.9) {mark('ready');return}
      }
      requestAnimationFrame(rendered);
    }
    requestAnimationFrame(rendered);
  })()"""
REPORT=r"""()=>{
  const summary={...window.__launch};
  const nav=performance.getEntriesByType('navigation')[0];
  for(const phase of ['responseStart','responseEnd','domInteractive','domContentLoadedEventEnd','loadEventEnd'])
    summary[phase]=Math.round(nav[phase]);
  for(const {name,startTime} of performance.getEntriesByType('paint'))summary[name]=Math.round(startTime);
  summary.network={};
  const rows=[];
  for(const r of performance.getEntriesByType('resource')){
    const href=new URL(r.name);
    const app=href.origin===location.origin;
    const allowed=app && !href.pathname.startsWith('/api/') &&
      /^\/[A-Za-z0-9_/-]+\.(?:js|css|woff2?|png|svg|webp|webmanifest)$/.test(href.pathname);
    const label=allowed?href.pathname:(app?'other-local':'external');
    const kind=allowed?href.pathname.split('.').at(-1):label;
    const bucket=summary.network[kind]??={count:0,bytes:0,first:Infinity,last:0,activeMs:0,waitMs:0};
    bucket.count++;bucket.bytes+=r.encodedBodySize;
    bucket.first=Math.min(bucket.first,Math.round(r.startTime));
    bucket.last=Math.max(bucket.last,Math.round(r.responseEnd));
    bucket.activeMs+=Math.round(r.duration);
    bucket.waitMs+=Math.round(Math.max(0,r.requestStart-r.fetchStart));
    rows.push([label,Math.round(r.startTime),Math.round(r.requestStart),Math.round(r.responseEnd),r.encodedBodySize]);
  }
  summary.lastScripts=rows.filter(x=>x[0].endsWith('.js')).sort((a,b)=>b[3]-a[3]).slice(0,5);
  summary.largest=rows.sort((a,b)=>b[4]-a[4]).slice(0,6);
  summary.resources=rows.length;
  summary.bytes=rows.reduce((n,r)=>n+r[4],0);
  summary.styleSheets=document.styleSheets.length;
  summary.staticDone=Math.max(0,...Object.entries(summary.network)
     .filter(([key])=>key!=='other-local'&&key!=='external').map(([,v])=>v.last));
  summary.staticBytes=rows.reduce((sum,[label,,,end,bytes])=>sum+(label.startsWith('/')?bytes:0),0);
  return summary;
}"""

def open_once(b,base,latency,kbps,view):
    p=client(b,prefs={'voxora-room-view':view})
    p.add_init_script(INIT)
    c=p.context.new_cdp_session(p)
    c.send('Performance.enable')
    pending=set()
    def request(ev):
        if ev.get('type') in ('Document','Stylesheet','Image','Script','Font','Manifest'):
            pending.add(ev['requestId'])
    def complete(ev):
        pending.discard(ev['requestId'])
    c.on('Network.requestWillBeSent',request)
    c.on('Network.loadingFinished',complete)
    c.on('Network.loadingFailed',complete)
    c.send('Network.enable')
    if latency or kbps:
        c.send('Network.emulateNetworkConditions',dict(offline=False,latency=latency,
            downloadThroughput=-1 if not kbps else kbps*125,uploadThroughput=-1))
    p.goto(base+'/',wait_until='domcontentloaded',timeout=45_000)
    until(p,'!!window.__launch.ready',timeout=45_000)
    p.evaluate("document.fonts.ready.then(()=>true)")
    until(p,"!!performance.getEntriesByName('first-contentful-paint').length")
    # The button can be usable before a CSS background finishes. Record
    # readiness and network totals separately, including late static images.
    on_ready=p.evaluate(REPORT)
    p.wait_for_timeout(250)
    deadline=time.monotonic()+30
    while pending:
        if time.monotonic()>deadline:raise TimeoutError('Static resources did not finish')
        p.wait_for_timeout(60)
    p.wait_for_timeout(110)
    result=p.evaluate(REPORT)
    result['atButtonAndFontsReady']={k:on_ready[k] for k in ('resources','bytes','staticBytes')}
    result.update({k:round(v*1e3,2) for k,v in perf(c).items() if k in
        ('TaskDuration','ScriptDuration','RecalcStyleDuration','LayoutDuration','V8CompileDuration')})
    assert not p.faults, p.faults
    assert 'external' not in result['network']
    c.detach()
    p.context.close()
    return result


def collect(settings):
    trees={}
    for arg in settings.tree:
        name,_,path=arg.partition('=')
        if not re.fullmatch(r'[A-Za-z0-9_-]+',name) or not path or name in trees:
            raise ValueError('Use a distinct label for each local public directory')
        trees[name]=Path(path).resolve(strict=True)
    output=settings.out
    if output.exists():
        raise ValueError('Use a new result path')
    data=dict(latencyMs=settings.rtt,throttleKbps=settings.kbps,view=settings.view,
        server=digest(os.environ['VEYNELO_QA_SERVER']),trees={k:fingerprint(v) for k,v in trees.items()},cold=[])
    with ExitStack() as stack:
        servers={name:stack.enter_context(Fixture(public=path,turn=False)) for name,path in trees.items()}
        b=stack.enter_context(browser(False))
        data['chromium']=b.version
        for n in range(settings.rounds):
            names=list(trees)
            offset=(n//2)%len(names)
            names=names[offset:]+names[:offset]
            if n%2:names.reverse()
            for name in names:
                report=open_once(b,servers[name].origin,settings.rtt,settings.kbps,settings.view)
                data['cold'].append(dict(run=n+1,name=name,**report))
                print(n+1,name,*(f'{k}={report[k]}' for k in ['first-contentful-paint','domContentLoadedEventEnd',
                    'mounted','ready','resources','bytes','TaskDuration']),flush=True)
                output.write_text(json.dumps(data,indent=2,ensure_ascii=False)+'\n')
    for name,path in trees.items():
        assert fingerprint(path)==data['trees'][name], 'Inputs changed during measurement'


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('--tree',action='append',required=True)
    parser.add_argument('--rounds',type=int,choices=range(1,21),default=4)
    parser.add_argument('--view',choices=['grid','field'],default='grid')
    parser.add_argument('--rtt',type=int,choices=range(0,251),default=0,metavar='MS')
    parser.add_argument('--kbps',type=int,default=0)
    args=parser.parse_args()
    if not __debug__ or args.kbps<0:parser.error('Keep checks enabled and use a nonnegative bitrate')
    collect(args)

"""Same real two-client conversation and ten chat switches on both public trees.

python3 qa/pacing.py report.json --public /path/to/public --runs 3
Requires qa/fixture.py and a local .41 server. Run one benchmark at a time.
Optional DevTools traces must stay private and are never part of a report.
"""
import argparse,base64,json
from pathlib import Path
import psutil
from fixture import Fixture
from local import browser,client,open_lobby,create,join,wait_audio
from benchmark import dist,period

PACING="""async()=>{
  const trigger=[],cost=[],raf=[];
  let prev=0,j=0;
  await new Promise(done=>requestAnimationFrame(function step(t){
    if(prev)raf.push(t-prev);
    prev=t;
    if(j%24===0&&j<240) {
      performance.mark('switch'+j);
      const start=performance.now();
      document.querySelector('#chatToggle').click();
      cost.push(performance.now()-start);
      requestAnimationFrame(()=>trigger.push(performance.now()-start));
    }
    if(++j>240)done();else requestAnimationFrame(step)
  }));
  return {raf,trigger,cost}
}"""

def capture(c,p,path,selectors=False):
    if not path:return lambda:None
    events=[]
    c.on('Tracing.tracingComplete',lambda x:events.append(x))
    cats="devtools.timeline,blink.user_timing,disabled-by-default-devtools.timeline,v8.execute"
    if selectors:
        cats+=',disabled-by-default-devtools.timeline.css,disabled-by-default-devtools.timeline.invalidationTracking'
    c.send('Tracing.start',{'categories':cats,'transferMode':'ReturnAsStream'})
    def flush():
        c.send('Tracing.end')
        for _ in range(300):
            if events:break
            p.wait_for_timeout(50)
        assert events,'Trace not delivered'
        h=events[0]['stream']
        with path.open('xb') as out:
            while True:
                part=c.send('IO.read',{'handle':h})
                out.write(base64.b64decode(part['data']) if part.get('base64Encoded') else part['data'].encode())
                if part.get('eof'):break
        c.send('IO.close',{'handle':h})
    return flush

def run(tree,view,trace=None,*,workspace=None,selectors=False):
    prefs={'voxora-room-view':view,'voxora-field-hint':'1'}
    if workspace is not None:prefs['voxora-workspace-v1']=json.dumps(workspace)
    with Fixture(public=tree) as f,browser() as b:
        bcdp=b.new_browser_cdp_session()
        p=client(b,prefs=prefs)
        q=client(b,prefs=prefs)
        for page in (p,q):page.set_default_timeout(22000)
        open_lobby(p,f.origin)
        create(p,title='Проверка')
        join(q,p.url)
        p.bring_to_front()
        for page in (p,q):
            wait_audio(page,30000)
            assert page.evaluate("document.documentElement.dataset.roomView")==view
        c=p.context.new_cdp_session(p)
        c.send('Performance.enable')
        p.wait_for_timeout(2200)
        info={'view':view,'chromium':b.version,'viewport':[1440,900]}
        assert p.evaluate('document.hasFocus()')
        info['call']=period(p,c,bcdp,psutil.Process(f.host.pid),6)
        flush=capture(c,p,trace,selectors)
        p.wait_for_timeout(1600)
        t=p.evaluate(PACING)
        flush()
        assert len(t['raf'])==240 and len(t['trigger'])==10
        info['frames']=dist(t['raf'])
        info['firstFive']=dist([e for i,e in enumerate(t['raf']) if i%24<5])
        info['otherFrames']=dist([e for i,e in enumerate(t['raf']) if i%24>=5])
        info['synchronousMs']=dist(t['cost'])
        info['clickToNextRafMs']=dist(t['trigger'])
        info['rawMs']={k:[round(x,2) for x in v] for k,v in t.items()}
        for page in (p,q):wait_audio(page,8000)
        info['errors']=len(p.faults)+len(q.faults)
        assert info['errors']==0
        for page in (q,p):page.click('#leave')
        return info

if __name__=='__main__':
    arg=argparse.ArgumentParser()
    arg.add_argument('out',type=Path)
    arg.add_argument('--public',required=True,type=Path)
    arg.add_argument('--runs',type=int,default=3)
    arg.add_argument('--views',nargs='+',choices=['field','grid','stage','compact'],default=['field','grid'])
    arg.add_argument('--private-traces',type=Path)
    opt=arg.parse_args()
    tree=opt.public.resolve(strict=True)
    if opt.private_traces:opt.private_traces.mkdir(exist_ok=False)
    output=[]
    for i in range(opt.runs):
        for view in opt.views:
            trace=opt.private_traces/f'{view}-{i}.json' if opt.private_traces else None
            row=run(tree,view,trace)
            output.append(row)
            print(i,view,row['call']['cpu'],row['frames'],flush=True)
            opt.out.write_text(json.dumps(output,ensure_ascii=False,indent=1)+'\n')

"""Exercise the real .41 host and live voice canvas while resizing with
and without projection dialogs. Separate JS round trips from PNG capture.
Use a wall-clock guard on the process in unattended environments.
"""
from pathlib import Path
from time import monotonic
import argparse,faulthandler,json
from fixture import Fixture
from benchmark import dist
from stage_clients import artist,artwork
from orbit_clients import BOUNDS
from local import browser,open_lobby,create,join,wait_audio,until
from camera_clients import camera,inspect
from review_clients import MEASURE,MODAL

SIZES=[(1440,900),(1920,1080),(1024,600),(865,529),(768,560),(675,625),(512,590),(390,720),
       (320,545),(736,380),(446,400),(824,700),(1200,720),(1440,900)]
FRAMES="""()=>new Promise(done=>{
 const start=performance.now();
 const timeout=setTimeout(()=>done({timeout:true}),3000);
 requestAnimationFrame(t=>requestAnimationFrame(u=>{
   clearTimeout(timeout);
   done({elapsed:+(performance.now()-start).toFixed(1),gap:+(u-t).toFixed(1)});
 }));
})"""
METRICS="""async()=>{const a=await window.__voxoraDebug.voiceStats();
 return a.filter(v=>v.state==='connected').map(v=>[v.sent,v.received])}"""

def run(f,app,cycles):
    avatars=artwork(app)
    p,other=[artist(app,avatars,i,prefs={'voxora-room-view':'field'}) for i in range(2)]
    for a in [p,other]:
        a.set_default_timeout(17000)
    open_lobby(p,f.origin)
    create(p,'Открытая студия','Алина')
    join(other,p.url)
    for a in [p,other]:
        wait_audio(a,30000)
    p.bring_to_front()
    p.wait_for_selector('.live-field .field-avatar')
    until(p,"()=>document.querySelectorAll('.field-person').length===2")
    modes=['room','settings','preview']
    result={'browser':app.version,'fixture':'2 live Chromium clients, .41 Rust loopback with TURN, synthetic camera and WAV mics',
            'seconds':{},'checks':[],'cycles':cycles}
    for mode in modes:
        begin=monotonic()
        if mode=='settings':camera(p)
        if mode=='preview':inspect(p)
        for index in range(cycles):
            tick=p.evaluate(METRICS)
            for w,h in SIZES if index%2==0 else reversed(SIZES):
                print(mode,index,w,h,end=' ',flush=True)
                start=monotonic()
                p.set_viewport_size(dict(width=w,height=h))
                resize=round((monotonic()-start)*1000,1)
                frames=p.evaluate(FRAMES)
                assert not frames.get('timeout')
                print(resize,frames['elapsed'],end=' ',flush=True)
                measure=monotonic()
                if mode=='room':
                    info=p.evaluate(BOUNDS)
                    problems=info['issues']
                    if problems:
                        p.wait_for_timeout(300)
                        info=p.evaluate(BOUNDS)
                        problems=info['issues']
                    assert info['count']==2,info
                else:
                    info=p.evaluate(MEASURE)
                    problems=info['outside']
                    if info['widthOver']>2:problems+=['horizontal scroll']
                    assert (mode=='preview')==info['inReview'],info
                ms=round((monotonic()-measure)*1000,1)
                print(ms,end=' ',flush=True)
                shot=None
                if w in (390,736,1440) and index%2==0:
                    taken=monotonic()
                    assert p.screenshot(timeout=10000)[:4]==b'\x89PNG'
                    shot=round((monotonic()-taken)*1000,1)
                print(shot,problems,flush=True)
                result['checks'].append(dict(mode=mode,w=w,h=h,round=index,
                    resize=resize,frames=frames,query=ms,shot=shot,problems=problems))
            after=p.evaluate(METRICS)
            assert len(tick)==len(after)==1 and all(x<y for x,y in zip(tick[0],after[0])),(tick,after)
        result['seconds'][mode]=round(monotonic()-begin,1)
    p.keyboard.press('Escape')
    p.wait_for_selector(MODAL,state='detached')
    until(p,"()=>checkedDisplay.readyState==='ended'")
    result['pageErrors']=p.faults+other.faults
    result['ms']={name:dist([row[name] for row in result['checks'] if row[name]!=None])
         for name in ('resize','query','shot')}
    result['ms']['twoFrames']=dist([row['frames']['elapsed'] for row in result['checks']])
    return result

if __name__=='__main__':
    arg=argparse.ArgumentParser()
    arg.add_argument('output',type=Path)
    arg.add_argument('--camera',type=Path)
    arg.add_argument('--cycles',type=int,default=3)
    opts=arg.parse_args()
    faulthandler.dump_traceback_later(90,repeat=True)
    with Fixture() as f,browser(camera=opts.camera) as app:
        out=run(f,app,opts.cycles)
    opts.output.write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
    faulthandler.cancel_dump_traceback_later()
    print(out['ms'],flush=True)
    assert not out['pageErrors'] and not any(r['problems'] for r in out['checks'])

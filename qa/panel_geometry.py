"""Measure Circle displacement when swapping the default mixer for chat.

Use --public on the root of a source or release public tree. With --record
we keep non-zero motion too, to make a before/after comparison possible.
"""
from pathlib import Path
import argparse,json
from fixture import Fixture,HERE
from local import browser,client,open_lobby,create,join,wait_audio

POSITION="""()=>{
 const $=q=>document.querySelector(q);
 const get=q=>$(q)?.getBoundingClientRect();
 const rounded=n=>Math.round(n*100)/100;
 const point=el=>[rounded(el.x+el.width/2),rounded(el.y+el.height/2)];
 const center=get('.field-self'),call=get('.room-shell .room-app');
 const panel=get('.room-shell.chat-panel-open #workspaceChat')||get('.room-shell #vnMix');
 return {width:innerWidth,chat:!!$('.room-shell.chat-panel-open'),panel:rounded(panel.width),
  stage:rounded(call.width),avatar:point(center),origin:point(call),
  samePortrait:window.__portrait===$('.field-self'),
  overflow:Math.max(0,document.documentElement.scrollWidth-innerWidth)};
}"""
def measure(tree,record=False):
    prefs={'voxora-room-view':'field','voxora-field-hint':'1'}
    with Fixture(public=tree) as f,browser() as b:
        p=client(b,prefs=prefs)
        p.set_default_timeout(18000)
        q=client(b,width=820,height=610,prefs={'voxora-room-view':'compact'})
        open_lobby(p,f.origin)
        create(p)
        join(q,p.url)
        wait_audio(p,28000)
        p.bring_to_front()
        p.wait_for_selector('.field-self')
        p.wait_for_selector('#mixResizeHandle')
        p.evaluate('()=>{window.__portrait=document.querySelector(".field-self")}')
        samples=[]
        for width,height in ((1340,800),(1440,900),(1680,945),(1920,1080),(2560,1440),(3840,2160)):
            p.set_viewport_size(dict(width=width,height=height))
            p.wait_for_timeout(500)
            points=[p.evaluate(POSITION)]
            for mode in ('chat','mix'):
                p.click('#chatToggle')
                p.wait_for_selector('#'+mode+'ResizeHandle')
                p.mouse.move(12,12)
                p.wait_for_timeout(500)
                points.append(p.evaluate(POSITION))
            assert [s['chat'] for s in points]==[False,True,False],points
            assert all(s['samePortrait'] and not s['overflow'] for s in points),points
            delta=[round(max(abs(s['avatar'][i]-points[0]['avatar'][i]) for s in points),2) for i in (0,1)]
            samples.append(dict(viewport=[width,height],samples=points,peakShiftPx=delta))
            print(width,'shift',delta,'panel widths',[s['panel'] for s in points],flush=True)
            if not record:
                assert max(delta)<=1,points
                assert all(s['panel']==340 and s['stage']==points[0]['stage'] for s in points),points
        for page in (p,q):
            wait_audio(page,12000)
            assert not page.faults,page.faults
        return dict(chromium=b.version,room='field',freshWorkspace=True,rtpStillConnected=True,measurements=samples)

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('--record',action='store_true')
    parser.add_argument('--public',type=Path,default=HERE/'public')
    args=parser.parse_args()
    if args.out.exists() or not __debug__:parser.error('Use a new filename and enable checks')
    result=measure(args.public.resolve(strict=True),args.record)
    args.out.write_text(json.dumps(result,indent=2)+'\n')

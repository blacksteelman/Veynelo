"""Interrupt a local application module. Verify recovery and stable first paint."""
import argparse,json
from pathlib import Path
from fixture import Fixture
from local import browser,client,open_lobby
from stage_clients import save

def launch(f,b,shots):
    pages=[]
    for index,(theme,scheme,mode) in enumerate([('glass','dark','balanced'),('midnight','light','disabled'),('olive','dark','minimal'),('glass','dark','disabled'),('midnight','light','balanced')]):
        pref={'surface':theme,'mode':scheme,'motionMode':mode}
        p=client(b,prefs={'voxora-design-v1':json.dumps(pref)})
        # A real failed HTTP resource, not a fabricated application error.
        target='**/layout.js*' if index==2 else '**/next/voice-link.js'
        if index>=3:
            target='**/next/render.css' if ((f.public/'next/render.css').is_file() or any(f.public.glob('vnext-*/next/render.css'))) else '**/next/system.css'
        count=[]
        def lose(route):
            count.append(1)
            if index==4:
                body='html { display: contents }' if target.endswith('render.css') else ''
                route.fulfill(status=200,content_type='text/css',body=body)
            else:route.abort('failed')
        print(theme,scheme,mode,target,'damaged' if index==4 else 'interrupted',flush=True)
        p.route(target,lose)
        p.goto(f.origin,wait_until='commit')
        assert p.wait_for_selector('#vnBootRetry:visible',timeout=7200)
        assert count and not p.locator('#newRoomRail').count()
        paused=p.locator('.vn-start-track').evaluate('el=>el.getAnimations().length===0||getComputedStyle(el).display==="none"')
        label=p.locator('#vnBootState').inner_text()
        assert 'загрузить' in label and paused
        assert p.locator('#vnBoot').evaluate('el=>getComputedStyle(el,"::after").content==="none"')
        assert p.locator('#vnBoot').evaluate('el=>el.getAnimations({subtree:true}).every(x=>x.playState!=="running")')
        color=p.locator('#vnBoot').evaluate('el=>getComputedStyle(el).backgroundColor')
        if index==0:save(p,shots,'24-retry')
        if index==3:save(p,shots,'retry-styles')
        n=len(p.faults)
        p.unroute(target,lose)
        p.click('#vnBootRetry')
        p.wait_for_selector('#newRoomRail')
        assert p.locator('#vnBoot').count()==0
        assert p.evaluate("document.documentElement.dataset.design")==theme
        assert p.evaluate("document.documentElement.dataset.colorScheme")==scheme
        assert len(p.faults)==n
        p.close()
        pages.append(dict(scheme=scheme,theme=theme,failedAsset=target,damaged=index==4,verifiedRecovery=True,bootColor=color,noMotionOnError=paused))
    assert len(set(row['bootColor'] for row in pages))==3
    return pages

if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('out',type=Path)
    ap.add_argument('--shots',type=Path)
    args=ap.parse_args()
    with Fixture() as f,browser(speech=False) as b:
        results=launch(f,b,args.shots)
        print(results)
        args.out.write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n')

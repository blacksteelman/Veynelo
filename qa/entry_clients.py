"""Exercise first use, cancellation, microphone cleanup and a late real Rust join."""
from pathlib import Path
import argparse,json,time
from fixture import Fixture
from http_api import Client
from local import browser,client,open_lobby,until
from stage_clients import save,artwork,artist

observe="""()=>{
  const media=navigator.mediaDevices;
  const open=media.getUserMedia.bind(media);
  const tracks=window.__observedInputs=[];
  media.getUserMedia=async (...args)=>{
    const stream=await open(...args);
    tracks.push(...stream.getAudioTracks());
    return stream;
  };
}"""
closed="()=>__observedInputs.length>0 && __observedInputs.every(t=>t.readyState==='ended')"
running="()=>__observedInputs.some(t=>t.readyState==='live')"

def run(f,b,shots=None):
    p=artist(b,artwork(b))
    open_lobby(p,f.origin)
    p.evaluate(observe)
    out={'layouts':[]}
    def fits(sel):
        for w,h in ((1440,900),(782,570),(364,616),(320,510)):
            p.set_viewport_size({'width':w,'height':h})
            p.wait_for_timeout(115)
            dims=p.locator(sel).evaluate("""el=>{
                const r=el.getBoundingClientRect();
                const clip=[...el.querySelectorAll('button:not([hidden]),label,input,div')].filter(
                  b=>!b.closest('[aria-hidden=true]')&&b.clientWidth&&b.scrollWidth>b.clientWidth+2&&getComputedStyle(b).overflowX!=='auto'
                ).map(b=>b.id||b.className);
                return [Math.floor(r.left),Math.round(r.right),r.top,r.bottom,el.scrollWidth-el.clientWidth,clip];
            }""")
            assert dims[0]>=0 and dims[1]<=w and dims[2]>=-1 and dims[3]<=h+1 and dims[4]<=2 and not dims[5], (sel,w,dims)
            out['layouts'].append([sel,w,h])
        p.set_viewport_size({'width':1440,'height':900})
    def start():
        p.click('#lobbyHow')
        p.click('#firstSetupGuide')
    p.click('#lobbyHow')
    fits('.andu-info-modal')
    p.click('[data-info-open=data]')
    fits('.andu-info-modal')
    p.press('#closeAnduInfo','Escape')
    start()
    p.fill('#firstRunName','Даша')
    p.click('[data-first-preset=midnight]')
    fits('.first-run-modal')
    save(p,shots,'25-onboarding')
    p.keyboard.press('Tab')
    p.click('#firstRunNext')
    p.click('#firstRunOutput')
    p.click('#firstRunMic')
    until(p,running)
    start_clock=time.monotonic()
    levels=p.evaluate("""async()=>{
        const sample=[];
        for(let i=0;i<15;i++){
            sample.push(+document.querySelector('.first-run-meter').ariaValueNow);
            await new Promise(r=>setTimeout(r,80));
        }
        return sample;
    }""")
    assert len(set(levels))>1 and max(levels)>0
    save(p,shots,'26-microphone')
    until(p,closed)
    out.update(meterSamples=levels,trackReleasedMs=round((time.monotonic()-start_clock)*1000))
    fits('.first-run-modal')
    p.click('#firstRunNext')
    fits('.first-run-modal')
    p.click('#firstRunFinish')
    p.reload()
    p.wait_for_selector('#newRoomRail')
    assert p.evaluate("localStorage.getItem('voxora-name')==='Даша' && document.documentElement.dataset.design==='midnight'")
    out.update(preservedName=True,preservedSurface=True)
    p.evaluate(observe)
    start()
    p.fill('#firstRunName','Отменено')
    p.click('#firstRunNext')
    p.click('#firstRunMic')
    until(p,running)
    t=time.monotonic()
    p.keyboard.press('Escape')
    until(p,closed,2000)
    out.update(cancelTrackReleasedMs=round((time.monotonic()-t)*1000))
    p.click('#newRoomRail')
    assert p.input_value('#name')=='Даша'
    p.fill('#newRoomTitle','Звуковая студия')
    late=[]
    def hold(route):
        actual=route.fetch()
        assert actual.status==200
        late.append((route,actual))
    p.route('**/api/join',hold)
    p.click('#join')
    p.wait_for_selector('.join-progress li[data-complete]')
    until(p,running)
    save(p,shots,'27-connection')
    # The diagnostic panel below the joining form may scroll on a phone.
    fits('#lobbyConnectCard .vn-entry-main')
    assert len(late)==1
    p.click('#cancelJoin')
    p.wait_for_selector('.join-notice')
    (route,actual)=late.pop()
    data=actual.json()
    with p.expect_response('**/api/leave') as leaving:
        route.fulfill(response=actual)
    assert leaving.value.ok
    until(p,closed)
    check=Client(f.origin,'Даша')
    check.room_auth={'peerId':data['peer']['id'],'token':data['token']}
    check.room('/api/resume',ok=(401,403,404,410))
    out.update(cancelAfterIssue=dict(leave=leaving.value.status,resume=check.calls[-1][2]))
    p.unroute('**/api/join')
    p.route('**/api/join',lambda r:r.abort('internetdisconnected'))
    p.click('#join')
    alert=p.locator('.vn-entry-main .error:visible')
    alert.wait_for()
    assert 'микрофон' not in alert.inner_text().lower()
    out.update(networkError=alert.inner_text())
    until(p,closed)
    p.unroute('**/api/join')
    p.click('#join')
    p.wait_for_selector('#leave')
    assert p.evaluate("location.pathname.startsWith('/room/')")
    out['retryJoined']=True
    p.click('#leave')
    until(p,closed)
    assert not p.faults,p.faults
    p.context.close()
    return out

if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('out',type=Path)
    ap.add_argument('--shots',type=Path)
    args=ap.parse_args()
    with Fixture() as f,browser() as b:
        result=run(f,b,args.shots)
        args.out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
        print(result)

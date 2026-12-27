"""Three separate Chromium processes, two real getDisplayMedia browser tabs.
Use the original Rust .41 binary + local TURN only. No fabricated track/stats.
The sources are derived from the project's artwork and QA microphone input.
"""
import argparse,json,time
from pathlib import Path
from playwright.sync_api import sync_playwright
from fixture import Fixture
from display_source import browser_tabs,prepare
from stage_clients import artwork,save
from local import open_lobby,create,join,wait_audio,until
from video_clients import instrumented,start,watch,capture

WRAP='#screenStage .screen-video-wrap'
VID=WRAP+' video'
PREVIEW='#screenStage [data-screen-side-owner]'
STAGE='#screenStage'
TWO="""()=>{const a=[...document.querySelectorAll('.vn-vision video')];
    return a.length===2&&a.every(v=>v.videoWidth>0&&v.readyState>=2&&!v.paused&&v.srcObject?.active)}"""
MEASURE="""()=>{
 const stage=document.querySelector('#screenStage'),room=stage.closest('.room-content'),b=stage.getBoundingClientRect();
 const box=el=>{const r=el.getBoundingClientRect();return [r.width,r.height].map(Math.round);};
 const visible=e=>e.getBoundingClientRect().width&&e.getBoundingClientRect().height;
 const outside=[...stage.querySelectorAll('.vn-deck button, .vn-arrangement button,.screen-heading button, .vn-vision>[data-share],.vn-vision .screen-side-item')]
    .filter(visible).filter(el=>{const r=el.getBoundingClientRect();return r.left<b.left-2||r.right>b.right+2||r.bottom>b.bottom+2||r.top<b.top-2;});
 return {w:innerWidth,h:innerHeight,mode:stage.dataset.stageView,
     stage:box(stage),primary:box(stage.querySelector('.screen-video-wrap')),
     secondary:box(stage.querySelector('.screen-side-item')),strip:stage.querySelector('.vn-vision').dataset.strip,
     excess:[room.scrollWidth-room.clientWidth,room.scrollHeight-room.clientHeight],
     outside:outside.map(e=>[e.tagName,e.className,e.title].join(' '))};
}"""
def report(*msg):print(*msg,flush=True)

def test_mode(page,mode):
    page.click('#screenStage [data-view="'+mode+'"]')
    page.wait_for_selector('#screenStage[data-stage-view="'+mode+'"]')
    if mode!='focus':until(page,TWO,20000)
    page.wait_for_timeout(325)

def layout_checks(page,shots):
    rows=[]
    for mode in ['rail','grid']:
        test_mode(page,mode)
        for w,h in [(1920,1080),(2560,1440),(3840,2160),(1480,900),(1110,660),(980,676),
                    (770,600),(390,720),(320,545),(715,412),(1280,720)]:
            page.set_viewport_size(dict(width=w,height=h))
            page.wait_for_timeout(440)
            row=page.evaluate(MEASURE)
            rows.append(row)
            if w in (980,390) or row['outside'] or max(row['excess'])>2:
                save(page,shots,'broadcast-%s-%d'%(mode,w))
    page.set_viewport_size(dict(width=1716,height=998))
    page.wait_for_timeout(420)
    return rows

def source(tab,mount):
    page=mount(tab.context)
    tab.bring_to_front()
    return page

def ready(page):
    until(page,"""async()=> (await __voxoraDebug.voiceStats())
        .filter(t=>t.state==='connected' && t.received>15 && t.sent>0).length===2""",35000)

def drag(page,selector,dx,dy,n=6):
    box=page.locator(selector).bounding_box()
    x,y=box['x']+box['width']*.5,box['y']+box['height']*.5
    page.mouse.move(x,y)
    page.mouse.down()
    page.mouse.move(x+dx,y+dy,steps=n)
    page.mouse.up()
    page.wait_for_timeout(285)

def mini(r,shots):
    r.click('[data-screen-mini]')
    r.wait_for_selector('.screen-mini [data-mini-move]')
    r.wait_for_timeout(255)
    box=lambda:r.locator(STAGE).bounding_box()
    pos=lambda:r.evaluate("JSON.parse(localStorage.getItem('voxora-screen-position'))")
    before=box()
    drag(r,'[data-mini-move]',-903,423)
    after=box()
    assert after['x']<before['x']-470 and after['y']>before['y']+210,(before,after)
    r.press('[data-mini-move]','ArrowRight')
    r.wait_for_timeout(157)
    moved=box()
    assert abs(moved['x']-after['x']-18)<1,(moved,after)
    saved=pos()
    save(r,shots,'broadcast-mini')
    covers=r.evaluate('''()=>{const rect=e=>e.getBoundingClientRect(),a=rect(document.querySelector('#screenStage'));
     return [...document.querySelectorAll('.live-field .field-avatar,.live-field .field-caption,.v6-stage-heading')]
       .map(rect).filter(b=>b.width&&b.height&&b.left<a.right&&b.right>a.left&&b.top<a.bottom&&b.bottom>a.top).length}''')
    assert not covers,(before,after,moved,covers)
    info=dict(movedRight=moved['x']-after['x'],position=saved,covered=covers)
    r.click('[data-screen-fullscreen]')
    r.wait_for_selector('.screen-expanded')
    r.keyboard.press('Escape')
    r.wait_for_selector('.screen-mini [data-mini-move]',timeout=2500)
    r.set_viewport_size(dict(width=868,height=605))
    r.wait_for_timeout(440)
    small=box()
    assert small['x']>=0 and small['y']>=0 and small['x']+small['width']<=868 and small['y']+small['height']<=605,small
    assert saved==pos()
    info['resized']=small
    r.press('[data-mini-move]','Home')
    assert pos()==dict(x=1,y=0)
    r.click('[data-screen-mini]')
    r.set_viewport_size(dict(width=1716,height=998))
    r.wait_for_selector('#screenStage:not(.screen-mini)')
    return info

def run(f,a,b,c,shots):
    (ba,ma),(bb,mb),(bc,_)=a,b,c
    art=artwork(ba)
    pages=[instrumented(app,width=1120 if i<2 else 1716,height=760 if i<2 else 998,
            prefs={'voxora-avatar-data':art[i],'voxora-field-hint':'1','voxora-room-view':'field'})
           for i,app in enumerate([ba,bb,bc])]
    for pg in pages:pg.set_default_timeout(22000)
    p,q,r=pages
    out=dict(browsers=3,transport='17.0.41 Rust; TURN TCP loopback',profile='720p30',microphone='Chromium WAV')
    try:
        model=source(p,ma)
        speech=source(q,mb)
        out['sources']=[t.evaluate('window.ready') for t in (model,speech)]
        report('Starting',out['sources'])
        open_lobby(p,f.origin)
        create(p,'Студия звука','Алина')
        join(q,p.url,'Марк')
        join(r,p.url,'Саша')
        for pg in pages:ready(pg)
        report('Three connections with bidirectional audio')
        start(p,720,30)
        watch(p)
        watch(r)
        report('First display',p.evaluate(capture,'outbound')['player'])
        save(r,shots,'broadcast-focus')
        start(q,720,30)
        until(q,"""()=>document.querySelector('[data-screen-owner]').textContent==='Твой экран'&&
            !!document.querySelector('#screenStage .screen-video-wrap video').srcObject""",24000)
        watch(q)
        # The presenters no longer receive one another's streams by default.
        # Request an actual thumbnail on q to exercise two distinct outgoing
        # streams from p, while r still watches the high-resolution source.
        test_mode(q,'rail')
        r.wait_for_selector('#screenStage [data-screen-side]')
        test_mode(r,'rail')
        save(r,shots,'broadcast-rail')
        out['capture']=[z.evaluate(capture,'outbound')['player'] for z in [p,q]]
        report('Two sources',out['capture'])
        assert all(s.get('displaySurface')=='browser' for s in out['capture'])
        assert r.eval_on_selector(PREVIEW+' video','v=>v.muted')
        r.wait_for_selector('#screenStage[data-playback=live]')
        assert r.eval_on_selector(VID,'v=>!!(window.mainPlayer=v)')
        assert r.eval_on_selector(PREVIEW+' video','v=>!!(window.previousPreview=v)')
        test_mode(r,'grid')
        save(r,shots,'broadcast-grid')
        until(p,"()=>document.querySelector('[data-sent-to]')?.textContent==='2'",22000)
        p.click('.vn-video-stats')
        until(p,"()=>document.querySelectorAll('#vnVideoReport dl').length===2",11000)
        out['senderReports']=p.locator('#vnVideoReport dl').count()
        save(p,shots,'broadcast-sender')
        p.keyboard.press('Escape')
        report('Sender count',out['senderReports'])
        r.click(PREVIEW)
        until(r,TWO,18000)
        assert r.eval_on_selector(VID,'v=>v===window.mainPlayer&&!window.previousPreview.srcObject')
        assert r.locator('[data-screen-owner]').text_content()=='Марк'
        # Change real captured pixels. Compare the decoded player counters.
        sample=r.evaluate(capture,'inbound')
        drag(model,'body',42,27,9)
        speech.mouse.move(235,265)
        speech.mouse.move(770,265,steps=19)
        def delta():
            now=r.evaluate(capture,'inbound')
            return [b['framesDecoded']-a['framesDecoded'] for a,b in zip(sample['peers'],now['peers'])]
        out['decodedChanges']=delta()
        for _ in range(25):
            if len(out['decodedChanges'])==2 and min(out['decodedChanges'])>0:break
            r.wait_for_timeout(180)
            out['decodedChanges']=delta()
        report('Decoded',out['decodedChanges'])
        assert len(out['decodedChanges'])==2 and min(out['decodedChanges'])>0
        test_mode(r,'focus')
        r.click('[data-screen-zoom]')
        r.press('#vnInspection input','End')
        assert r.locator('#vnInspection output').text_content()=='300%'
        r.press('#vnInspection input','Escape')
        drag(r,WRAP,235,-66,9)
        x=lambda:r.eval_on_selector(WRAP,"e=>parseInt(e.style.getPropertyValue('--vn-pan-x'))")
        before=x()
        assert abs(before-235)<2,before
        r.press(WRAP,'ArrowRight')
        r.wait_for_timeout(118)
        assert x()==before-32
        out['pan']=dict(pointer=before,keyboard=x())
        r.press(WRAP,'0')
        assert r.eval_on_selector(WRAP,"e=>!e.classList.contains('is-zoomed')")
        r.click('[data-screen-zoom]')
        for _ in range(5):r.press('#vnInspection input','ArrowRight')
        save(r,shots,'broadcast-inspection')
        r.press('#vnInspection input','Escape')
        r.click('[data-screen-fullscreen]')
        r.wait_for_selector('#screenStage.screen-expanded[data-presentation]')
        out['fullscreen']=r.locator(STAGE).get_attribute('data-presentation')
        r.click('[data-screen-tab][aria-pressed=true]')
        r.keyboard.press('ArrowLeft')
        r.keyboard.press('Enter')
        until(r,"()=>document.querySelector('[data-screen-owner]').textContent==='Алина'")
        assert r.eval_on_selector(VID,'v=>v===mainPlayer&&!v.closest(".is-zoomed")')
        assert r.locator('.screen-expanded').count()==1
        r.click('[data-screen-zoom]')
        r.press('#vnInspection input','Escape')
        assert r.locator('.screen-expanded').count()==1
        r.keyboard.press('Escape')
        r.wait_for_selector('.screen-expanded',state='detached')
        report('Fullscreen',out['fullscreen'])
        out['mini']=mini(r,shots)
        report('Mini',out['mini'])
        out['sizes']=layout_checks(r,shots)
        invalid=[s for s in out['sizes'] if s['outside'] or max(s['excess'])>2 or min(s['primary']+s['secondary'])<1]
        report('Geometry',len(out['sizes']),'issues',invalid)
        r.eval_on_selector(PREVIEW+' video','v=>{window.previousPreview=v}')
        r.click('[data-screen-watch]')
        r.wait_for_selector('.screen-collapsed[data-playback=hidden]')
        assert r.evaluate('!mainPlayer.srcObject&&!previousPreview.srcObject')
        save(r,shots,'broadcast-hidden')
        watch(r)
        until(r,TWO,14000)
        out['savedLayout']=r.evaluate("localStorage.getItem('voxora-screen-layout')")
        assert out['savedLayout']=='grid'
        q.click('#shareScreen')
        r.wait_for_selector('#screenStage[data-stage-view=focus]')
        p.click('#shareScreen')
        r.wait_for_selector(STAGE,state='hidden')
        r.wait_for_selector('.people-grid[data-seats=monitor]',state='detached')
        r.wait_for_selector('#vnViews [data-option=field]')
        out['returnTo']=r.evaluate("localStorage.getItem('voxora-room-view')")
        assert out['returnTo']=='field'
        assert r.evaluate('!mainPlayer.srcObject&&!previousPreview.srcObject')
        for pg in pages:ready(pg)
        save(r,shots,'broadcast-return',650)
        out['errors']=sum([x.faults for x in pages],[])
        assert not out['errors'],out['errors']
        assert not invalid,invalid
        report('Returned to',out['returnTo'])
        return out
    except Exception:
        for i,pg in enumerate(pages):
            report('Faults',i,pg.faults[:3])
            if not pg.is_closed():save(pg,shots,'broken-view-'+str(i))
        raise
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('out',type=Path)
    parser.add_argument('--shots',type=Path)
    args=parser.parse_args()
    prepare()
    with Fixture() as f,sync_playwright() as api,browser_tabs(api,'model') as a,browser_tabs(api,'speech') as b,browser_tabs(api,'viewer') as c:
        result=run(f,a,b,c,args.shots)
        args.out.write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')

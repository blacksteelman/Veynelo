"""Private tab review, a live peer and a late joiner, isolated original .41 server.
The only simulated API in this suite is enumeration of process-audio windows.
Nothing is injected into RTCPeerConnection stats or real getDisplayMedia.
"""
import argparse,json
from pathlib import Path
from playwright.sync_api import sync_playwright
from fixture import Fixture
from display_source import prepare,browser_tabs
from local import open_lobby,create,join,until,wait_audio
from stage_clients import artwork,save
from video_clients import instrumented,watch

MODAL='.screen-options-modal'
REVIEW=MODAL+' [data-screen-review]'
START=MODAL+' [data-screen-start]'
THUMB='.vn-screen-check video'

MEASURE="""()=>{
 const q=s=>document.querySelector(s),r=el=>el.getBoundingClientRect();
 const o=q('.screen-options-modal'),b=r(o),outside=[];
 for(const e of [o,...o.querySelectorAll('.vn-capture-actions button, .vn-capture-frame, .vn-capture-readout, [data-feature-close], .screen-setup-actions')]){
   const a=r(e);if(!a.width)continue;
   if(a.top<-1||a.left<-1||a.right>innerWidth+1||a.bottom>innerHeight+1||a.left<b.left-2||a.right>b.right+2||e.scrollWidth>e.clientWidth+2)
      outside.push(e.className+' '+e.textContent.slice(0,24));
 }
 const inner=q('.vn-screen-check:not([hidden])')||q('.vn-projection');
 return {size:[innerWidth,innerHeight],inReview:!!q('.is-reviewing'),
  widthOver:inner.scrollWidth-inner.clientWidth,outside};
}"""
STATES="""()=>[...__qaPeers].filter(x=>x.connectionState==='connected')
 .map(c=>c.getSenders().map(s=>s.track).filter(Boolean).map(t=>t.kind))"""
def matrix(p,shots,which):
    rows=[]
    for w,h in [(1440,900),(1920,1080),(1024,600),(865,529),(768,560),(675,625),(512,590),(390,720),(320,545),(736,380),(446,400)]:
        note(which,w,h)
        p.set_viewport_size(dict(width=w,height=h))
        p.wait_for_timeout(285)
        row=p.evaluate(MEASURE)
        if w in [390,736] or row['widthOver']>2 or row['outside']:
            save(p,shots,'source-'+which+'-'+str(w))
        rows.append(row)
    p.set_viewport_size(dict(width=1440,height=900))
    p.wait_for_timeout(285)
    return rows

def state(p):
    return p.evaluate(STATES)
def note(*msg):print(*msg,flush=True)
def inspect(p):
    p.click(REVIEW)
    until(p,"""()=>{const v=document.querySelector('.vn-screen-check video');return v?.videoWidth>0&&!v.paused&&v.muted&&
      !document.querySelector('.screen-options-modal [data-screen-start]').disabled}""",24000)
    p.eval_on_selector(THUMB,"v=>{window.checkedDisplay=v.srcObject.getVideoTracks()[0];}")
def ended(p):
    until(p,"()=>checkedDisplay.readyState==='ended'")
def run(f,a,b,shots):
    (ba,ma),(bb,_)=a,b
    pictures=artwork(ba)
    lead,guest,late=peers=[instrumented(app,prefs={'voxora-avatar-data':pictures[i],'voxora-field-hint':'1'})
        for i,app in enumerate([ba,bb,bb])]
    for pg in peers:pg.set_default_timeout(23000)
    calls=[]
    lead.on('request',lambda req:calls.append('screen') if req.url==f.origin+'/api/screen' and req.method=='POST' else None)
    model=ma(ba.new_context(service_workers='block'))
    lead.bring_to_front()
    out=dict(capture=model.evaluate('ready'),release='17.0.41',provider='Chromium tab; real local TURN, virtual mics')
    try:
        open_lobby(lead,f.origin)
        create(lead,'Работа со звуком','Алина')
        join(guest,lead.url,'Саша')
        wait_audio(lead,27000)
        lead.click('#shareScreen')
        assert lead.get_attribute('[data-screen-preset="1080,60,detail"]','aria-pressed')=='true'
        lead.select_option('[data-screen-quality]','480')
        assert lead.is_visible('[data-vn-manual]')
        lead.click('[data-screen-preset="720,30,detail"]')
        assert not lead.is_visible('[data-vn-manual]')
        save(lead,shots,'source-options')
        out['sizes']=matrix(lead,shots,'options')
        inspect(lead)
        save(lead,shots,'source-local')
        out['before']=state(lead)
        assert out['before']==[['audio']],out['before']
        assert not calls and not guest.is_visible('#screenStage')
        note('Local only',out['before'])
        # While the host is examining the image a new client joins normally.
        join(late,lead.url,'Марк')
        wait_audio(late,30000)
        until(lead,"()=>("+STATES+")().length===2",30000)
        out['afterJoin']=state(lead)
        assert out['afterJoin']==[['audio'],['audio']],out['afterJoin']
        assert not calls and all(not p.is_visible('#screenStage') for p in peers)
        note('Late join',out['afterJoin'])
        out['sizes']+=matrix(lead,shots,'review')
        assert lead.locator('.vn-capture-frame').evaluate('b=>b.clientHeight>90')
        lead.click(REVIEW)
        ended(lead)
        assert lead.locator('[data-screen-quality]').input_value()=='720'
        assert not calls
        out['backReleases']=True
        inspect(lead)
        lead.keyboard.press('Escape')
        ended(lead)
        lead.wait_for_selector(MODAL,state='detached')
        assert not calls
        out['escapeReleases']=True
        lead.click('#shareScreen')
        lead.click('[data-screen-preset="720,30,detail"]')
        inspect(lead)
        out['publishRequestsBeforeConfirmation']=len(calls)
        lead.click(START)
        watch(lead);watch(guest);watch(late)
        assert len(calls)==1,calls
        out['sameTrack']=lead.eval_on_selector('#screenStage video','v=>v.srcObject.getVideoTracks()[0]===checkedDisplay')
        assert out['sameTrack']
        out['sent']=state(lead)
        assert len(out['sent'])==2 and all('video' in x for x in out['sent'])
        note('Confirmed',out['sent'])
        lead.click('#shareScreen')
        ended(lead)
        late.wait_for_selector('#screenStage',state='hidden')
        assert len(calls)==2
        # Simulate the process window list only. Never grant OS audio access.
        lead.evaluate("""()=>{
          window.voxoraDesktop={
            getMediaCapabilities:async()=>({applicationAudio:true}),
            getApplicationAudioWindows:async()=>window.__testWindows};
          window.__testWindows=[{id:'test-a',name:'Редактор звука'},{id:'test-b',name:'Тест <em>окно</em>'}]}
        """)
        lead.click('#shareScreen')
        lead.click('label:has([data-share-audio]) b')
        lead.wait_for_selector('#vnShareSound')
        assert lead.is_disabled(START) and lead.is_disabled(REVIEW)
        assert not lead.locator('#vnShareSound em').count()
        lead.select_option('#vnShareSound','test-a')
        assert lead.is_enabled(START)
        lead.evaluate("window.__testWindows[0].name='Изменилось'")
        lead.click('.vn-pick-audio button')
        until(lead,"()=>document.getElementById('vnShareSound').value===''")
        assert lead.is_disabled(START)
        lead.keyboard.press('Escape')
        lead.evaluate("delete window.voxoraDesktop")
        out['audioWindows']='enumeration contract only, no OS sound, mandatory selection and invalidation after title change'
        out['errors']=sum([x.faults for x in peers],[])
        assert not out['errors'],out['errors']
        invalid=[i for i in out['sizes'] if i['outside'] or i['widthOver']>2]
        assert not invalid,invalid
        note('Passed',len(out['sizes']))
        return out
    except Exception:
        note('Page errors',lead.faults)
        save(lead,shots,'failed-review')
        raise
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('out',type=Path)
    parser.add_argument('--shots',type=Path)
    args=parser.parse_args()
    prepare()
    with Fixture() as f,sync_playwright() as api,browser_tabs(api,'model') as a,browser_tabs(api,'viewer') as b:
        out=run(f,a,b,args.shots)
        args.out.write_text(json.dumps(out,indent=2,ensure_ascii=False)+'\n')

"""Observe genuine sender tracks and existing /api/screen over local TCP TURN.
No fake statistics. A controlled lost HTTP acknowledgement is induced by Playwright.
"""
import argparse,json
from pathlib import Path
from fixture import Fixture
from local import browser,open_lobby,create,join,wait_audio,until
from video_clients import instrumented,watch
from device_clients import picker

PAUSE='[data-screen-pause]'
SOUND='[data-screen-sound]'
STATE="""()=>{
 const peer=[...__qaPeers].find(c=>c.connectionState==='connected');
 const send=peer.getTransceivers().map(t=>t.sender.track).filter(t=>t);
 const preview=document.querySelector('#screenStage .screen-video-wrap video');
 const program=preview.srcObject?.getAudioTracks()[0];
 const voice=send.find(t=>t.kind==='audio'&&program!==t);
 const video=send.find(t=>t.kind==='video');
 return {video:video?.enabled,microphone:voice?.enabled,program:program?.enabled,
   viaSender:!!program&&send.includes(program),playing:!preview.paused,
   routable:!!preview.dataset.programAudio,route:preview.sinkId===localStorage.getItem('voxora-direct-output')};
}"""
def select(p):
    group=picker(p,'output')
    group.locator('[data-option="1"]').click()
    group.wait_for(state='detached')
    assert p.evaluate("Boolean(localStorage['voxora-direct-output'])")
def run(f,b):
    lead,viewer=instrumented(b),instrumented(b)
    out={'source':'2 Chromium WebRTC clients, virtual display audio and WAV microphone.'}
    for page in (lead,viewer):page.set_default_timeout(20000)
    open_lobby(lead,f.origin);create(lead)
    join(viewer,lead.url)
    for p in (lead,viewer):wait_audio(p,23500)
    select(lead)
    def display(sound):
        lead.click('#shareScreen')
        lead.click('[data-screen-preset="720,30,detail"]')
        if lead.is_checked('[data-share-audio]')!=sound:lead.click('[data-share-audio]')
        if sound and not lead.is_checked('[data-system-audio]'):lead.click('[data-system-audio]')
        lead.click('.screen-options-modal [data-screen-start]')
        for page in (lead,viewer):watch(page)
    display(False)
    assert lead.evaluate(STATE)['routable'] is False
    assert not lead.get_by_text('Не удалось выбрать аудиовыход трансляции').count()
    assert not lead.get_by_text('Не удалось выбрать выход трансляции',exact=False).count()
    out['silentPresenterSkippedRouting']=True
    select(viewer)
    lead.click('#shareScreen')
    viewer.wait_for_selector('#screenStage',state='hidden')
    display(True)
    until(lead,"()=>("+STATE+")().viaSender",15000)
    until(viewer,"()=>{const v=document.querySelector('#screenStage .screen-video-wrap video');return v.dataset.programAudio==='1'&&v.sinkId===localStorage['voxora-direct-output']&&!v.muted}",15500)
    out['viewerOutputWhenProgramPresent']=True
    out['before']=lead.evaluate(STATE)
    assert out['before']['program'] and out['before']['video'] and out['before']['microphone'],out['before']
    lead.evaluate("""()=>{
      const target=document.querySelector('[data-screen-pause] [data-transport]');
      window.__paths={changes:0,finished:0,attached:true};
      const trace=new MutationObserver(()=>{
        __paths.changes++;
        const shapes=new Set();
        const t0=performance.now();
        function paint(){
          const value=getComputedStyle(target).d;
          shapes.add(value);
          if(performance.now()-t0<300)return requestAnimationFrame(paint);
          if(shapes.size>1)__paths.finished++;
          __paths.attached=__paths.attached&&target.isConnected;
        }
        paint();
      });
      trace.observe(target,{attributes:true,attributeFilter:['data-transport']});
    }""")
    def lost_after_commit(route):
        r=route.fetch()
        assert r.ok,r.status
        route.abort('connectionfailed')
    lead.route('**/api/screen',lost_after_commit,times=1)
    lead.click(PAUSE)
    viewer.wait_for_selector('#screenStage.screen-paused')
    until(lead,"()=>!document.querySelector('[data-screen-pause]').disabled")
    out['afterLostPauseAck']=lead.evaluate(STATE)
    def quiet(x):
        assert x['microphone'] and not x['program'] and not x['video'] and x['viaSender'],x
    quiet(out['afterLostPauseAck'])
    lead.route('**/api/screen',lambda r:r.abort('connectionfailed'),times=1)
    lead.click(PAUSE)
    until(lead,"()=>!document.querySelector('[data-screen-pause]').disabled")
    out['afterRejectedResume']=lead.evaluate(STATE)
    quiet(out['afterRejectedResume'])
    lead.click(PAUSE)
    until(lead,"()=>("+STATE+")().program")
    viewer.wait_for_selector('#screenStage.screen-paused',state='detached')
    until(viewer,"()=>!document.querySelector('#screenStage .screen-video-wrap video').muted")
    out['resumed']=lead.evaluate(STATE)
    assert out['resumed']['program'] and out['resumed']['video'] and out['resumed']['microphone']
    lead.click(SOUND)
    until(lead,"()=>!("+STATE+")().program")
    viewer.wait_for_selector(SOUND,state='hidden')
    lead.click(PAUSE)
    viewer.wait_for_selector('#screenStage.screen-paused')
    lead.click(PAUSE)
    until(lead,"()=>("+STATE+")().video")
    out['explicitAudioMuteSurvivesPause']=not lead.evaluate(STATE)['program']
    assert out['explicitAudioMuteSurvivesPause']
    lead.wait_for_timeout(390)
    out['playerMorph']=lead.evaluate('__paths')
    assert out['playerMorph']['attached'] and out['playerMorph']['changes']>=4,out['playerMorph']
    assert out['playerMorph']['finished']>=1,out['playerMorph']
    lead.click('#shareScreen')
    viewer.wait_for_selector('#screenStage',state='hidden')
    out['errors']=lead.faults+viewer.faults
    assert not out['errors'],out['errors']
    return out
if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('out',type=Path)
    args=cli.parse_args()
    with Fixture() as f,browser() as b:
        result=run(f,b)
        args.out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
        print(result)

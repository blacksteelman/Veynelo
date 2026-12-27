"""Original VEYNELO .41 server, legacy .41 and Next viewers, real Chromium
getUserMedia on a test camera. Permissions/hotplug races use explicit injected
API outcomes, labelled separately. Never stores device ids, labels or SDP.
"""
import argparse,json,hashlib,tempfile
from pathlib import Path
from statistics import median
from local import browser,open_lobby,create,join,wait_audio,until
from review_clients import MODAL,START,REVIEW,THUMB,STATES,matrix,state,ended,note
from stage_clients import save,artwork
from video_clients import instrumented,watch,capture,measure_frames
from compat_clients import legacy,ORIGINAL,continuous_speech
from fixture import Fixture
from video_controls import click_action
from camera_source import make_capture

CAMERA='#vnSourceKind [data-option=camera]'
SCREEN='#vnSourceKind [data-option=display]'
DEVICE='[data-screen-camera]'
DEVICE_SELECT=MODAL+' '+DEVICE
PAUSE='#screenStage [data-screen-pause]'
CAPTURE=r"""(()=>{
 const media=navigator.mediaDevices;
 const real=media.getUserMedia.bind(media);
 window.camTest={attempts:0,streams:[],mode:'',nonvideo:0};
 media.getUserMedia=async options=>{
   if(!options?.video){camTest.nonvideo++;return real(options);}
   camTest.attempts++;
   if(options.audio!==false)throw new Error('Do not request microphone from camera flow');
   if(camTest.mode==='denied')throw new DOMException('QA denied','NotAllowedError');
   const r=await real(options);
   camTest.streams.push(r);
   if(camTest.mode==='delay')await new Promise(done=>camTest.release=done);
   return r;
 }
 const list=media.enumerateDevices.bind(media);
 media.enumerateDevices=async()=>{
    const l=await list();
    return camTest.mode==='removed'?l.filter(d=>d.kind!=='videoinput'):l;
 }
})()"""
SENDER="""()=>[...__qaPeers].filter(p=>p.connectionState==='connected').map(p=>{
 const all=p.getTransceivers(),aud=all.filter(t=>t.receiver.track.kind==='audio'),vid=all.find(t=>t.receiver.track.kind==='video');
 const video=vid?.sender.track,mic=aud[0].sender.track,sound=aud[1]?.sender.track;
 return {microphone:!!mic?.enabled,same:window.mics?.get(p)===mic,
  program:!!sound,programLive:sound?.enabled===true,video:!!video,viewing:video?.enabled===true,
  screen:!!video?.getSettings()?.displaySurface,seen:video===window.checkedDisplay};
})"""
STOPPED="()=>camTest.streams.every(s=>s.getTracks().every(t=>t.readyState==='ended'))"
def inspect(p):
    p.click(START)
    until(p,"""()=>{const v=document.querySelector('.vn-screen-check video');
      return v?.videoWidth>0&&!v.paused&&v.muted&&v.srcObject?.getAudioTracks().length===0&&
       !document.querySelector('.screen-options-modal [data-screen-start]').disabled}""",20000)
    p.eval_on_selector(THUMB,"v=>{window.checkedDisplay=v.srcObject.getVideoTracks()[0];}")
def pause(p,value):
    until(p,"v=>{const t=document.querySelector('[data-screen-pause]');return t?.getAttribute('aria-pressed')===v&&!t.disabled}",13000,str(value).lower())
def camera(p):
    p.click('#shareScreen')
    p.click(CAMERA)
    until(p,"()=>document.querySelector('.screen-options-modal').classList.contains('with-camera')")
def no_output(p):
    assert all(not item['video'] and not item['program'] for item in p.evaluate(SENDER))
def summary(a,b):
    x,y=a['peers'][0],b['peers'][0]
    ms=y['timestamp']-x['timestamp']
    delta=lambda name:y[name]-x[name]
    times=b['captureToPresentationMs']
    return dict(size=[y['frameWidth'],y['frameHeight']],codec=y['codec'],route=y['route'],
        intervalMs=round(ms),decoded=delta('framesDecoded'),dropped=delta('framesDropped'),lost=delta('packetsLost'),
        received=delta('packetsReceived'),rttMs=round(1000*y['rtt'],1),fps=round(delta('framesDecoded')*1000/ms,2),
        kbps=round(8*delta('bytesReceived')/ms),frameDelaySamples=len(times),
        captureToPresentationMsMedian=round(median(times),2) if times else None)
def stats(lead,watchers):
    lead.wait_for_timeout(1600)
    before=[p.evaluate(capture,'inbound') for p in watchers]
    for p in watchers:p.evaluate(measure_frames,150)
    lead.wait_for_timeout(4600)
    after=[p.evaluate(capture,'inbound') for p in watchers]
    return [summary(x,y) for x,y in zip(before,after)]

def run(f,old,app,shots):
    pictures=artwork(app)
    previous='{"quality":1080,"fps":60,"priority":"detail","codec":"auto"}'
    lead,new,stock=peers=[instrumented(app,prefs={'voxora-avatar-data':pictures[i],'voxora-field-hint':'1',
       'voxora-screen-options':previous,'voxora-room-view':'field'}) for i in range(3)]
    for p in peers:p.set_default_timeout(18500)
    lead.add_init_script(script=CAPTURE)
    legacy(stock,f,old)
    calls=[]
    lead.on('request',lambda req:calls.append('screen') if req.url==f.origin+'/api/screen' and req.method=='POST' else None)
    out={'server':'unaltered 17.0.41','client':app.version,'remote':['Next','original 17.0.41'],
         'source':'Virtual Chromium getUserMedia camera, local Three.js GLB frames 1280 × 720, 30 fps. WAV mics. Loopback TURN.',
         'injections':{}}
    try:
        open_lobby(lead,f.origin)
        create(lead,'Тестовая студия','Алина')
        join(new,lead.url,'Марк')
        for p in [lead,new]:wait_audio(p,24000)
        lead.bring_to_front()
        initial=lead.evaluate('camTest.nonvideo')
        lead.click('#shareScreen')
        lead.click('[data-screen-preset="1440,60,detail"]')
        lead.click('label:has([data-share-audio]) b')
        lead.click(CAMERA)
        assert not lead.is_visible('label:has([data-share-audio])')
        assert lead.input_value('[data-screen-quality]')=='720'
        lead.click('[data-camera-preset="480,30,motion"]')
        lead.click(SCREEN)
        assert lead.input_value('[data-screen-quality]')=='1440'
        assert lead.is_checked('[data-share-audio]')
        lead.click(CAMERA)
        assert lead.input_value('[data-screen-quality]')=='480'
        lead.click('[data-camera-preset="720,30,motion"]')
        assert not lead.is_visible(REVIEW)
        assert lead.evaluate("camTest.attempts===0")
        out['independentProfiles']=True
        until(lead,"()=>document.querySelector('.screen-options-modal [data-screen-camera]').options.length>1")
        save(lead,shots,'camera-setup')
        out['sizes']=matrix(lead,shots,'camera-setup')
        lead.select_option(DEVICE_SELECT,index=1)
        note('Source profiles',lead.faults)
        lead.evaluate("camTest.mode='removed';navigator.mediaDevices.dispatchEvent(new Event('devicechange'))")
        until(lead,"()=>document.querySelector('.screen-options-modal [data-screen-start]').disabled")
        assert lead.evaluate('!camTest.attempts')
        lead.evaluate("camTest.mode='';navigator.mediaDevices.dispatchEvent(new Event('devicechange'))")
        until(lead,"()=>!document.querySelector('.screen-options-modal [data-screen-start]').disabled")
        out['injections']['missingDevice']='disabled, exact original restored'
        lead.evaluate("camTest.mode='denied'")
        lead.click(START)
        until(lead,"()=>document.querySelector('.screen-options-modal header .is-error')?.innerText.includes('Нет доступа')")
        assert lead.is_enabled(START) and not calls
        no_output(lead)
        out['injections']['denied']='no API and no video sender'
        lead.evaluate("camTest.mode='delay'")
        lead.click(START)
        until(lead,"()=>!!camTest.release")
        assert lead.is_disabled(START)
        lead.keyboard.press('Escape')
        lead.evaluate("camTest.release();camTest.mode=''")
        until(lead,STOPPED)
        no_output(lead)
        out['injections']['latePermission']='all tracks stopped'
        camera(lead)
        inspect(lead)
        lead.click(REVIEW)
        ended(lead)
        assert not calls
        inspect(lead)
        lead.keyboard.press('Escape')
        ended(lead)
        until(lead,STOPPED)
        assert not calls
        no_output(lead)
        out['backEscapeRelease']=True
        note('Private preview cancel, permission error and unplug passed')
        camera(lead)
        inspect(lead)
        out['sizes']+=matrix(lead,shots,'camera-preview')
        save(lead,shots,'camera-preview')
        assert not lead.is_visible('#vnSourceKind')
        assert not new.is_visible('#screenStage')
        join(stock,lead.url,'Поля')
        wait_audio(stock,30000)
        assert not stock.evaluate("!!document.querySelector('#vnViews')")
        until(lead,"()=>("+STATES+")().length===2",25000)
        assert lead.is_visible(THUMB)
        assert not calls
        out['privateBeforeConfirmation']=state(lead)
        no_output(lead)
        lead.evaluate("""window.mics=new Map([...__qaPeers].map(p=>[p,p.getSenders().find(s=>s.track?.kind==='audio')?.track]))""")
        lead.click(START)
        for p in peers:watch(p)
        assert len(calls)==1
        assert lead.text_content('[data-screen-owner]')=='Твоя камера'
        assert not lead.is_visible('[data-screen-region]')
        out['camera']=lead.evaluate(SENDER)
        assert len(out['camera'])==2 and all(t['same'] and t['seen'] and t['microphone'] and t['viewing'] and not t['program'] and not t['screen'] for t in out['camera']),out['camera']
        assert lead.evaluate('camTest.nonvideo')==initial
        assert lead.evaluate('localStorage["voxora-screen-options"]')==previous
        out['noMicrophoneAcquisition']=True
        out['oldScreenPreferencePreserved']=True
        out['receivers']=stats(lead,[new,stock])
        assert all(x['decoded']>5 for x in out['receivers'])
        note('Receivers',out['receivers'])
        save(new,shots,'camera-viewer')
        save(lead,shots,'camera-broadcast')
        lead.click('#mute')
        until(lead,'()=>('+SENDER+')().every(t=>!t.microphone&&t.viewing&&t.seen)')
        lead.click('#mute')
        until(lead,'()=>('+SENDER+')().every(t=>t.microphone&&t.viewing&&t.seen)')
        out['voiceMuteIndependent']=True
        lead.click(PAUSE)
        pause(lead,True)
        assert all(t['microphone'] and not t['viewing'] for t in lead.evaluate(SENDER))
        lead.click(PAUSE)
        pause(lead,False)
        assert all(t['microphone'] and t['viewing'] for t in lead.evaluate(SENDER))
        out['cameraPauseIndependent']=True
        click_action(lead,'source-change')
        until(lead,'()=>('+SENDER+')().every(t=>t.screen&&t.viewing&&!t.seen)')
        ended(lead)
        assert lead.text_content('[data-screen-owner]')=='Твой экран'
        out['cameraToDisplay']=True
        lead.click('#shareScreen')
        until(lead,STOPPED)
        new.wait_for_selector('#screenStage',state='hidden')
        no_output(lead)
        lead.click('#shareScreen')
        lead.click('[data-screen-preset="720,30,detail"]')
        lead.click('label:has([data-share-audio]) b')
        lead.click('label:has([data-system-audio]) b')
        lead.click(START)
        watch(lead);watch(new)
        until(lead,'()=>('+SENDER+')().every(t=>t.screen&&t.viewing&&t.programLive)')
        click_action(lead,'camera')
        inspect(lead)
        new.wait_for_selector('#screenStage.screen-paused')
        out['swapReview']=lead.evaluate(SENDER)
        assert all(t['microphone'] and not t['viewing'] and not t['programLive'] and t['program'] and not t['seen'] for t in out['swapReview'])
        lead.keyboard.press('Escape')
        ended(lead)
        pause(lead,True)
        assert all(t['microphone'] and not t['viewing'] and not t['programLive'] and t['screen'] for t in lead.evaluate(SENDER))
        out['swapCancelRemainsPaused']=True
        click_action(lead,'camera')
        inspect(lead)
        lead.click(START)
        pause(lead,True)
        until(lead,'()=>('+SENDER+')().every(t=>t.seen&&!t.viewing&&!t.program&&t.microphone)')
        lead.click(PAUSE)
        pause(lead,False)
        until(lead,'()=>('+SENDER+')().every(t=>t.seen&&t.viewing&&!t.program&&t.microphone)')
        new.wait_for_selector('#screenStage:not(.screen-paused)')
        out['swappedReceivers']=stats(lead,[new,stock])
        assert all(x['decoded']>5 for x in out['swappedReceivers'])
        note('Replacement',out['swappedReceivers'])
        lead.evaluate("checkedDisplay.stop();checkedDisplay.dispatchEvent(new Event('ended'))")
        new.wait_for_selector('#screenStage',state='hidden')
        stock.wait_for_selector('#screenStage',state='hidden')
        no_output(lead)
        out['injections']['sourceEnded']='broadcast stopped on both clients'
        wait_audio(lead)
        camera(lead)
        inspect(lead)
        lead.evaluate("Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));delete document.hidden")
        until(lead,STOPPED)
        assert not lead.is_visible(MODAL)
        assert not lead.evaluate("camTest.streams.some(s=>{const id=s.getVideoTracks()[0].getSettings().deviceId;return id&&JSON.stringify(localStorage).includes(id)})")
        out['injections']['hiddenBeforeApproval']='stopped'
        out['pageErrors']=sum((p.faults for p in peers),[])
        assert not out['pageErrors'],out['pageErrors']
        invalid=[r for r in out['sizes'] if r['outside'] or r['widthOver']>2]
        assert not invalid,invalid
        note('OK',len(out['sizes']),'sizes')
        return out
    except Exception:
        note('Errors',lead.faults,new.faults,stock.faults,lead.evaluate(SENDER))
        save(lead,shots,'failed-camera')
        raise

if __name__=='__main__':
    arg=argparse.ArgumentParser()
    arg.add_argument('output',type=Path)
    arg.add_argument('--baseline',type=Path,required=True)
    arg.add_argument('--camera',type=Path)
    arg.add_argument('--shots',type=Path)
    arg.add_argument('--public',type=Path,default=Path(__file__).resolve().parents[1]/'public')
    opts=arg.parse_args()
    assert hashlib.sha256((opts.baseline/'app.js').read_bytes()).hexdigest()==ORIGINAL
    with tempfile.TemporaryDirectory() as folder:
        fixture=opts.camera or make_capture(Path(folder)/'test.y4m')
        with Fixture(public=opts.baseline,turn=False) as old, Fixture(public=opts.public) as f, browser(continuous_speech,camera=fixture) as app:
            out=run(f,old,app,opts.shots)
    opts.output.write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')

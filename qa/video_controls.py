"""Controls on 17.0.41, two genuine receivers, one virtual capture with optional audio."""
from pathlib import Path
import json,sys,time
from local import browser,open_lobby,create,join,until,wait_audio
from preferences_clients import pref
from video_clients import instrumented,watch,capture

screen_audio = """async()=> {
  const video = document.querySelector('#screenStage video');
  const incoming=[];
  for(const pc of window.__qaPeers) {
    const target=pc.getTransceivers().filter(t=>t.receiver.track.kind==='audio')[1];
    const report=await pc.getStats();
    for(const r of report.values()) if (r.type==='inbound-rtp' && r.mid===target?.mid && r.kind==='audio' && r.bytesReceived) {
      incoming.push({bytes:r.bytesReceived,energy:r.totalAudioEnergy,packets:r.packetsReceived,concealed:r.concealedSamples,
        codec:report.get(r.codecId)?.mimeType});
    }
  }
  return {muted:video?.muted,tracks:video?.srcObject?.getAudioTracks().length,incoming};
}"""
def click_action(p,action):
    p.locator('#screenStage [data-screen-more-toggle]').click()
    p.locator(f'#screenStage [data-screen-{action}]').click()

def region(p):
    click_action(p,'region')
    d=p.locator('[data-screen-region-pick]').bounding_box()
    p.mouse.move(d['x']+d['width']*.15,d['y']+d['height']*.15)
    p.mouse.down()
    p.mouse.move(d['x']+d['width']*.68,d['y']+d['height']*.66,steps=8)
    p.mouse.up()

def run(origin,destination):
    out={}
    def record(name,value=True):
        print(name,value,flush=True)
        out[name]=value
    with browser() as app:
        lead,one,two=pages=[instrumented(app) for _ in range(3)]
        workers=[]
        lead.on('worker',lambda worker:workers.append(worker.url.split('/')[-1]))
        open_lobby(lead,origin)
        create(lead)
        for pg,name in ((one,'Соня'),(two,'Олег')):
            join(pg,lead.url,name)
            wait_audio(pg,22000)
        until(lead,"()=>[...__qaPeers].filter(p=>p.connectionState==='connected').length===2",timeout=22000)
        lead.click('#settings')
        pref(lead,'share')
        lead.select_option('#shareQualityDefault','1440')
        lead.select_option('#shareFpsDefault','30')
        lead.select_option('#sharePriorityDefault','motion')
        lead.click('#closeModal')
        lead.click('#shareScreen')
        values=[lead.locator('[data-screen-'+k+']').input_value() for k in ['quality','fps','priority']]
        assert values==['1440','30','motion'],values
        record('shareSettingsWithoutRestart',values)
        lead.click('[data-screen-preset="720,30,detail"]')
        assert lead.get_attribute('[data-screen-preset="720,30,detail"]','aria-pressed')=='true'
        assert not lead.is_visible('[data-system-row]')
        lead.click('label:has([data-share-audio]) b')
        lead.click('label:has([data-system-audio]) b')
        assert lead.is_checked('[data-system-audio]')
        lead.click('.screen-options-modal [data-screen-start]')
        for pg in pages:watch(pg)
        record('twoViewers')
        for pg in (one,two):
            until(pg,"async()=>!!(await ("+screen_audio+")()).incoming.length",timeout=10000)
        before=one.evaluate(screen_audio)
        one.wait_for_timeout(1300)
        after=one.evaluate(screen_audio)
        assert len(after['incoming'])==1 and after['incoming'][0]['bytes']>before['incoming'][0]['bytes']
        assert not after['muted']
        record('virtualDisplayAudio',after)
        volume=lambda:one.eval_on_selector('#screenStage .screen-video-wrap video','v=>Math.round(v.volume*100)')
        assert volume()==80,volume()
        one.click('#settings')
        pref(one,'video')
        slider=one.locator('#shareVolumeDefault')
        assert slider.input_value()=='80',slider.input_value()
        slider.press('ArrowLeft')
        assert volume()==79,volume()
        one.click('#closeModal')
        assert one.locator('[data-screen-volume]').input_value()=='79'
        one.press('[data-screen-volume]','ArrowLeft')
        assert volume()==78
        one.click('#settings')
        pref(one,'video')
        assert slider.input_value()=='78'
        one.click('#closeModal')
        assert two.eval_on_selector('#screenStage .screen-video-wrap video','v=>v.volume')==.8
        record('volumeBothWaysAndOtherDeviceUnchanged',True)
        one.click('[data-screen-sound]')
        until(one,"()=>document.querySelector('#screenStage video').muted")
        assert not two.evaluate(screen_audio)['muted']
        one.click('[data-screen-sound]')
        record('separateViewerAudioMute')
        lead.click('.vn-video-stats')
        lead.wait_for_selector('#vnVideoReport dl')
        until(lead,"()=>document.querySelectorAll('#vnVideoReport dl').length===2",timeout=12000)
        record('independentStats',len(lead.evaluate("window.__voxoraDebug.screenStats()")))
        lead.click('#vnVideoReport button')
        click_action(one,'economy')
        until(lead,"()=>__voxoraDebug.screenStats().filter(row=>row.economy).length===1",timeout=14000)
        until(one,"()=>document.querySelector('#screenStage video').videoWidth<=640",timeout=14000)
        assert two.evaluate("document.querySelector('#screenStage video').videoWidth")==1280
        record('oneEconomyStream',[(p.evaluate(capture,'inbound')['player']['mediaWidth']) for p in (one,two)])
        click_action(one,'economy')
        until(one,"()=>document.querySelector('#screenStage video').videoWidth===1280",timeout=14000)
        lead.click('[data-screen-pause]')
        until(one,"()=>document.querySelector('#screenStage').classList.contains('screen-paused')")
        lead.wait_for_timeout(600)
        lead.click('[data-screen-pause]')
        until(one,"()=>!document.querySelector('#screenStage').classList.contains('screen-paused')")
        record('pauseResume')
        click_action(one,'fit')
        assert one.get_attribute('#screenStage','data-fit')=='cover'
        one.click('[data-screen-fullscreen]')
        one.wait_for_selector('#screenStage.screen-expanded')
        until(one,"()=>!!document.querySelector('#screenStage').dataset.presentation")
        record('fullscreen',one.get_attribute('#screenStage','data-presentation'))
        one.keyboard.press('Escape')
        one.wait_for_selector('#screenStage.screen-expanded',state='detached')
        one.click('[data-screen-mini]')
        one.wait_for_selector('#screenStage.screen-mini')
        one.click('[data-screen-mini]')
        record('viewerFitAndMiniPlayer')
        region(lead)
        until(two,"()=>{const w=document.querySelector('#screenStage video')?.videoWidth;return w>300 && w<950}",timeout=15000)
        record('regionReceiver',[two.evaluate(capture,'inbound')['player'][name] for name in ('mediaWidth','mediaHeight')])
        record('cropWorkerStarted','crop-worker.js' in workers)
        click_action(lead,'region')
        until(two,"()=>document.querySelector('#screenStage video').videoWidth===1280",timeout=13000)
        record('restoredFullCapture')
        lead.evaluate("window.oldDisplay=document.querySelector('#screenStage video').srcObject.getVideoTracks()[0]")
        click_action(lead,'source-change')
        until(lead,"()=>oldDisplay.readyState==='ended'",timeout=13000)
        until(two,"()=>document.querySelector('#screenStage video').videoWidth===1280",timeout=13000)
        watch(two)
        record('sourceChange')
        initial=two.evaluate(capture,'inbound')['peers'][0]['framesDecoded']
        one.context.set_offline(True)
        two.wait_for_timeout(1400)
        assert two.evaluate(capture,'inbound')['peers'][0]['framesDecoded']>initial
        one.context.set_offline(False)
        wait_audio(one,30000)
        watch(one)
        record('viewerSignalingInterruption')
        one.context.close()
        two.wait_for_timeout(700)
        assert await_picture(two)
        record('otherViewerRemains')
        lead.click('#shareScreen')
        for pg in (lead,two): pg.wait_for_selector('#screenStage',state='hidden')
        assert not lead.evaluate("window.__voxoraDebug.screenStats()")
        record('stoppedAndReleased')
        faults=[e for p in pages for e in p.faults]
        assert not faults,faults
        record('jsErrors',len(faults))
    Path(destination).write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
def await_picture(pg):
    start=pg.evaluate("document.querySelector('#screenStage video').currentTime")
    pg.wait_for_timeout(550)
    return pg.evaluate("document.querySelector('#screenStage video').currentTime")>start
if __name__=='__main__':run(*sys.argv[1:])

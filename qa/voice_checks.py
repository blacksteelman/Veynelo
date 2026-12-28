"""Interaction checks for qa/voice_clients.py. Real HTMLAudioElement references."""
from local import until,wait_audio
import time

# Only observe playback elements. Do not alter streams, device choice or audio values.
observe="""{
  const Native = window.Audio;
  window.__sounds = new Set();
  window.Audio = class extends Native {
    constructor(...args) {super(...args);__sounds.add(this)}
  };
}"""
playing = """()=>Array.from(window.__sounds).find(a=>a.srcObject&&a.srcObject.getAudioTracks().length&&!a.paused&&!a.autoplay)"""
def controls(pages,result,SNAP,ON,OFF,capture):
    a,b=pages
    report=result['actions']=[]
    result['automaticPeerLevellingA']=False # slider assertions must measure manual gain alone
    def note(text):
        print(text,flush=True)
        report.append(text)
    def audio(page,test):
        until(page,"()=>{const audio=("+playing+")();return audio&&("+test+")}")
    def move(selector,value):
        a.locator(selector).first.evaluate("""(x,n)=>{x.value=String(n);x.dispatchEvent(new Event('input',{bubbles:true}));
            x.dispatchEvent(new Event('change',{bubbles:true}))}""", value)
    def mixer():
        if not a.locator('#vnMix').is_visible():a.click('#vnMixButton')
        a.wait_for_selector('#vnMix:visible')
    def keydown():
        a.evaluate("()=>document.activeElement?.blur()")
        a.keyboard.down('Space')
        until(a,ON)
    def end():
        a.keyboard.up('Space')
        until(a,OFF)
    def check(name,val):
        until(a,"async()=>{const m=await ("+SNAP+")();return m&&m."+name+"==="+str(val).lower()+"}")
    def route(p):
        p.wait_for_selector('#vnPTT')
        return p.url.split('/room/')[-1]
    active_room=route(a)
    audio(a,'audio.muted===false')
    def interrupt(label,expected_mute):
        milliseconds=a.evaluate('''async()=>{const el=('''+playing+''')();
          const before=performance.now();
          const active=new Promise((resolve,reject)=>{
            const timeout=setTimeout(()=>reject(Error("voice renderer stayed paused")),3000);
            el.addEventListener("playing",()=>{clearTimeout(timeout);resolve(performance.now()-before);},{once:true});
          });
          el.pause();
          return await active;
        }''')
        audio(a,'audio.muted==='+str(expected_mute).lower())
        result.setdefault('rendererResumeMs',{})[label]=round(milliseconds)
        assert milliseconds<3000
    interrupt('direct',False)
    # Pause twice during one stats interval. The trailing probe is bounded by
    # the per-stream backoff, not by the next (3.5 s) connection stats tick.
    interrupt('directAgain',False)
    assert result['rendererResumeMs']['directAgain'] < 1800
    # Check real decoded audio energy after jitter buffer tail.
    a.click('#mute')
    until(a,OFF)
    a.wait_for_timeout(650)
    quiet=capture([b],1.4)[0]
    assert quiet['energy']<.00005 and quiet['playback']['rms']<.001,quiet
    result['mutedEnergy']=quiet['energy']
    a.click('#mute')
    until(a,ON)
    a.click('#deafen')
    until(a,OFF)
    audio(a,'audio.muted===true')
    interrupt('deafened',True)
    a.click('#deafen')
    until(a,ON)
    audio(a,'!audio.muted')
    note('Mute, silence at receiver, deafen with playback mute, restore')
    a.click('#vnPTT')
    until(a,OFF)
    keydown()
    end()
    keydown()
    # Simulate actual loss of focus. Releasing the key later must not reopen.
    a.evaluate("()=>window.dispatchEvent(new Event('blur'))")
    until(a,OFF)
    end()
    a.locator('#mute').hover()
    a.mouse.down()
    until(a,ON)
    a.mouse.up()
    until(a,OFF)
    a.click('#vnPTT')
    until(a,OFF)
    a.click('#mute')
    until(a,ON)
    note('PTT keyboard, pointer, blur fail-closed, unmute')
    mixer()
    fader='[data-mix-user] input[type=range]'
    move(fader,0)
    audio(a,"audio.volume===0")
    move(fader,52)
    audio(a,"Math.abs(audio.volume-.52)<.01")
    move(fader,150)
    until(a,"()=>Array.from(window.__sounds).some(x=>x.muted&&x.autoplay&&x.srcObject&&!x.paused)")
    interrupt('amplified',False)
    move(fader,100)
    audio(a,'audio.volume===1')
    move('#vnOutput',62)
    audio(a,'Math.abs(audio.volume-.62)<.01')
    move('#vnOutput',100)
    audio(a,'audio.volume===1')
    note('Individual gain 0, 52, 150, 100 and master output 62, 100')
    a.click('#vnNoise')
    check('noiseSuppression',False)
    a.click('#vnNoise')
    check('noiseSuppression',True)
    a.click('#vnDevices')
    a.wait_for_selector('#micSelect:visible')
    until(a,"()=>document.querySelector('.processing-status')?.dataset.ready==='true'")
    note('RNNoise off/on and live 48 kHz worklet')
    a.select_option('#audioQualitySelect','economy')
    check('sendCeiling',40000)
    a.select_option('#audioQualitySelect','auto')
    check('sendCeiling',80000)
    a.select_option('#latencyModeSelect','stable')
    check('target',80)
    a.select_option('#latencyModeSelect','low')
    check('target',20)
    note('Live sender cap 40/80 kbit/s and playout hint 80/20 ms')
    until(a,"()=>document.querySelectorAll('#micSelect option').length>=3")
    for i in (1,2,0):
        a.select_option('#micSelect',index=i)
        until(a,"""index=>{
          const id=document.querySelector('#micSelect').options[index].value;
          const tx=[...window.__qaPeers].find(x=>x.connectionState==='connected')?.getTransceivers().find(x=>x.receiver.track.kind==='audio')?.sender;
          return tx?.track?.readyState==='live'&&tx.track.enabled&&localStorage.getItem('voxora-direct-mic')===id&&
            (!id||tx.track.getSettings().deviceId===id)&&!document.querySelector('#micSelect').disabled
        }""",arg=i)
    for i in (1,2,0):
        a.select_option('#outputSelect',index=i)
        audio(a,"audio.sinkId===document.querySelector('#outputSelect').options[%d].value"%i)
    note('Two Chromium virtual input and output devices, return to system default')
    changes=[]
    for button,attr in (('#echoToggle','aec'),('#gainToggle','agc')):
        for value in (False,True):
            a.click('[data-settings-tab="voice"]')
            a.locator(button).evaluate("x=>x.click()")
            until(a,"selector=>!document.querySelector(selector).disabled",arg=button)
            applied=a.evaluate(SNAP)[attr]==value
            if not applied:
                assert a.locator(button).evaluate("x=>!!x.closest('[data-processing-pending]')")
                until(a,ON)
                a.click('[data-settings-tab="audio"]')
                use=1 if a.locator('#micSelect').input_value()=='' else 0
                a.select_option('#micSelect',index=use)
            check(attr,value)
            changes.append({'mode':attr,'value':value,'requiredDeviceChange':not applied})
            until(a,ON)
            print('processing',changes[-1],flush=True)
    result['processingChanges']=changes
    note('AEC and AGC off and on verified from live track, including deferred changes')
    a.click('#closeModal')
    a.wait_for_timeout(450)
    m=capture([b],5.5)[0]
    assert audible(m),m
    result['afterDeviceSwitch']=m
    note('Decoded speech after device changes')
    events=[]
    a.on('response',lambda r:events.append(r.status) if r.url.endswith('/api/resume') else None)
    a.context.set_offline(True)
    a.wait_for_timeout(1800)
    stamp=time.monotonic()
    a.context.set_offline(False)
    for i in range(120):
        if 200 in events:break
        a.wait_for_timeout(100)
    assert 200 in events,events
    wait_audio(a)
    wait_audio(b)
    assert route(a)==active_room
    result['signalingResumeMs']=round((time.monotonic()-stamp)*1000)
    result['afterSignalingRecovery']=capture([b],5.5)[0]
    assert audible(result['afterSignalingRecovery'])
    note('Context offline/online, resume HTTP 200, decoded speech')
    # Reload the tab: existing session must be resumed without another join form.
    a.click('#mute')
    until(a,OFF)
    a.reload(wait_until='domcontentloaded')
    a.wait_for_selector('#leave',timeout=18000)
    until(a,OFF,timeout=20000)
    wait_audio(a,ms=20000)
    wait_audio(b,ms=20000)
    assert route(a)==active_room
    a.click('#mute')
    until(a,ON)
    m=capture([b],6)[0]
    assert audible(m),m
    result['afterReload']=m
    note('Reload, remain muted, re-enable, decoded speech')

# Chromium can report totalAudioEnergy=0 on the *muted keeper* of a
# perfectly audible, boosted peer. Measure the signal of the visible path,
# separately from RTP. The analyser has no output or effect on gain.
TAP=r"""async()=>{
  const ctx=new AudioContext();
  await ctx.resume();
  const meter=ctx.createAnalyser();
  meter.fftSize=2048;
  const buffer=new Float32Array(meter.fftSize);
  let input,stream,weighted=0,count=0,paused=0,muted=0,missing=0,signal=0;
  let first=performance.now(),lastPlaying=first,gap=0;
  const read=()=>{
    const audio=[...window.__sounds].find(a=>!a.autoplay&&a.srcObject?.getAudioTracks().length);
    const now=performance.now();
    count++;
    if(!audio)missing++;
    else if(audio.paused)paused++;
    else if(audio.muted||audio.volume===0)muted++;
    else {
      gap=Math.max(gap,now-lastPlaying);
      lastPlaying=now;
      if(audio.srcObject!==stream){
        input?.disconnect();
        stream=audio.srcObject;
        input=ctx.createMediaStreamSource(stream);
        input.connect(meter);
        return;
      }
      meter.getFloatTimeDomainData(buffer);
      let energy=0;
      for(const sample of buffer)energy+=sample*sample;
      energy*=audio.volume**2/buffer.length;
      weighted+=energy;
      if(energy>1e-7)signal++;
    }
  };
  read();
  const timer=setInterval(read,40);
  window.__endTap=async()=>{
    clearInterval(timer);
    const elapsed=performance.now()-first;
    gap=Math.max(gap,performance.now()-lastPlaying);
    input?.disconnect();meter.disconnect();await ctx.close();
    delete window.__endTap;
    return {duration:Math.round(elapsed),reads:count,paused,muted,missing,
      longestPlayCheckMs:Math.round(gap),signal,rms:+Math.sqrt(weighted/count).toFixed(7)};
  };
}"""

def begin_taps(pages):
    for p in pages:p.evaluate(TAP)

def end_taps(pages):
    return [p.evaluate('()=>window.__endTap()') for p in pages]


def audible(result):
    tap=result['playback']
    return tap['signal']>0 and tap['rms']>.0001 and not tap['muted'] and not tap['paused'] and not tap['missing']

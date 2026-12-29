"""Receive real RTP speech, compare L/R energy on the actual renderer stream.
No oscillator in these checks. The extra analyser graph has no audio output.
Hardware speakers, user perception and driver latency are outside this test.
"""
import argparse,json,math
from pathlib import Path
from fixture import Fixture
from local import browser,create,join,open_lobby,until,switch,wait_audio
from stage_clients import artwork,save
from orbit_clients import mark,gain,vector
from voice_checks import observe,playing
from voice_clients import listen
from video_clients import instrumented
from compat_clients import continuous_speech

LEVEL=r"""async()=>{
 const audio=window.__renderer;
 const context=window.__probe||=new AudioContext();
 if(context.state!=='running')await context.resume();
 const stream=audio.srcObject;
 const source=context.createMediaStreamSource(stream);
 const splitter=context.createChannelSplitter(2);
 source.connect(splitter);
 const channels=[0,1].map(i=>{
   const scope=context.createAnalyser();scope.fftSize=2048;
   splitter.connect(scope,i);
   return {scope,data:new Float32Array(scope.fftSize),energy:0};
 });
 let silent=0,changed=0;
 try{
   const n=46;
   for(let i=0;i<n;i++){
     await new Promise(ok=>setTimeout(ok,38));
     if(audio.srcObject!==stream)changed++;
     if(audio.paused||audio.muted||!audio.volume)silent++;
     for(const ch of channels){
       ch.scope.getFloatTimeDomainData(ch.data);
       for(const v of ch.data)ch.energy+=v*v;
     }
   }
   const [left,right]=channels.map(ch=>Math.sqrt(ch.energy/(ch.data.length*n)));
   return {left:+left.toFixed(7),right:+right.toFixed(7),differenceDb:+(20*Math.log10(left/right)).toFixed(2),
       silent,changed,raw:stream.getAudioTracks()[0]===__original,trackStable:__panTrack===stream.getAudioTracks()[0],
       keepers:[...__sounds].filter(el=>el.autoplay&&el.muted&&!el.paused&&el.srcObject?.active).length};
 }finally{
   source.disconnect();splitter.disconnect();
   for(const c of channels)c.scope.disconnect();
 }
}"""
CTXS="async()=> (await import((document.documentElement.dataset.nextSlot?'/'+document.documentElement.dataset.nextSlot:'')+'/voice-playback.js')).voiceContexts()"
ORIGINAL="""()=>window.__renderer?.srcObject?.getAudioTracks()[0]===__original&&
               !__renderer.paused&&__original.readyState==='live'"""
def fresh(page):
    page.wait_for_selector('#leave:visible')
    wait_audio(page,24000)
    until(page,playing)
    page.evaluate("""()=>{
       const pc=[...__qaPeers].find(p=>p.connectionState==='connected');
       window.__original=pc.getTransceivers().find(t=>t.receiver.track.kind==='audio').receiver.track;
       window.__renderer=("""+playing+""")();
    }""")
def identity(p):
    until(p,ORIGINAL)
    assert p.evaluate(CTXS)=={'shared':0,'users':0}
    assert not p.evaluate("[...__sounds].some(a=>a.autoplay&&a.muted&&a.srcObject?.active)")
def check_output(p,where,result):
    until(p,"()=>__renderer.srcObject?.getAudioTracks()[0]!==__original&&!__renderer.paused")
    p.wait_for_timeout(380)
    shot=p.evaluate(LEVEL)
    shot.update(angle=round(math.degrees(vector(p)[0]),1),gain=gain(p))
    print(where,shot,flush=True)
    assert not shot['silent'] and not shot['changed'] and not shot['raw'] and shot['trackStable'] and shot['keepers']==1
    assert min(shot['left'],shot['right'])>1e-5
    expected={'left':(3,9),'middle':(-.2,.2),'right':(-12,-6),'boost':(-12,-6)}[where]
    assert expected[0]<shot['differenceDb']<expected[1]
    assert shot['gain']==(110 if where=='boost' else 100)
    result[where]=shot
def controls(p):
    if not p.is_visible('#vnMix'):p.click('#vnMixButton')
    p.wait_for_selector('#vnMix:visible')
def turn(p):
    controls(p)
    p.click('#vnStereo')
def geometry(p,shots):
    rows=[]
    for w,h in [(1440,900),(1280,720),(1024,576),(710,502),(390,844),(320,568)]:
        p.set_viewport_size(dict(width=w,height=h))
        p.wait_for_timeout(340)
        controls(p)
        p.locator('#vnStereo').scroll_into_view_if_needed()
        p.wait_for_timeout(330)
        box=p.locator('#vnStereo').evaluate("""s=>{
          const b=s.getBoundingClientRect(),el=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
          const t=s.querySelector('span');
          return {reachable:s.contains(el),clip:Math.max(0,t.scrollWidth-t.clientWidth,s.scrollWidth-s.clientWidth),
                outside:b.left<0||b.right>innerWidth+.75||b.top<0||b.bottom>innerHeight+.75};
        }""")
        if w in (1440,1280,390,320):save(p,shots,'spatial-'+str(w),0)
        rows.append(dict(width=w,height=h,**box))
        if w<1024 and p.is_visible('#vnMixClose'):p.click('#vnMixClose')
    p.set_viewport_size(dict(width=1440,height=900))
    controls(p)
    return rows
def run(f,b,shots):
    result={'path':'local .41, WebRTC voice, two clients, continuous synthesized speech via virtual microphone',
            'unit':'RMS on both channels (upstream of element), dB left/right'}
    pictures=artwork(b)
    p,q=pages=[instrumented(b,prefs={'voxora-avatar-data':pictures[i],'voxora-field-hint':'1',
       'voxora-level-peers':'0'}) for i in range(2)]
    for page in pages:
        page.add_init_script(script=observe)
        page.set_default_timeout(15000)
    open_lobby(p,f.origin)
    create(p)
    join(q,p.url)
    fresh(p);fresh(q)
    listen(q)
    p.bring_to_front()
    controls(p)
    mark(p).wait_for()
    mark(p).press('Home')
    assert p.get_attribute('#vnStereo','aria-checked')=='false'
    identity(p)
    turn(p)
    until(p,"()=>__renderer.srcObject.getAudioTracks()[0]!==__original")
    p.evaluate("()=>{window.__panTrack=__renderer.srcObject.getAudioTracks()[0]}")
    assert p.evaluate(CTXS)=={'shared':1,'users':1}
    check_output(p,'left',result)
    for _ in range(3):mark(p).press('Control+ArrowRight')
    check_output(p,'middle',result)
    for _ in range(6):mark(p).press('Control+ArrowRight')
    check_output(p,'right',result)
    mark(p).press('ArrowUp')
    check_output(p,'boost',result)
    mark(p).press('Home')
    p.click('#deafen')
    until(p,'()=>__renderer.muted')
    p.click('#deafen')
    until(p,'()=>!__renderer.muted&&!__renderer.paused')
    mark(p).press('Enter')
    p.wait_for_selector('.field-pop .vn-circle-balance:visible')
    assert p.inner_text('[data-pop-position]')=='Справа'
    save(p,shots,'spatial-person')
    p.click('[data-pop-mute]')
    until(p,'()=>__renderer.volume===0')
    identity(p)
    p.click('[data-pop-mute]')
    until(p,'()=>__renderer.volume===1&&__renderer.srcObject.getAudioTracks()[0]!==__original&&!__renderer.paused')
    assert p.evaluate("__panTrack.readyState==='ended'&&__original.readyState==='live'")
    p.keyboard.press('Escape')
    result['muteDeafenAndRestore']=True
    switch(p,'Плитки')
    identity(p)
    assert not p.is_visible('#vnStereo')
    switch(p,'Круг')
    until(p,'()=>__renderer.srcObject.getAudioTracks()[0]!==__original&&!__renderer.paused')
    result['placementOnlyInCircle']=True
    result['layout']=geometry(p,shots)
    print(result['layout'],flush=True)
    p.reload()
    fresh(p)
    controls(p)
    assert p.get_attribute('#vnStereo','aria-checked')=='true'
    until(p,'()=>__renderer.srcObject.getAudioTracks()[0]!==__original&&!__renderer.paused')
    p.wait_for_timeout(410)
    assert abs(vector(p)[0])<.01
    result['seatAndSettingOnReload']=True
    p.click('#settings')
    p.fill('.settings-search','баланс')
    p.press('.settings-search','Enter')
    p.wait_for_selector('#circleStereoToggle:focus',state='attached')
    assert p.is_checked('#circleStereoToggle')
    p.press('#circleStereoToggle','Space')
    p.keyboard.press('Escape')
    identity(p)
    assert p.get_attribute('#vnStereo','aria-checked')=='false'
    result['searchAndDisable']=True
    # Simulate a WebView exposing the API but rejecting its use. Playback
    # must survive, with no live graph and no second copy of the voice.
    p.evaluate("""()=>{
        AudioContext.prototype.createStereoPanner=()=>{throw new DOMException('unavailable','NotSupportedError')};
    }""")
    turn(p)
    until(p,"()=>document.querySelector('#vnStereo').getAttribute('aria-checked')==='false'")
    identity(p)
    result['pannerRejectedFallback']=True
    p.add_init_script(script="Object.defineProperty(AudioContext.prototype,'createStereoPanner',{value:undefined})")
    p.reload()
    fresh(p)
    identity(p)
    controls(p)
    assert not p.is_visible('#vnStereo')
    result['unsupportedFallback']=True
    result['faults']=p.faults+q.faults
    assert not result['faults'],result['faults']
    assert all(row['reachable'] and not row['outside'] and row['clip']<=2 for row in result['layout'])
    return result
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('output',type=Path)
    parser.add_argument('--shots',type=Path)
    args=parser.parse_args()
    with Fixture() as f,browser(continuous_speech) as app:
        data=run(f,app,args.shots)
        args.output.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')

"""Start with two genuine listeners, then connect microphones after negotiation.

One party answers and one offers; no dependence on the generated peer IDs.
Record permission requests without pre-acquiring or replacing tracks.
"""
import argparse,json,sys
from pathlib import Path
from fixture import Fixture
from local import browser,open_lobby,wait_audio,until
from video_clients import instrumented
from voice_checks import observe,audible
from voice_clients import capture,ON,OFF
from compat_clients import continuous_speech
from stage_clients import artwork,save
from chat_clients import record
from preferences_clients import pref

CHECK="""()=>{
  const media=navigator.mediaDevices,acquire=media.getUserMedia.bind(media);
  window.firstTest={calls:0,returned:[],nextDelay:0};
  const test=window.firstTest;
  media.getUserMedia=async o=>{
    if(!o.audio)return acquire(o);
    test.calls++;
    const delay=test.nextDelay;
    test.nextDelay=0;
    const stream=await acquire(o);
    test.returned.push(...stream.getAudioTracks());
    if(delay)await new Promise(r=>setTimeout(r,delay));
    return stream;
  }
}"""
GATE="""()=>{
  const pc=[...window.__qaPeers].find(p=>p.connectionState==='connected');
  const t=pc?.getTransceivers().find(t=>t.receiver.track.kind==='audio');
  return {connected:!!pc,side:pc?.localDescription?.type,direction:t?.currentDirection,
          track:t?.sender.track?.readyState||null,enabled:t?.sender.track?.enabled||false,
          stored:JSON.parse(sessionStorage.getItem('voxora-session')||'{}').listener,
          captures:firstTest.calls,rawLive:firstTest.returned.filter(t=>t.readyState==='live').length};
}"""
MUTED="()=>document.getElementById('mute')?.getAttribute('aria-pressed')==='true'"
def state(p):return p.evaluate(GATE)
def ready(p):
    until(p,"()=>[...window.__qaPeers].some(t=>t.connectionState==='connected')",timeout=28000)
def start(f,b,where,output,diagnose):
    avatars=artwork(b)
    a,v=views=[instrumented(b,prefs={'voxora-name':name,'voxora-avatar-data':avatars[i],
                 'voxora-room-view':'field','voxora-field-hint':'1','voxora-level-peers':'0'})
        for i,name in enumerate(['Алина','Марк'])]
    for p in views:
        p.set_default_timeout(16000)
        p.add_init_script(script='('+CHECK+')()')
        p.add_init_script(script=observe)
    out={'scope':'Local stock Rust 17.0.41. Two Chromium sessions, WAV microphones and TURN, no physical device. Two disabled capture tracks at entry are not required. Both must be absent.'}
    open_lobby(a,f.origin)
    a.wait_for_selector('#vnFirstView')
    a.click('#vnBeforeListen')
    assert a.get_attribute('#vnBeforeListen','aria-checked')=='true'
    assert a.get_attribute('#vnJoinListen','aria-checked')=='true'
    a.reload()
    a.wait_for_selector('#vnBeforeListen[aria-checked=true]')
    a.click('#newRoomRail')
    a.fill('#newRoomTitle','Совместная сессия')
    assert a.get_attribute('#vnJoinListen','aria-checked')=='true'
    save(a,where,'listener-entry')
    a.click('#join')
    a.wait_for_selector('#leave')
    v.goto(a.url)
    v.wait_for_selector('#join')
    v.fill('#name','Марк')
    v.click('#vnJoinListen')
    v.click('#join')
    v.wait_for_selector('#leave')
    for p in views:ready(p)
    a.wait_for_timeout(800)
    record(out,'initial',[state(p) for p in views])
    output.write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
    assert all(x['captures']==x['rawLive']==0 and x['stored'] and not x['track'] for x in out['initial'])
    assert {x['side'] for x in out['initial']}=={'offer','answer'}
    if diagnose:return out
    assert all(x['direction']=='sendrecv' for x in out['initial'])
    assert a.inner_text('#anduSelfSidebarStatus')=='Слушатель'
    assert a.get_attribute('#mute','aria-label')=='Подключить и включить микрофон'
    for p in views:
        p.evaluate("navigator.mediaDevices.dispatchEvent(new Event('devicechange'))")
        p.click('#deafen');p.click('#deafen')
        p.keyboard.press('m')
        p.wait_for_timeout(380)
        assert state(p)['captures']==0,state(p)
    record(out,'noAcquisitionFromDeviceChangeDeafenOrHotkey')
    v.reload()
    v.wait_for_selector('#leave')
    for p in views:ready(p)
    assert state(v)['stored'] and state(v)['captures']==0
    record(out,'listenerRestored')
    # First unmute is cancelled during a delayed browser result. If the
    # browser grants it nevertheless, the orphan track must be stopped.
    a.evaluate('firstTest.nextDelay=1700')
    a.click('#mute')
    until(a,'()=>firstTest.returned.length===1')
    a.wait_for_selector('#mute[aria-busy=true]')
    a.click('#mute')
    until(a,'()=>firstTest.returned.every(t=>t.readyState==="ended")')
    assert state(a)['captures']==1 and not state(a)['track'] and state(a)['stored']
    record(out,'cancelLateCapture')
    a.click('#mute')
    until(a,ON)
    assert not state(a)['stored']
    until(v,"async()=> (await __voxoraDebug.voiceStats()).some(t=>t.received>20)",timeout=20000)
    v.click('#vnPTT')
    v.keyboard.press('Space')
    assert state(v)['captures']==0
    assert v.get_attribute('#mute','aria-label')=='Подключить микрофон для PTT'
    v.evaluate('firstTest.nextDelay=600')
    v.click('#mute')
    until(v,OFF)
    assert state(v)['captures']==1 and not state(v)['stored']
    assert v.evaluate(MUTED)
    assert v.inner_text('#anduSelfSidebarStatus')=='PTT · ожидание'
    save(v,where,'listener-ptt')
    v.keyboard.down('Space')
    until(v,ON)
    try:
        for p in views:wait_audio(p,22000)
        both=capture(views,4.4)
        for row in both:
            assert row['route']=='relay' and row['packetsSent']>30 and row['packetsReceived']>30
            assert audible(row),row
        record(out,'lateDuplex',both)
        assert {state(p)['side'] for p in views}=={'offer','answer'}
    finally:
        v.keyboard.up('Space')
    until(v,OFF)
    record(out,'pttRelease')
    v.click('#settings')
    pref(v,'voice')
    assert v.get_attribute('#vnVoiceListen','aria-checked')=='true'
    v.click('#vnVoiceListen')
    assert v.evaluate("localStorage.getItem('veynelo-listen-first')===null")
    assert v.evaluate(OFF)
    v.click('#closeModal')
    record(out,'preferenceDoesNotAffectRunningCall')
    for p in (v,a):
        p.click('#leave')
        until(p,'()=>firstTest.returned.every(t=>t.readyState==="ended")')
    record(out,'releaseOnLeave')
    # Listener preference enabled in a second tab while /join is in flight.
    # The server has already allocated the room. Its response is delayed only
    # until the first tab can observe the stricter choice in localStorage.
    v.wait_for_selector('#newRoomRail')
    second=v.context.new_page()
    second.goto(f.origin+'/about.html')
    held=[]
    v.route('**/api/join',lambda r:held.append((r,r.fetch())))
    v.click('#newRoomRail')
    v.fill('#newRoomTitle','Коридор')
    assert v.get_attribute('#vnJoinListen','aria-checked')=='false'
    v.click('#join')
    v.wait_for_selector('.join-progress li[data-complete]')
    until(v,'()=>firstTest.returned.some(t=>t.readyState==="live")')
    for i in range(100):
        if held:break
        v.wait_for_timeout(30)
    assert len(held)==1
    second.evaluate("localStorage.setItem('veynelo-listen-first','1')")
    until(v,'()=>firstTest.returned.every(t=>t.readyState==="ended")')
    route,answer=held.pop()
    assert answer.status==200
    route.fulfill(response=answer)
    v.wait_for_selector('#leave')
    assert state(v)['stored'] and v.evaluate(MUTED)
    v.click('#leave')
    second.close()
    record(out,'stricterPreferenceDuringJoin')
    out['errors']=[*a.faults,*v.faults]
    return out

if __name__=='__main__':
    opt=argparse.ArgumentParser()
    opt.add_argument('output',type=Path)
    opt.add_argument('--public',type=Path,default=Path(__file__).resolve().parents[1]/'public')
    opt.add_argument('--diagnose-only',action='store_true')
    opt.add_argument('--shots',type=Path)
    args=opt.parse_args()
    with Fixture(public=args.public) as f,browser(continuous_speech) as b:
        result=start(f,b,args.shots,args.output,args.diagnose_only)
    args.output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    assert not result.get('errors')

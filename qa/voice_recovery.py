"""Disrupt only the test's own loopback coturn, then its private Rust process."""
from fixture import Fixture
from local import browser,open_lobby,create,join,wait_audio,until
from video_clients import instrumented
from voice_checks import observe,audible
from voice_clients import capture,listen,SNAP
from pathlib import Path
from time import monotonic
import sys,json

def active(p):
    m=p.evaluate(SNAP)
    return bool(m and m['packetsReceived']>1 and m['route']=='relay')
def mark(p):
    p.evaluate("""()=>{window.lastPC=[...__qaPeers].find(p=>p.connectionState==='connected');
    window.lastParams=lastPC?.getSenders()[0].transport?.iceTransport?.getLocalParameters()?.usernameFragment}""")
def changed(p):
    return p.evaluate("""()=>{
      const pc=[...__qaPeers].find(x=>x.connectionState==='connected');
      return !pc?null:pc!==window.lastPC?'rebuild':(window.lastParams &&
        pc.getSenders()[0].transport?.iceTransport?.getLocalParameters()?.usernameFragment!==lastParams)?'ice-restart':'same-pc'
    }""")
def counters(p):
    return p.evaluate("""async()=>{
      let rx=0,tx=0;
      for(const pc of __qaPeers){
        for(const s of (await pc.getStats()).values()){
          if(s.type==='inbound-rtp'&&s.kind==='audio')rx+=s.packetsReceived||0;
          if(s.type==='outbound-rtp'&&s.kind==='audio')tx+=s.packetsSent||0;
        }
      }
      return [rx,tx];
    }""")
def run(path):
    with Fixture() as f,browser() as app:
        a,b=clients=[instrumented(app),instrumented(app)]
        for page in clients:page.add_init_script(script=observe)
        open_lobby(a,f.origin)
        create(a,'Возврат в эфир','Мила')
        join(b,a.url,'Семён')
        for p in clients:
            wait_audio(p)
            listen(p)
            mark(p)
        out={'before':capture(clients,5.7)}
        assert all(audible(x) and x['route']=='relay' for x in out['before'])
        print('TURN streaming',flush=True)
        f.stop_turn()
        a.wait_for_timeout(800)
        start=[counters(p) for p in clients]
        a.wait_for_timeout(3400)
        end=[counters(p) for p in clients]
        assert all(x[0]>=y[0] for x,y in zip(start,end)),(start,end)
        out['noReceivedPacketsSec']=3.4
        stamp=monotonic()
        f.start_turn()
        print('relay restarted',flush=True)
        changes=[]
        while monotonic()-stamp<80:
            a.wait_for_timeout(700)
            states=[p.evaluate("()=>[...__qaPeers].map(x=>x.connectionState)") for p in clients]
            if not changes or states!=changes[-1][1]:
                changes.append([round(monotonic()-stamp,1),states])
                print('ice',changes[-1],flush=True)
            if all(active(p) for p in clients):
                a1,b1=counters(a),counters(b)
                a.wait_for_timeout(600)
                if counters(a)[0]>a1[0] and counters(b)[0]>b1[0]:break
        else:raise AssertionError('RTP did not resume')
        out['relayRestartToFlowMs']=round((monotonic()-stamp)*1000)
        out['how']=[changed(p) for p in clients]
        out['afterTurnRestart']=capture(clients,6)
        assert all(audible(x) for x in out['afterTurnRestart'])
        out['iceChanges']=changes
        print('flow',out['relayRestartToFlowMs'],out['how'],flush=True)
        for p in clients:mark(p)
        responses=[[],[]]
        for idx,p in enumerate(clients):
            p.on('response',lambda r,i=idx:responses[i].append([r.url.split('/')[-1],r.status])
                 if r.url.endswith(('/api/resume','/api/join')) else None)
        f.stop_host()
        a.wait_for_timeout(2100)
        stamp=monotonic()
        f.start_host()
        while monotonic()-stamp<45:
            if all(any(y[1]==200 for y in x) for x in responses) and all(active(p) for p in clients):break
            a.wait_for_timeout(300)
        out['afterServerRestart']=responses
        out['hostRestartToResumeMs']=round((monotonic()-stamp)*1000)
        print('restart',responses,out['hostRestartToResumeMs'],flush=True)
        assert all(any(y[1]==200 for y in x) for x in responses)
        out['howHost']=[changed(p) for p in clients]
        out['afterServerFlow']=capture(clients,6)
        assert all(audible(x) for x in out['afterServerFlow'])
        out['errors']=[p.faults for p in clients]
        assert not any(out['errors'])
        Path(path).write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')

if __name__=='__main__':run(sys.argv[1])

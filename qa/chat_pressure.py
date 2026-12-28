"""Local .41 storage, notification, voice and client timing exercise.

Usage with the original supplied server, no other targets or credentials:
  python3 qa/chat_pressure.py local.json --sizes 0 50 500 5000
  python3 qa/chat_pressure.py duplex.json --sizes 0 5000 --voice
The only generated media is the speech fixture in qa/local.py.
"""
from concurrent.futures import ThreadPoolExecutor
import argparse,json,threading,time
from pathlib import Path
import psutil
from benchmark import dist
from check_suite import digest
from fixture import Fixture,HERE
from chat_clients import accounts,topic,textrow
from chat_timing import SCRIPT
from local import browser,open_lobby,create,join,wait_audio,until
from seed_chat import populate
from voice_clients import capture,listen
from voice_checks import observe,audible
from video_clients import instrumented

class Archive(Fixture):
    def __init__(self,tree,count,voice):
        self.count=count
        super().__init__(tree,turn=voice)
    def start_host(self):
        if self.count:populate(self.home/'data',self.count)
        super().start_host()

def sample(host):
    io=host.io_counters()
    cpu=host.cpu_times()
    return {'readChars':io.read_chars,'writtenChars':io.write_chars,'writtenToStorage':io.write_bytes,
            'userSec':cpu.user,'systemSec':cpu.system,'cpuSec':cpu.user+cpu.system}

def span(before,after):
    return {k:round(v-before[k],4) for k,v in after.items()}

def phrase(i):
    return f'Точка {i:03} · Проверка сообщения в канале. Заходим через пять минут.'

def send(host,actor,n,period,delay=0):
    # One client, one in-flight POST. No retries or rate-limit workarounds.
    gate=threading.Event()
    begun=time.monotonic()
    rows=[]
    path=host.home/'data/channels/general.json'
    before=path.stat().st_size if path.exists() else 0
    proc=psutil.Process(host.host.pid)
    initial=sample(proc)
    for i in range(1,n+1):
        gate.wait(max(0,delay+begun+(i-1)*period-time.monotonic()))
        snap=sample(proc)
        ret=actor.post('/api/channels/general/send',dict(text=phrase(i),files=[],replyToId=''))
        assert ret.get('message',{}).get('id')
        rows.append(dict(ackMs=actor.calls[-1][-1],**span(snap,sample(proc))))
    costs=span(initial,sample(proc))
    final=path.stat().st_size if path.exists() else None
    return dict(count=n,periodSec=period,rows=rows,aggregate={k:dist([e[k] for e in rows]) for k in rows[0]},
                 includingIntervals=costs,historyBytesBefore=before,historyBytesAfter=final)

def check_history(actor,n):
    messages=actor.get('/api/channels/general/messages')['messages']
    assert [x['text'] for x in messages[-n:]]==[phrase(i) for i in range(1,n+1)]
    assert len({x['id'] for x in messages})==len(messages)

def duplex(host,actor,n,period):
    with browser() as app:
        p,q=pages=[instrumented(app,prefs={'voxora-room-view':kind,'voxora-field-hint':'1'}) for kind in ['field','compact']]
        for page in pages:
            page.set_default_timeout(22000)
            page.add_init_script(script=observe)
            page.add_init_script(script=SCRIPT)
        open_lobby(p,host.origin)
        create(p,title='Эфир с чатом',name='Ника')
        join(q,p.url,'Вадим')
        for page in pages:
            wait_audio(page,26000)
            listen(page)
        p.bring_to_front()
        topic(p)
        if host.count:p.wait_for_selector('.channel-list article[data-mid]')
        p.wait_for_timeout(1000)
        p.evaluate('watchSequence()')
        control=capture(pages,7)
        with ThreadPoolExecutor(max_workers=1) as pool:
            sending=pool.submit(send,host,actor,n,period,1.15)
            combined=capture(pages,n*period+2)
            sent=sending.result()
        textrow(p,phrase(n)).wait_for()
        until(p,'n=>Object.values(__sequence).filter(x=>x.frames).length===n',arg=n)
        records=p.evaluate('()=>__sequence')
        edits=p.evaluate('()=>__edits')
        assert len(records)==n
        for item in records.values():assert item['received']==1 and item['frames']>=item['dom']>=item['sse']
        def elapsed(end):
            return dist([r[end]-r['sse'] for r in records.values()])
        for sample in control+combined:
            assert sample['sendCodec'].lower()=='audio/opus' and sample['recvCodec'].lower()=='audio/opus'
            assert sample['packetsReceived']>0 and sample['packetsSent']>0
            assert audible(sample),sample['playback']
        for page in reversed(pages):
            assert not page.faults,page.faults
            page.click('#leave')
        return dict(network=sent,voiceOnly=control,voiceAndChat=combined,
            oneEventEach=True,jsErrors=0,browser=app.version,turn=digest(host.bin),
            visible=dict(edits=edits,events=len(records),sseToDOM=elapsed('dom'),sseToFrames=elapsed('frames')))

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('out',type=Path)
    ap.add_argument('--public',type=Path,default=HERE/'public')
    ap.add_argument('--sizes',type=int,nargs='+',default=[0,50,500,5000])
    ap.add_argument('--messages',type=int,choices=range(4,21),default=8)
    ap.add_argument('--rounds',type=int,choices=range(1,7),default=1)
    ap.add_argument('--period',type=float,default=1.1)
    ap.add_argument('--voice',action='store_true')
    a=ap.parse_args()
    if a.out.exists() or not __debug__ or not .95<=a.period<=2 or any(n<0 or n>5000 for n in a.sizes):
        ap.error('Check parameters, use a new result file and keep assertions enabled')
    report=dict(worker=digest(a.public/'sw.js'),measureVoice=a.voice,samples=[])
    for r in range(a.rounds):
        for size in (a.sizes if r%2==0 else a.sizes[::-1]):
            print('BEGIN',size,r,flush=True)
            with Archive(a.public.resolve(),size,a.voice) as f:
                actor,friend,other=accounts(f.origin)
                report['server']=digest(f.server)
                data=duplex(f,actor,a.messages,a.period) if a.voice else {'network':send(f,actor,a.messages,a.period)}
                check_history(friend,a.messages)
                report['samples'].append(dict(size=size,run=r+1,historyOrder=True,**data))
                aggr=data['network']['aggregate']
                print('END',size,{k:v['p50'] for k,v in aggr.items()},flush=True)
                a.out.write_text(json.dumps(report,indent=2)+'\n')

if __name__=='__main__':main()

"""Exercise the one-file release inside a disposable systemd VM under load.

QEMU user networking forwards only one local port to the guest server. No
guest default route, disks, remote desktop, host mounts or control sockets.
Each advance is the fixed word GO over the emulated serial console. An
independent coturn and two Chromium contexts run on host loopback. The VM
creates a disposable update key in RAM. No actual keys, accounts or servers.
"""
import argparse,contextlib,gzip,json,os,subprocess,tempfile,time
from urllib.parse import urlsplit
from pathlib import Path
from fixture import Fixture
from local import browser,open_lobby,create,join,wait_audio,until
from contacts_clients import register,connect
from stage_clients import save,artwork
from update_clients import inventory
from voice_checks import observe,audible
from voice_clients import capture,listen
from video_clients import instrumented
from chat_clients import live,textrow,enter,sent
from joint_guest import sha,image

class Relay(Fixture):
    def start_host(self):
        # The only Rust host runs inside the guest.
        assert self.host is None

@contextlib.contextmanager
def guest(opt,relay):
    with tempfile.TemporaryDirectory() as folder:
        initrd=Path(folder)/'guest.cpio.gz'
        with gzip.GzipFile(filename=str(initrd),mode='wb',mtime=0,compresslevel=1) as stream:
            image(stream,opt.package,opt.original,loopback=(opt.kmod,opt.modules,relay))
        print('RAM guest',initrd.stat().st_size,flush=True)
        command=[str(opt.qemu.resolve()),'-machine','pc,accel=tcg','-cpu','max','-smp','2','-m','2048',
           '-nodefaults','-serial','stdio','-display','none','-monitor','none','-no-reboot',
           # The lab uses IPv4. Suppress slirp IPv6 router advertisements too.
           '-netdev',f'user,id=lab,restrict=on,ipv6=off,hostfwd=tcp:127.0.0.1:{relay.port}-10.0.2.15:19820',
           '-device','virtio-net-pci,romfile=,netdev=lab',
           '-L',str(opt.firmware.resolve()),'-bios',str(opt.bios.resolve()),'-kernel',str(opt.kernel.resolve()),'-initrd',str(initrd),
           '-append','console=ttyS0,115200 rdinit=/init panic=-1 loglevel=4 veynelo.qa=ram-only']
        with subprocess.Popen(command,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,
                              text=True,errors='replace',cwd=folder) as machine:
            def wait(want):
                for raw in machine.stdout:
                    line=raw.strip()
                    if line.startswith(('GUEST','QA_WAIT','Traceback','File ','Assertion','RuntimeError',
                                        'ModuleNotFound','FileNotFound','PermissionError','OSError')):
                        print(line[:300],flush=True)
                    if want in line:return line.split(want,1)[1]
                raise RuntimeError('VM stopped before '+want)
            def advance(want):
                machine.stdin.write('GO\n')
                machine.stdin.flush()
                return wait(want)
            try:
                wait('QA_WAIT 0')
                yield advance
                assert machine.wait(timeout=45)==0
            finally:
                if machine.poll() is None:
                    machine.terminate()
                    try:machine.wait(8)
                    except subprocess.TimeoutExpired:machine.kill()

# The browser may discover a change itself during a long guest install.
# Subscribe before the operation so a second update() cannot miss the event.
WATCH="""async()=>{
  const reg=await navigator.serviceWorker.getRegistration();
  window.__changes=[];
  const started=performance.now();
  const watch=w=>{
    if(!w)return;
    const note=()=>__changes.push([w.state,Math.round(performance.now()-started)]);
    w.addEventListener('statechange',note);note()
  };
  reg.addEventListener('updatefound',()=>watch(reg.installing));
  watch(reg.installing);
}"""
def in_flight(page):
    # Keep only broad request types. URL paths may contain room and user IDs.
    started={}
    def record(req):
        path=urlsplit(req.url).path
        group=next((key for key in ('/api/','/updates/','/room/','/vnext-','/sw.js') if path.startswith(key)),'other')
        started[req]=(group,req.resource_type,req.service_worker is not None,time.monotonic())
    def done(req):started.pop(req,None)
    page.context.on('request',record)
    page.context.on('requestfinished',done)
    page.context.on('requestfailed',done)
    def snapshot():
        now=time.monotonic()
        return [dict(group=g,type=t,serviceWorker=w,elapsed=round(now-s,2)) for g,t,w,s in started.values()
                if now-s>1]
    return snapshot

def promotion(a,pending):
    def log():
        print('SW',a.evaluate("""async()=>{
          const r=await navigator.serviceWorker.getRegistration();
          return {active:r.active?.state,installing:r.installing?.state,waiting:r.waiting?.state,
            events:window.__changes,error:window.__updateError,done:window.__updated};
        }"""),a.evaluate(inventory),pending(),flush=True)
    a.evaluate("""async()=>{
        const r=await navigator.serviceWorker.getRegistration();
        if(!r.installing&&!r.waiting&&!__changes.some(e=>e[0]==='activated')){
            window.__checkedWorker=true;
            r.update().then(()=>{window.__updated=true;},e=>{window.__updateError=e.name;});
        }
    }""")
    start=time.monotonic()
    progress=1
    installed=None
    try:
        while time.monotonic()-start<90:
            state=a.evaluate("()=>window.__changes?.at(-1)?.[0] || window.__updateError")
            if state in ('activated','redundant'):
                log()
                return state
            if state=='installed':
                if installed is None:installed=time.monotonic()
                # A completed worker can still be waiting on old fetches.
                # Require actual activation and automatic navigation after leaving.
                if time.monotonic()-installed>20 and a.evaluate("""async()=>{
                    const reg=await navigator.serviceWorker.getRegistration();
                    return reg.waiting?.state==='installed'
                }"""):
                    log()
                    return 'waiting'
            if time.monotonic()-start>progress:
                log()
                progress+=11
            a.wait_for_timeout(220)
        return 'timeout'
    except Exception:
        print('worker interrupted',flush=True)
        raise

def leave(a):
    a.evaluate("document.documentElement.dataset.qaLeaving='1'")
    a.click('#leave')
    button=a.locator('.modal-bg:visible button').filter(has_text='Выйти')
    if button.count():button.last.click()
    # The actual controllerchange listener decides when the app reloads.
    # A lobby can briefly appear in the old document. Let Playwright span
    # the navigation instead of evaluating JS in a context being destroyed.
    a.wait_for_selector('html:not([data-qa-leaving]) #newRoomRail:visible',timeout=30000)
    assert a.evaluate("window.__priorView!==true")

def session(opt,app,relay,advance):
    pictures=artwork(app)
    alice=register(relay.origin,'Алина',pictures[0])
    bob=register(relay.origin,'Марк',pictures[1])
    connect(alice,bob)
    word='Запись в среду. Слышно хорошо?'
    bob.post('/api/dm/'+alice.id+'/send',{'text':word})
    def device(who,i):
        page=instrumented(app,worker=who is alice,prefs={'voxora-level-peers':'0','voxora-name':who.name,
            'voxora-avatar-data':pictures[i],'voxora-member-key':who.key,'voxora-room-view':'field','voxora-field-hint':'1'})
        page.set_default_timeout(30000)
        page.add_init_script(script=observe)
        return page
    a,b=pages=[device(alice,0),device(bob,1)]
    pending=in_flight(a)
    open_lobby(a,relay.origin)
    until(a,'()=>Boolean(navigator.serviceWorker.controller)',timeout=45000)
    assert not a.evaluate("document.documentElement.dataset.nextRelease")
    before=a.evaluate(inventory)
    assert len(before)==1 and before[0]['count']>70 and not before[0]['privateData']
    report={'browser':app.version,'steps':[],'stock':before,'turn':sha(relay.bin),
            'input':'Chromium virtual microphones, 48 kHz mono speech from flite'}
    a.reload(wait_until='domcontentloaded')
    a.wait_for_selector('#newRoomRail')
    a.evaluate("localStorage.setItem('qa-preserve','yes')")
    create(a,'Студия',alice.name)
    room=a.url
    join(b,room,bob.name)
    b.evaluate("window.__sameCall=true")
    for index,(action,label,modern) in enumerate([('install','1',True),('rollback','2',False),('reapply','done',True)]):
        print('client test',action,flush=True)
        if index:join(a,room,alice.name)
        for page in pages:
            wait_audio(page,30000)
            listen(page)
        a.evaluate("window.__priorView=true")
        save(a,opt.shots,['original-room','next-room','restored-room'][index],900)
        a.evaluate(WATCH)
        def transition():
            advance('QA_WAIT '+label)
        # Use actual Opus counters over the whole installation or rollback.
        voice=capture(pages,0,during=transition)
        assert all(x['packetsReceived']>30 and audible(x) for x in voice),voice
        assert a.evaluate("window.__priorView===true") and b.evaluate("window.__sameCall===true")
        print('voice during operation',[v['packetsReceived'] for v in voice],flush=True)
        # Request the browser's normal update check without forcing activation.
        print('guest worker upgraded',b'vnext-' in alice.get('/sw.js'),flush=True)
        state=promotion(a,pending)
        assert state in ('activated','waiting'),state
        changes=a.evaluate('()=>({requested:!!window.__checkedWorker,events:window.__changes})')
        changes.update(beforeLeave=state,pending=pending())
        following=capture(pages,3.5)
        assert all(audible(x) and x['packetsReceived']>25 for x in following)
        for item in voice+following:
            assert item['sendCodec']==item['recvCodec']=='audio/opus' and item['route']=='relay'
        assert a.evaluate("window.__priorView===true") and a.locator('#leave').is_visible()
        assert b.evaluate("window.__sameCall===true")
        leave(a)
        controller=a.evaluate("""async()=>{
            const reg=await navigator.serviceWorker.getRegistration();
            return !reg.waiting&&!reg.installing&&reg.active===navigator.serviceWorker.controller
                ?reg.active.state:'pending'
        }""")
        assert controller=='activated',controller
        current=a.evaluate("document.documentElement.dataset.nextRelease")
        assert bool(current)==modern and (not modern or current=='17.0.41-next.1')
        assert a.evaluate("localStorage.getItem('voxora-member-key')")==alice.key
        assert a.evaluate("localStorage.getItem('voxora-room-view')")=='field'
        assert a.evaluate("localStorage.getItem('qa-preserve')")=='yes'
        assert alice.post('/api/account/me')['account']['id']==alice.id
        cache=a.evaluate(inventory)
        assert len(cache)==1 and not cache[0]['privateData']
        assert (cache==before)!=modern
        if modern:
            a.wait_for_selector('[data-friend]')
            a.click('[data-friend]')
            live(a)
            textrow(a,word).wait_for()
            if not index:
                reply='Да, слышно. Начнём в восемь.'
                enter(a,reply)
                sent(a)
            textrow(a,reply).wait_for()
            save(a,opt.shots,'messages-'+action)
            a.click('.channel-top [data-close]')
        print(action,'complete',cache,flush=True)
        report['steps'].append({'action':action,'voice':voice,'voiceAfterWorker':following,'controller':controller,
            'workerCheck':changes,
            'cache':cache,'release':current or 'stock','reloadDeferred':True,'peerStayed':True,
            'account':True,'settings':True,'DMVerified':modern})
    assert not a.faults and not b.faults
    report['errors']=[]
    b.click('#leave')
    return report

def main():
    p=argparse.ArgumentParser(description=__doc__)
    for name in ('package','original','out'):p.add_argument(name,type=Path)
    for name in ('kernel','bios','firmware','qemu','kmod','modules'):
        p.add_argument('--'+name,type=Path,required=True)
    p.add_argument('--shots',type=Path)
    opt=p.parse_args()
    if not __debug__ or opt.out.exists():p.error('Use a new report and enable checks')
    if sha(opt.original/'Linux/veynelo-server')!='7d11225107a8b74d47e85cdaea2a5482abd52b495b1857e9a352b5e3564e6f90':
        raise ValueError('Original .41 server required')
    with Relay(public=opt.original/'public') as relay,guest(opt,relay) as advance:
        with browser() as app:result=session(opt,app,relay,advance)
        final=json.loads(advance('VEYNELO_GUEST_RESULT='))
        assert final['sha256']==sha(opt.package)
        result.update(guest=final,kernelSHA256=sha(opt.kernel),qemuSHA256=sha(opt.qemu),biosSHA256=sha(opt.bios))
    opt.out.write_text(json.dumps(result,indent=2)+'\n')
    print('PASS three transitions',flush=True)
if __name__=='__main__':main()

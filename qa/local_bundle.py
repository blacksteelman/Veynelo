"""Test exactly the local artifact a recipient would extract.

Requires the external SHA-256 and the pinned originals. All data are in a private
temporary directory. File edits for the corruption check affect that copy only.
"""
import subprocess,os,tempfile,json,secrets,tarfile,hashlib,signal,argparse
from pathlib import Path
from server_fixture import Lab
from http_api import Client
from local import browser,client,open_lobby,create,join,wait_audio,until
from chat_clients import topic,enter,sent,textrow,record
from social_clients import sign
from video_clients import start,watch
from stage_clients import save

class Kit(Lab):
    def __init__(self,folder,turn,embedded=False):
        self.kit=folder
        os.environ['VEYNELO_QA_SERVER']=str(folder/'Linux/veynelo-server')
        os.environ['VEYNELO_LAB']=str(folder/'lab/veynelo-lab')
        super().__init__(public=folder/'public',guarded=True,turn=turn,local_turn=folder/'lab/turnserver' if embedded else None)
    def start_host(self):
        self.runs+=1
        self.profile=self.kit/('profile-'+str(self.port))
        self.telemetry=self.home/f'run-{self.runs}.jsonl'
        env=dict(self.env)
        if self.turn:env.update(VEYNELO_TEST_TURN_PORT=str(self.port_turn),TURN_SECRET=self.secret)
        with self.telemetry.open('xb') as log:
            args = [self.kit/'start.sh'] + (['--media'] if self.local_turn else []) + [str(self.port)]
            self.host=subprocess.Popen(args,cwd=self.home,env=env,
                 stdin=subprocess.DEVNULL,stdout=log,stderr=self.log)
        self.wait_ready(0)
        if self.local_turn:
            assert any(e["event"]=="relay_ready" for e in self.events())

def sha(data):
    return hashlib.sha256(data).hexdigest()

def check_files(root,out):
    subprocess.run(['sha256sum','--status','-c','SHA256SUMS'],cwd=root,check=True)
    before=root/'public/next/video-report.js'
    pristine=before.read_bytes()
    before.write_bytes(pristine+b' ')
    try:
        proc=subprocess.run([root/'start.sh','29988'],cwd=root,timeout=4,capture_output=True)
        assert proc.returncode==1 and not list(root.glob('profile-*'))
    finally:before.write_bytes(pristine)
    record(out,'corruptFileRejectedBeforeStartup')
    turn = root/'lab/turnserver'
    original = turn.read_bytes()
    turn.write_bytes(original + b'qa')
    try:
        proc = subprocess.run([root/'start.sh','--media','29988'],cwd=root,timeout=4,capture_output=True)
        assert proc.returncode == 1 and not list(root.glob('profile-*'))
    finally:turn.write_bytes(original)
    wrong = subprocess.run([root/'start.sh','--media'],cwd=root,capture_output=True,
                           env={'PATH':os.environ['PATH'],'VEYNELO_TEST_TURN_PORT':'19901'},timeout=4)
    assert wrong.returncode == 2 and not list(root.glob('profile-*'))
    record(out,'mediaIntegrityAndExclusiveMode')
    with Kit(root,False) as f:
        local=Client(f.origin,'Проверка')
        assert local.get('/api/ready')['version']=='17.0.41'
        assert f.profile.exists()
        count=0
        for path in json.loads((f.public/'assets-v17.json').read_text()):
            data=local.request('GET',path)
            expected=(f.public/path.split('?')[0][1:]).read_bytes()
            if isinstance(data,bytes):assert data==expected,path
            else:assert data==json.loads(expected),path
            count+=1
        for path in ['/sw.js','/next/headset.glb','/index.html']:
            assert local.request('GET',path)==(f.public/path[1:]).read_bytes(),path
        record(out,'checkedShellRoutes',count+3)
        f.stop_host(signal.SIGINT)
        f.start_host()
        assert local.get('/api/ready')['ready']
        f.stop_host()
        snapshot=f.home/'snapshot'
        f.offline('snapshot','--profile',f.profile,'--out',snapshot)
        f.offline('restore','--snapshot',snapshot,'--out',f.home/'restore')
        record(out,'restartAndBackupRestore')

def check_browser(f,app,out,shots):
    p,q=[client(app,prefs={'voxora-name':name},worker=True) for name in ['Алина','Марк']]
    for page in (p,q):
        page.set_default_timeout(24000)
        open_lobby(page,f.origin)
    sign(p,'Алина',secrets.token_urlsafe(24))
    sign(q,'Марк',secrets.token_urlsafe(24))
    for page in (p,q):
        until(page,'()=>!!navigator.serviceWorker?.controller',timeout=36000)
        topic(page)
    sentence='Кто уже в комнате?'
    enter(p,sentence)
    sent(p)
    textrow(q,sentence).wait_for()
    record(out,'guardedHistoryAndWorkers')
    for page in (p,q):
        page.keyboard.press('Escape')
        page.wait_for_selector('.channel-sheet',state='hidden')
    create(p,'Проверка связи')
    join(q,p.url)
    for page in (p,q):wait_audio(page)
    record(out,'turnVoiceBothWays')
    save(p,shots,'kit-voice')
    start(p,720,30)
    watch(q)
    until(q,"()=>document.querySelector('#screenStage video')?.currentTime>1.5")
    record(out,'screenVideoDecoded',q.eval_on_selector('#screenStage video','v=>[v.videoWidth,v.videoHeight]'))
    p.click('#shareScreen')
    q.wait_for_selector('#screenStage',state='hidden')
    for page in (q,p):
        page.click('#leave')
        page.wait_for_selector('#newRoomRail')
    f.stop_host()
    f.start_host()
    for page in (p,q):
        page.reload()
        page.wait_for_selector('[data-profile-edit]')
        topic(page)
        textrow(page,sentence).wait_for()
        assert textrow(page,sentence).inner_text().count(sentence)==1
    record(out,'bothAccountsAndTextRestored')
    out['errors']=[*p.faults,*q.faults]
    assert not out['errors']

if __name__=='__main__':
    arg=argparse.ArgumentParser()
    arg.add_argument('archive',type=Path)
    arg.add_argument('sha256')
    arg.add_argument('out',type=Path)
    arg.add_argument('--files-only',action='store_true')
    arg.add_argument('--shots',type=Path)
    arg.add_argument('--external-turn',action='store_true',help='Use separate QA fixture')
    args=arg.parse_args()
    if sha(args.archive.read_bytes())!=args.sha256:raise ValueError('Wrong package')
    result={'sha256':args.sha256,'scope':'Fresh extraction in private dir. Local supervisor, stock .41, loopback. Browser session uses virtual camera, WAV microphone, coturn TCP only.'}
    with tempfile.TemporaryDirectory(prefix='VEYN QA ') as home:
        with tarfile.open(args.archive) as src:
            if any(not t.isfile() for t in src):raise ValueError('Invalid archive')
            src.extractall(home,filter='data')
        folder,=Path(home).iterdir()
        check_files(folder,result)
        if not args.files_only:
            result['embeddedRelay'] = not args.external_turn
            with Kit(folder,args.external_turn,not args.external_turn) as f,browser() as b:
                check_browser(f,b,result,args.shots)
    args.out.write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')

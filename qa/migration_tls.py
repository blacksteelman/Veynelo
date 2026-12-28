"""Test migration in a transient network namespace against a real .41 server.

Only the loopback adapter exists in the namespace. NSS trust, IP, name mapping,
transient CA and disposable profiles leave with the namespace. No browser
request interception or external DNS. Nothing in this test is shipped.
"""
import argparse,asyncio,os,hashlib,json,shutil,ssl,subprocess,sys,tempfile,threading,socket
from pathlib import Path
from urllib.parse import urlsplit

IP='5.16.20.122'
DOMAIN='veynelo.ru'
WEB='https://'+DOMAIN

def invoke(*cmd):
    return subprocess.run(cmd,check=True,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=20).stdout.decode().strip()

def isolated(a):
    from against_joint import expand
    server=Path(os.environ['VEYNELO_QA_SERVER']).resolve(strict=True)
    if hashlib.sha256(server.read_bytes()).hexdigest()!='7d11225107a8b74d47e85cdaea2a5482abd52b495b1857e9a352b5e3564e6f90':
        raise ValueError('Need unmodified official server 17.0.41')
    py=Path(sys.executable).resolve()
    if not (py.parent.parent/'lib').exists() or py.parent.name!='bin':raise RuntimeError('Use a standalone Python with Playwright')
    with tempfile.TemporaryDirectory() as d:
        base=Path(d)
        info=expand(a.package,a.digest,base)
        (base/'hosts').write_text('127.0.0.1 localhost\n127.0.0.2 '+DOMAIN+'\n')
        (base/'nsswitch').write_text('hosts: files\npasswd: files\ngroup: files\n')
        (base/'passwd').write_text('root:x:0:0:local QA:/tmp/home:/bin/sh\n')
        (base/'group').write_text('root:x:0:\n')
        (base/'out').mkdir()
        commands=['bwrap','--unshare-user','--uid','0','--gid','0','--unshare-pid','--unshare-net',
            '--unshare-ipc','--unshare-uts','--new-session','--die-with-parent','--clearenv',
            '--ro-bind','/usr','/usr','--symlink','usr/bin','/bin','--symlink','usr/lib','/lib',
            '--symlink','usr/lib64','/lib64','--proc','/proc','--dev','/dev','--tmpfs','/tmp',
            '--ro-bind','/etc/fonts','/etc/fonts','--ro-bind','/etc/ssl/openssl.cnf','/etc/ssl/openssl.cnf',
            '--ro-bind','/etc/ssl/certs','/etc/ssl/certs',
            '--ro-bind',str(base/'hosts'),'/etc/hosts','--ro-bind',str(base/'nsswitch'),'/etc/nsswitch.conf',
            '--ro-bind',str(base/'passwd'),'/etc/passwd','--ro-bind',str(base/'group'),'/etc/group',
            '--ro-bind',str(base/'public'),'/files','--ro-bind',str(server),'/native/veynelo-server',
            '--ro-bind',str(Path(__file__).resolve().parent),'/test/qa','--bind',str(base/'out'),'/out',
            '--setenv','PATH','/usr/bin:/usr/sbin','--setenv','HOME','/tmp/home','--setenv','LANG','C.UTF-8',
            '--setenv','TMPDIR','/tmp','--setenv','VEYNELO_QA_SERVER','/native/veynelo-server',
            '--setenv','ISOLATED_HOST_TEST','local-only','--setenv','CHROMIUM','/usr/lib/chromium/chromium',
            '--dir','/tmp/home','--chdir','/tmp','--cap-add','CAP_NET_BIND_SERVICE','--cap-add','CAP_NET_ADMIN']
        if not py.is_relative_to('/usr'):commands+=['--ro-bind',str(py.parent.parent),str(py.parent.parent)]
        node=Path(shutil.which('node')).resolve(strict=True)
        if not node.is_relative_to('/usr'):commands+=['--ro-bind',str(node),str(node)]
        commands+=['--setenv','PLAYWRIGHT_NODEJS_PATH',str(node)]
        commands+=[str(py),'-B','/test/qa/migration_tls.py','--inside',info['slot']]
        subprocess.run(commands,check=True,timeout=275)
        result=json.loads((base/'out/result.json').read_text())
        assert result['slot']==info['slot']
        with a.result.open('x') as f:json.dump(dict(package=info,**result),f,ensure_ascii=False,indent=2)

def create_certificates():
    # All keys live only on the test's private tmpfs.
    def make(*args):return invoke('openssl',*args)
    def request(name,cn,sign=False):
        options=['-x509','-days','2','-addext','basicConstraints=critical,CA:TRUE',
            '-addext','keyUsage=critical,keyCertSign,cRLSign'] if sign else []
        make('req','-new','-newkey','ec','-pkeyopt','ec_paramgen_curve:prime256v1','-nodes',
             '-out',name+('.crt' if sign else '.csr'),'-keyout',name+'.key','-subj','/CN='+cn,*options)
    request('local','VEYNELO local QA',True)
    request('untrusted','Untrusted local QA',True)
    for name,san,ca in [('proper','DNS:'+DOMAIN+',IP:'+IP,'local'),('mismatch','DNS:other.test','local'),
                        ('unsigned','DNS:'+DOMAIN,'untrusted')]:
        request(name,'local service')
        Path('ext').write_text('basicConstraints=critical,CA:FALSE\nkeyUsage=digitalSignature\nextendedKeyUsage=serverAuth\nsubjectAltName='+san+'\n')
        make('x509','-req','-in',name+'.csr','-CA',ca+'.crt','-CAkey',ca+'.key','-CAcreateserial',
             '-days','2','-extfile','ext','-out',name+'.crt')
    for relative in ('.pki/nssdb','.local/share/pki/nssdb'):
        location=Path.home()/relative
        assert location.is_relative_to('/tmp/home')
        location.mkdir(parents=True)
        db='sql:'+str(location)
        invoke('certutil','-N','--empty-password','-d',db)
        invoke('certutil','-A','-d',db,'-t','C,,','-n','Temporary loopback test CA','-i','local.crt')

class Relay:
    """TLS terminator. Pass raw HTTP to the official host, including SSE."""
    def __init__(self,port):
        self.port=port
        self.cert='proper'
        self.contexts={}
        self.handshakes=[]
        for name in ['proper','mismatch','unsigned']:
            context=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            context.load_cert_chain(name+'.crt',name+'.key')
            self.contexts[name]=context
        base=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        base.load_cert_chain('proper.crt','proper.key')
        def choose(conn,name,_):
            if name==DOMAIN:
                conn.context=self.contexts[self.cert]
                self.handshakes.append((self.cert,conn.version()))
        base.sni_callback=choose
        self.context=base
        self.loop=asyncio.new_event_loop()
    async def copy(self,reader,writer):
        while chunk:=await reader.read(65536):
            writer.write(chunk)
            await writer.drain()
    async def serve(self,reader,writer):
        remote=None
        try:
            source,remote=await asyncio.open_connection('127.0.0.1',self.port)
            tasks=[asyncio.create_task(self.copy(reader,remote)),asyncio.create_task(self.copy(source,writer))]
            done,pending=await asyncio.wait(tasks,return_when=asyncio.FIRST_COMPLETED)
            for item in pending:item.cancel()
            await asyncio.gather(*tasks,return_exceptions=True)
        finally:
            writer.close()
            if remote:remote.close()
    async def listen(self):
        self.servers=[]
        for host,port in [(IP,80),(IP,443),(IP,8443),('127.0.0.2',443)]:
            self.servers.append(await asyncio.start_server(self.serve,host,port,ssl=None if port==80 else self.context))
    def __enter__(self):
        self.loop.run_until_complete(self.listen())
        self.thread=threading.Thread(target=self.loop.run_forever,daemon=True)
        self.thread.start()
        return self
    def __exit__(self,*_):
        self.loop.call_soon_threadsafe(self.loop.stop)
        self.thread.join(4)
        for srv in self.servers:srv.close()
        async def shutdown():
            tasks=[t for t in asyncio.all_tasks() if t!=asyncio.current_task()]
            for task in tasks:task.cancel()
            if tasks:await asyncio.gather(*tasks,return_exceptions=True)
        self.loop.run_until_complete(shutdown())
        self.loop.close()

def verify_browser(origin,slot,relay):
    from contacts_clients import register
    from local import CHROMIUM,STORE,until
    from playwright.sync_api import sync_playwright
    results=[]
    def store(origin,marker):
        prefs={**STORE,'voxora-member-key':marker,'voxora-voice-input':'71','voxora-room-view':'field'}
        return dict(origin=origin,localStorage=[dict(name=k,value=v) for k,v in prefs.items()])
    with sync_playwright() as pw:
        # A separate browser process for each trust case also clears TLS sessions.
        for cert in ('mismatch','unsigned','proper'):
            relay.cert=cert
            browser=pw.chromium.launch(executable_path=CHROMIUM,args=['--disable-background-networking',
              '--disable-component-update','--no-first-run','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
            version=browser.version
            try:
                for src in (['http://'+IP,'https://'+IP,'https://'+IP+':8443'] if cert=='proper' else ['http://'+IP]):
                    owner=register(origin,'Алина '+str(len(results)))
                    second=register(origin,'Макс '+str(len(results)))
                    old=owner.key
                    new=second.key
                    ctx=browser.new_context(viewport=dict(width=1200,height=800),locale='ru-RU',service_workers='allow',
                        storage_state=dict(cookies=[],origins=[store(src,old),store(WEB,new)]))
                    p=ctx.new_page()
                    bad=[]
                    doc=[]
                    leaked=[]
                    errors=[]
                    def record(request):
                        u=urlsplit(request.url)
                        if u.hostname==DOMAIN and old in (request.url+(request.post_data or '')+str(request.headers)):
                            leaked.append(True)
                        if request.is_navigation_request():
                            doc.append(u.scheme+'://'+u.netloc+u.path)
                    p.on('request',record)
                    p.on('requestfailed',lambda r:bad.append(r.failure) if r.is_navigation_request() else None)
                    p.on('pageerror',lambda e:errors.append(type(e).__name__))
                    print('Browser',cert,src,flush=True)
                    p.goto(src+'/?auth=discard#remove',wait_until='commit')
                    if cert=='proper':
                        expected=src if src.endswith(':8443') else WEB
                        p.wait_for_selector('#newRoomRail',timeout=17500)
                        assert p.evaluate('location.origin')==expected,(doc,p.url)
                        assert not leaked and not errors and not bad,(doc,errors,bad)
                        assert p.evaluate('()=>isSecureContext')
                        assert p.evaluate('document.documentElement.dataset.nextSlot')==slot
                        if expected==WEB:
                            assert p.url==WEB+'/' and doc==[src+'/',WEB+'/'],doc
                        else:assert doc==[src+'/']
                        until(p,'()=>!!navigator.serviceWorker.controller',timeout=30000)
                        assert p.evaluate('k=>localStorage.getItem("voxora-member-key")===k',old if expected==src else new)
                        p.wait_for_selector('[data-profile-edit]',timeout=10000)
                        assert p.locator('[data-profile-edit] span').first.inner_text()==(owner if expected==src else second).name
                        origins={r['origin']:{i['name']:i['value'] for i in r['localStorage']} for r in ctx.storage_state()['origins']}
                        assert origins[src]['voxora-member-key']==old and origins[WEB]['voxora-member-key']==new
                        assert origins[src]['voxora-voice-input']=='71' and origins[WEB]['voxora-room-view']=='field'
                        results.append(dict(start=src,certificate=cert,navigation=doc,origin=expected,privateInputsRemoved=expected==WEB,
                              sameOriginKeyRetained=True,authenticatedName=True,priorKeyNotSentToDomain=True,secure=True,serviceWorker=True))
                    else:
                        for _ in range(150):
                            if bad:break
                            p.wait_for_timeout(100)
                        assert doc==[src+'/',WEB+'/'],doc
                        expected='ERR_CERT_COMMON_NAME_INVALID' if cert=='mismatch' else 'ERR_CERT_AUTHORITY_INVALID'
                        assert any(expected in (error or '') for error in bad),bad
                        assert not leaked
                        results.append(dict(start=src,certificate=cert,refused=True,reason=expected))
                    print('Passed',cert,src,flush=True)
                    ctx.close()
            finally:
                browser.close()
    return dict(browser=version,cases=results)

def main_inside(slot):
    if not __debug__ or os.environ.get('ISOLATED_HOST_TEST')!='local-only' or Path.home()!=Path('/tmp/home'):
        raise RuntimeError('This is a transient loopback namespace test')
    if (Path.cwd()!=Path('/tmp') or not Path('/files',slot,'release.json').is_file() or
            len(socket.if_nameindex())!=1 or socket.if_nameindex()[0][1]!='lo' or invoke('ip','route','show')):
        raise RuntimeError('Expected isolated loopback and nothing else')
    os.umask(0o077)
    invoke('ip','addr','add',IP+'/32','dev','lo')
    assert socket.gethostbyname(DOMAIN)=='127.0.0.2'
    from fixture import Fixture
    create_certificates()
    with Fixture('/files',turn=False) as host,Relay(host.port) as relay:
        report=verify_browser(host.origin,slot,relay)
        assert {s[0] for s in relay.handshakes}=={'mismatch','unsigned','proper'}
        report.update(slot=slot,onlyLoopback=True,fixtureCA='NSS temporary user trust, removed with namespace',
            publicNetwork=False,realCertificateChecked=False,localRustHost='17.0.41',interceptedRequests=False)
        Path('/out/result.json').write_text(json.dumps(report))

if __name__=='__main__':
    if len(sys.argv)==3 and sys.argv[1]=='--inside':main_inside(sys.argv[2])
    else:
        cli=argparse.ArgumentParser()
        cli.add_argument('package',type=Path)
        cli.add_argument('digest')
        cli.add_argument('result',type=Path)
        isolated(cli.parse_args())

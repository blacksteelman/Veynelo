"""Executed inside a private bubblewrap instance. No network except loopback."""
import hashlib,json,os,pty,secrets,shutil,subprocess,sys,time,urllib.request,fcntl
from pathlib import Path

host=Path('/opt/voice')
source=Path('/source')
public=host/'public'
updates=host/'updates'
backup=Path('/var/backups')
keys=Path('/etc/veynelo')
secret=keys/'update-signing.pk8'
trusted=keys/'update-public-key.txt'
publisher=source/'Linux/publish_update_linux'
digest=sys.argv[1]
fast='--fast' in sys.argv
version='17.0.41'
previous='17.0.39'
seed=Path('/seed-39/VEYNELO.exe')
origin='http://127.0.0.1:19820'
file=Path('/file with spaces.sh')
controls=['assets-v17.json','index.html','sw.js']
report=dict(sha256=digest,serviceAdapter='systemctl show, read only',privateNetwork=True,
            checks=[],native=version)
def check(test,condition=True):
    if not condition:raise AssertionError(test)
    report['checks'].append(test)
    print('OK',test,file=sys.stderr,flush=True)

def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def run(*args):
    return subprocess.run(args,capture_output=True,check=True,timeout=30)
def request(path,data=None,member=None):
    headers={'Origin':origin}
    if member:headers['X-Voxora-Key']=member
    if data is not None:
        headers['Content-Type']='application/json'
        data=json.dumps(data).encode()
    query=urllib.request.Request(origin+path,data=data,headers=headers)
    with urllib.request.urlopen(query,timeout=4) as r:
        if 'application/json' in r.headers['Content-Type']:return json.loads(r.read())
        return r.read()

def launch(*args,ok=True,approved=digest,candidate=file):
    now=time.perf_counter()
    p=subprocess.run(['bash',candidate,approved,*args],capture_output=True,timeout=60)
    if (p.returncode==0)!=ok or p.returncode not in (0,1,2):
        print('unexpected',args,p.returncode,file=sys.stderr,flush=True)
        print(p.stdout.decode(errors='ignore')[-400:],p.stderr.decode(errors='ignore')[-750:],file=sys.stderr,flush=True)
        raise AssertionError('Unexpected exit')
    report.setdefault('operations',[]).append(dict(mode=' '.join(args) or 'install',expected=ok,
        code=p.returncode,ms=round((time.perf_counter()-now)*1000)))
    return p.stdout.decode()+p.stderr.decode()

def roots():return {name:sha(public/name) for name in controls}
def site():
    return {name.relative_to(public).as_posix():sha(name) for name in public.rglob('*') if name.is_file()
            and name.name not in controls and not name.relative_to(public).parts[0].startswith('vnext-')}
def published():return {file.relative_to(updates).as_posix():sha(file) for file in updates.rglob('*') if file.is_file()}
def clean():return not list(backup.iterdir()) and not list(public.glob('vnext-*')) and not list(Path('/var/lib').iterdir())
def room(auth):
    response=request('/api/resume',auth)
    return response['peer']['id']==auth['peerId'] and any(m.get('text')=='До переключения' for m in response['chat'])

def publish(number,exe):
    # Test fixture only. All channel bytes and the new key are confined to
    # the private namespace. The release itself must never publish here.
    run(publisher,'publish',secret,number,exe,updates,'Disposable channel')
    run(publisher,'verify-artifact',trusted,updates/'v17/latest.json',updates/'v17'/number/'VEYNELO.exe')

def download(number,exe):
    # Validate the HTTP responses themselves, not only the disk fixture.
    route='/updates/v17/'+number+'/VEYNELO.exe'
    manifest=request('/updates/v17/latest.json')
    pe=Path('/tmp')/number/'VEYNELO.exe'
    pe.parent.mkdir()
    pe.write_bytes(request(route))
    metadata=pe.parent/'latest.json'
    metadata.write_text(json.dumps(manifest))
    run(publisher,'verify-artifact',trusted,metadata,pe)
    check('signed loopback download '+number,
          manifest==json.loads((updates/'v17/latest.json').read_bytes()) and
          manifest['version']==number and manifest['size']==pe.stat().st_size and
          manifest['sha256']==sha(pe)==sha(exe))
    return pe

def transition(one,two):
    old=download(previous,seed)
    start,contents,key=roots(),published(),sha(trusted)
    error=launch('--check',ok=False)
    check('NEXT stops on an active 17.0.39 channel without modifying files',
          'Канал Windows не совпадает' in error and published()==contents and clean() and roots()==start)
    publish(version,source/'Windows/VEYNELO.exe')
    new=download(version,source/'Windows/VEYNELO.exe')
    check('same key, room and chat across disposable publisher 17.0.39 to 17.0.41',
          key==sha(trusted) and room(one) and room(two) and roots()==start and clean())
    check('prior client remains downloadable',
          request('/updates/v17/'+previous+'/VEYNELO.exe')==old.read_bytes())
    report['previousClient']=dict(version=previous,sha256=sha(old),bytes=old.stat().st_size,
        target=version,targetSha256=sha(new),targetBytes=new.stat().st_size,
        channel='isolated .41 publisher with a temporary Ed25519 key',
        serverVersionUnchanged=version,windowsExecuted=False)

def no_digest():
    missing=subprocess.run(['bash',file],stdin=subprocess.DEVNULL,capture_output=True,timeout=10)
    check('noninteractive launch requires explicit checksum',
          missing.returncode==2 and b'SHA-256' in missing.stderr and clean())
    master,slave=pty.openpty()
    try:
        os.write(master,b'\n')
        empty=subprocess.run(['bash',file],stdin=slave,capture_output=True,timeout=10)
        check('interactive prompt rejects empty checksum',
              empty.returncode==2 and 'Вставьте SHA-256' in empty.stderr.decode() and clean())
    finally:
        os.close(slave)
        os.close(master)

def exercise(server):
    for _ in range(80):
        if server.poll() is not None:raise RuntimeError('Test service exited')
        try:
            if request('/api/ready')['ready']:break
        except OSError:time.sleep(.05)
    check('original server ready',request('/api/ready')['version']==version)
    a,b=secrets.token_hex(32),secrets.token_hex(32)
    def who(key,name):
        req={'name':name+secrets.token_hex(3),'memberKey':key}
        me=request('/api/account/register',dict(req,password=secrets.token_urlsafe(22)))
        reply=request('/api/join',dict(req,roomId='lab',roomTitle='Проверка',listed=False,muted=True))
        return {'peerId':reply['peer']['id'],'token':reply['token']},me['account']['id']
    one,owner=who(a,'Алина')
    two,other=who(b,'Сергей')
    request('/api/chat/send',dict(one,text='До переключения'))
    check('two live clients and chat',room(two))
    stash=host/'data/untouched.dat'
    marker=secrets.token_bytes(49)
    stash.write_bytes(marker)
    initial=roots()
    # This file shares the public directory, but belongs to the site operator.
    (public/'operator-custom.txt').write_text('ЭТО САЙТ')
    (public/'welcome.html').write_bytes((public/'welcome.html').read_bytes()+b'\n<!-- local website -->\n')
    original_site=site()
    if seed.exists():transition(one,two)
    channel=published()
    native=sha(host/'veynelo-server')
    pub=sha(trusted)
    check('normal executable',native==sha(source/'Linux/veynelo-server'))
    no_digest()
    check('one file verify','SHA-256' in launch('--verify') and clean())
    check('reject unknown mode','режим' in launch('--replace',ok=False) and clean())
    check('reject wrong independently supplied digest','SHA-256' in launch(ok=False,approved='1'*64) and clean())
    if not fast:
        truncated=Path('/tmp/damaged.sh')
        truncated.write_bytes(file.read_bytes()[:-87])
        check('reject truncation','SHA-256' in launch(candidate=truncated,ok=False) and roots()==initial and clean())
        # Simulate an accidental copy with matching outer checksum and incomplete inner data.
        check('reject inconsistent inner payload','остановлено' in launch('--verify',candidate=truncated,approved=sha(truncated),ok=False) and clean())
        secret.chmod(0o644)
        check('refuse unsafe signing key permissions','права' in launch(ok=False).lower() and clean())
        secret.chmod(0o600)
        secret.rename(keys/'missing')
        check('refuse absent key','остановлено' in launch(ok=False) and clean())
        (keys/'missing').rename(secret)
        key=trusted.read_bytes()
        trusted.write_text('00'*32)
        check('refuse mismatched pinned key','совпали' in launch(ok=False) and clean())
        trusted.write_bytes(key)
        latest=updates/'v17/latest.json'
        raw=latest.read_bytes()
        modified=json.loads(raw)
        modified['signature']=('A' if modified['signature'][0]!='A' else 'B')+modified['signature'][1:]
        latest.write_text(json.dumps(modified))
        check('reject damaged Ed25519 manifest','остановлено' in launch(ok=False) and clean())
        latest.write_bytes(raw)
        client=updates/'v17'/version/'VEYNELO.exe'
        exe=client.read_bytes()
        client.write_bytes(exe[:-1]+bytes([exe[-1]^1]))
        check('reject changed Windows executable','Другой EXE' in launch(ok=False) and clean())
        client.write_bytes(exe)
        css=public/'base.css'
        stylesheet=css.read_bytes()
        css.write_bytes(stylesheet+b'/* operator patch */')
        check('preflight detects altered stock styles without writes',
              'Изменён ресурс для отката' in launch('--check',ok=False) and clean() and roots()==initial)
        css.write_bytes(stylesheet)
        original=public/'sw.js'
        body=original.read_bytes()
        original.write_bytes(body+b'\n')
        check('reject independent UI edits','другая ревизия' in launch(ok=False) and clean())
        original.unlink()
        original.symlink_to(public/'index.html')
        check('refuse root selector symlink','остановлено' in launch(ok=False) and clean())
        original.unlink()
        original.write_bytes(body)
        with Path('/run/lock/veynelo17-web-update.lock').open('a') as handle:
            fcntl.flock(handle,fcntl.LOCK_EX)
            check('refuse concurrent rollout','остановлено' in launch(ok=False) and clean())
    check('preflight preserves roots and produces no backup','проверена' in launch('--check') and clean() and roots()==initial)
    check('same sessions before update',room(one) and room(two))
    if not fast:
        fault=Path('/run/qa-service-fault')
        for stage in ['before-worker','after-worker']:
            fault.write_text(stage)
            result=launch(ok=False)
            check('automatic rollback on service check failure '+stage,
                not fault.exists() and 'восстановлены' in result and roots()==initial and room(one) and room(two))
    check('installed without restart','Установлен VEYNELO' in launch())
    after=roots()
    check('changed three selectors only',all(after[x]!=initial[x] for x in controls) and site()==original_site)
    slots=list(public.glob('vnext-*'))
    check('one immutable slot',len(slots)==1)
    report['slot']=slots[0].name
    report['roots']=after
    check('stock executable, signature and owner key intact',native==sha(host/'veynelo-server') and channel==published() and pub==sha(trusted))
    check('same room and history',room(one) and room(two))
    post=request('/api/chat/send',dict(two,text='После переключения'))['message']
    check('other client receives post-switch chat',any(r['id']==post['id'] for r in request('/api/resume',one)['chat']))
    check('same authenticated users',all(request('/api/account/me',{'memberKey':key})['account']['id']==uid for key,uid in ((a,owner),(b,other))))
    check('browser routes activate same HTML',request('/')==request('/room/lab')==(public/'index.html').read_bytes())
    check('verified rollback files',len(list(backup.iterdir()))==1 and all(sha(next(backup.iterdir())/name)==initial[name] for name in controls))
    check('idempotent second invocation','Уже установлен' in launch() and roots()==after and len(list(backup.iterdir()))==1)
    if not fast:
        for rel in ('app.js','vendor/noise/dist/rnnoise.wasm'):
            previous=public/rel
            snapshot=previous.read_bytes()
            previous.unlink()
            check('block rollback to missing '+rel,'Нет ресурса для отката' in launch('--rollback',ok=False)
                  and not previous.exists() and roots()==after and room(one))
            previous.write_bytes(snapshot)
        worker=public/'sw.js'
        current=worker.read_bytes()
        worker.write_bytes(current+b'// later operator edit')
        check('rollback preserves later edits','другая ревизия' in launch('--rollback',ok=False) and worker.read_bytes()!=current)
        worker.write_bytes(current)
        resource=slots[0]/'app.js'
        app=resource.read_bytes()
        resource.write_bytes(app+b'// broken')
        check('detect unexpected slot modification','не совпадает' in launch('--check',ok=False))
        resource.write_bytes(app)
        # Interrupted just before the last atomic switch. The next invocation
        # must resume from the owned backup, never overwrite it with new bytes.
        worker.write_bytes((source/'public/sw.js').read_bytes())
        check('resume partial activation','Установлен' in launch() and roots()==after)
        receipt=next(backup.iterdir())/'transaction.json'
        old=receipt.read_bytes()
        receipt.write_bytes(b'{}')
        check('rollback refuses invalid receipt','резервной копии' in launch('--rollback',ok=False) and roots()==after)
        receipt.write_bytes(old)
        fault.write_text('restoring')
        result=launch('--rollback',ok=False)
        check('finish manual rollback even if service check fails',not fault.exists() and
              'восстановлены' in result and roots()==initial and room(two))
        check('resume from restored entry points','Установлен' in launch() and roots()==after)
    check('manual rollback and sessions','Восстановлен' in launch('--rollback') and roots()==initial and room(two))
    check('rollback idempotent','Уже работает' in launch('--rollback') and roots()==initial)
    check('active tabs still have original slot',(slots[0]/'app.js').is_file())
    check('reapply after rollback','Установлен' in launch() and roots()==after)
    check('unchanged data, site and signed channel',stash.read_bytes()==marker and original_site==site() and channel==published())
    check('test process never restarted',server.poll() is None and not Path('/run/attempted-service-change').exists())
    check('temporary approval state removed',not list(Path('/var/lib').iterdir()))
    for auth in (one,two):request('/api/leave',auth)

def main():
    # All paths below are in a new mount, PID, network and user namespace.
    assert Path('/private-joint-test').samefile(__file__) and host.resolve()==Path.cwd() and os.getuid()==0
    assert not list(host.iterdir()) and not list(keys.iterdir()) and sha(file)==digest
    os.umask(0o022)
    shutil.copytree(source/'public',public)
    shutil.copy2(source/'Linux/veynelo-server',host/'veynelo-server')
    run(publisher,'keygen',secret,trusted)
    secret.chmod(0o600)
    if seed.exists():
        review=json.loads((source/'NativeReview.json').read_bytes())
        check('both client digests match 17.0.41 NativeReview.json',
              review['previousClients'][previous]==sha(seed) and
              review['clientSha256']==sha(source/'Windows/VEYNELO.exe'))
        publish(previous,seed)
    else:
        publish(version,source/'Windows/VEYNELO.exe')
    env={'HOST':'127.0.0.1','PORT':'19820','BUILTIN_STUN':'0','BUILTIN_TURN':'0','HOME':'/tmp','PATH':'/usr/bin:/bin'}
    with subprocess.Popen([host/'veynelo-server'],cwd=host,env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL) as service:
        Path('/run/test.pid').write_text(str(service.pid))
        try:exercise(service)
        finally:service.terminate()
    print(json.dumps(report))
if __name__=='__main__':main()

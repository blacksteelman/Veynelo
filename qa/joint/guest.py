"""Only the ephemeral guest image assembled by qa/joint_guest.py runs this.
It contains a private signing channel generated in RAM, never host credentials.
"""
import hashlib,json,secrets,os,time,subprocess,urllib.request,sys
from pathlib import Path

def read(path):
    with urllib.request.urlopen('http://127.0.0.1:19820'+path,timeout=6) as response:
        return response.read()
def call(*args):
    return subprocess.run(args,check=True,timeout=150,capture_output=True)
def pid():
    return int(call('systemctl','show','veynelo17.service','-p','MainPID','--value').stdout)
def hash_file(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()
def run():
    assert sys.flags.isolated and Path('/proc/1/comm').read_text().strip()=='systemd'
    assert 'veynelo.qa=ram-only' in Path('/proc/cmdline').read_text() and Path('/etc/qa-guest').read_text()=='test'
    interactive=Path('/etc/qa-bridge').is_file()
    interfaces=lambda:sorted(k.name for k in Path('/sys/class/net').iterdir())
    assert interfaces()==['lo']
    if interactive:
        for mod in ('failover','net_failover','virtio_net'):
            call('insmod',f'/opt/modules/{mod}.ko')
        assert interfaces()==['eth0','lo']
        call('ip','link','set','eth0','up')
        call('ip','addr','add','10.0.2.15/24','dev','eth0')
        assert not call('ip','route','show','default').stdout.strip()
        def meet(label):
            import select
            with Path('/dev/ttyS0').open('rb',buffering=0) as tty:
                print('QA_WAIT '+label,flush=True)
                assert select.select([tty],[],[],160)[0]
                assert tty.readline(12).strip()==b'GO'
    else:
        def meet(label):pass
    print('GUEST systemd ready',flush=True)
    server=Path('/opt/voice')
    public=server/'public'
    hot=Path('/opt/deploy/next.sh')
    key=Path('/etc/veynelo/update-signing.pk8')
    trusted=key.with_name('update-public-key.txt')
    publisher=Path('/opt/seeds/publish_update_linux')
    exe=Path('/opt/seeds/VEYNELO.exe')
    version='17.0.41'
    checksum=Path('/etc/qa-sha').read_text().strip()
    assert hash_file(hot)==checksum and not key.exists() and not trusted.exists()
    report=dict(sha256=checksum,systemd=call('systemctl','--version').stdout.decode().splitlines()[0],
        kernel=os.uname().release,account='veynelo',network=interfaces(),modes=[])
    call('ip','link','set','lo','up')
    call(publisher,'keygen',key,trusted)
    key.chmod(0o600)
    for node in [Path('/'),Path('/etc'),key.parent,key,trusted]:
        info=node.lstat()
        print('GUEST protected path',node.name,info.st_uid,oct(info.st_mode&0o777),info.st_nlink,flush=True)
    call(publisher,'publish',key,version,exe,server/'updates','Loopback only')
    channel=server/'updates/v17/latest.json'
    artifact=server/'updates/v17'/version/'VEYNELO.exe'
    # Readable by the guest service. No access to /etc/veynelo is needed.
    for p in (server/'updates').rglob('*'):p.chmod(0o755 if p.is_dir() else 0o644)
    (server/'updates').chmod(0o755)
    call(publisher,'verify-artifact',trusted,channel,artifact)
    os.chown(server/'data',1001,1001)
    call('systemctl','start','veynelo17.service')
    original=pid()
    assert original>1
    for _ in range(100):
        try:
            if json.loads(read('/api/ready'))['ready']:break
        except OSError:time.sleep(.1)
    assert json.loads(read('/api/ready'))['version']==version
    assert Path(f'/proc/{original}').stat().st_uid==1001
    print('GUEST live 17.0.41',flush=True)
    save=[server/'veynelo-server',artifact,channel,public/'welcome.html',public/'download.html',trusted]
    before=[hash_file(p) for p in save]
    stock=read('/')
    # The same immutable launcher runs in both fixtures.
    modes=['install','--rollback','install'] if interactive else ['--check','install','install','--rollback','install']
    for step,mode in enumerate(modes):
        meet(str(step))
        command=['/bin/bash',hot,checksum]
        if mode!='install':command.append(mode)
        t=time.monotonic()
        result=call(*command)
        elapsed=round((time.monotonic()-t)*1000)
        current=read('/')
        if mode in ('--check','--rollback'):
            assert current==stock
        else:
            assert current!=stock and b'vnext-' in current
            assert current==read('/room/table') and b'vnext-' in read('/sw.js')
            entries=json.loads(read('/assets-v17.json'))
            assert len(entries)>70
            assert 'Круг'.encode() in read(next(url for url in entries if url.endswith('/app.js?v=17.0.41')))
        assert pid()==original and [hash_file(p) for p in save]==before
        report['modes'].append({'mode':mode,'exit':result.returncode,'wallMs':elapsed,
              'ui':'original' if current==stock else 'next'})
        print('GUEST verified',mode,elapsed,flush=True)
    meet('done')
    call(publisher,'verify-artifact',trusted,channel,artifact)
    report.update(pidUnchanged=True,siteUnchanged=True,artifactUnchanged=True,signatureVerified=True,
                  serverSHA256=before[0],clientSHA256=before[1])
    print('VEYNELO_GUEST_RESULT='+json.dumps(report,separators=(',',':')),flush=True)
if __name__=='__main__':
    try:run()
    except subprocess.CalledProcessError as problem:
        print('GUEST rejected',problem.returncode,str(problem.stderr.decode(errors='ignore')[-700:]),flush=True)
        sys.exit(1)

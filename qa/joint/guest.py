"""Only disposable VMs from qa/joint_guest.py or qa/joint_ubuntu.py run this.
It contains a private signing channel generated in RAM, never host credentials.
"""
import hashlib,json,os,re,time,subprocess,urllib.request,sys
from pathlib import Path

def read(path):
    with urllib.request.urlopen('http://127.0.0.1:19820'+path,timeout=6) as response:
        return response.read()
def call(*args):
    return subprocess.run(args,check=True,timeout=150,capture_output=True)
def pid():
    return int(call('systemctl','show','veynelo17.service','-p','MainPID','--value').stdout)
def instance():
    value=call('systemctl','show','veynelo17.service','-p','InvocationID','--value').stdout.strip()
    assert re.fullmatch(rb'[a-f0-9]{32}',value)
    return value
def operator_command(checksum,mode='install'):
    # Only a fixed filename and a validated hex literal may enter this shell.
    assert re.fullmatch(r'[a-f0-9]{64}',checksum)
    assert mode in ('install','--check','--rollback')
    line=(f'F=VEYNELO-17.0.41-NEXT.1.sh && H={checksum} && '
          r"""printf '%s  %s\n' "$H" "$F" | sha256sum -c - && bash "./$F" "$H" """.rstrip())
    return line if mode=='install' else line+' '+mode
def hash_file(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()
def run():
    assert sys.flags.isolated and __debug__ and os.geteuid()==0 and Path('/proc/1/comm').read_text().strip()=='systemd'
    marker=Path('/etc/qa-guest').read_text()
    ubuntu=marker=='ubuntu-qemu-26-test'
    if ubuntu:
        assert Path('/sys/class/dmi/id/product_name').read_text().strip()=='VEYNELO-QA-NOCLOUD'
        assert os.uname().machine=='x86_64'
        assert 'VERSION_ID="26.04"' in Path('/etc/os-release').read_text()
        assert call('systemd-detect-virt','--vm').stdout.strip()==b'qemu'
    else:
        assert 'veynelo.qa=ram-only' in Path('/proc/cmdline').read_text() and marker=='test'
    interactive=Path('/etc/qa-bridge').is_file()
    interfaces=lambda:sorted(k.name for k in Path('/sys/class/net').iterdir())
    assert interfaces()==['lo']
    if interactive:
        for mod in ('failover','net_failover','virtio_net'):
            call('insmod',f'/opt/modules/{mod}.ko')
        assert interfaces()==['eth0','lo']
        call('ip','link','set','eth0','up')
        call('ip','addr','add','10.0.2.15/24','dev','eth0')
        assert not call('ip','route','show','default').stdout.strip(), 'IPv4 route before tests'
        assert not call('ip','-6','route','show','default').stdout.strip(), 'IPv6 route before tests'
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
    hot=Path('/opt/deploy/VEYNELO-17.0.41-NEXT.1.sh')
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
    if ubuntu:
        version_line=lambda *args:call(*args).stdout.decode().splitlines()[0]
        report.update(os=version_line('lsb_release','-ds') if Path('/usr/bin/lsb_release').exists()
                      else dict(line.split('=',1) for line in Path('/etc/os-release').read_text().splitlines()
                                if '=' in line)['PRETTY_NAME'].strip('"'),
                      sha256sum=version_line('sha256sum','--version'),bash=version_line('bash','--version'),
                      python=sys.version.split()[0],openssl=version_line('openssl','version'),
                      sudo=version_line('sudo','--version'),architecture=os.uname().machine)
        print('Ubuntu guest',report['os'],report['openssl'],report['sha256sum'],report['python'],flush=True)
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
    initial=instance()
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
    # A mismatched copy must fail in sha256sum before Bash opens the installer.
    wrong=('0' if checksum[0]!='0' else '1')+checksum[1:]
    rejected=subprocess.run(['/bin/bash','-xc',operator_command(wrong)],
        cwd=hot.parent,capture_output=True,timeout=60)
    assert rejected.returncode==1 and hot.name.encode()+b': FAILED' in rejected.stdout
    assert b'+ sha256sum -c -' in rejected.stderr and b'+ bash ' not in rejected.stderr
    assert stock==read('/') and pid()==original and instance()==initial
    assert [hash_file(p) for p in save]==before
    report.update(installCommand=operator_command(checksum),badHashStoppedBeforeBash=True,uid=os.geteuid())
    # The same immutable launcher runs in both fixtures.
    modes=['install','--rollback','install'] if interactive else ['--check','install','install','--rollback','install']
    for step,mode in enumerate(modes):
        meet(str(step))
        t=time.monotonic()
        result=subprocess.run(['/bin/bash','-c',operator_command(checksum,mode)],
            cwd=hot.parent,check=True,timeout=150,capture_output=True)
        assert result.stdout.splitlines()[0]==hot.name.encode()+b': OK'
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
        assert pid()==original and instance()==initial and [hash_file(p) for p in save]==before
        report['modes'].append({'mode':mode,'exit':result.returncode,'wallMs':elapsed,
              'checkedBeforeExecution':True,'ui':'original' if current==stock else 'next'})
        print('GUEST verified',mode,elapsed,flush=True)
    if ubuntu:
        # Test the exact alternative for a normal cloud administrator under
        # their original NOPASSWD sudo policy. The fixture never changes it.
        assert call('id','-u','ubuntu').stdout.strip()!=b'0'
        user_cmd=operator_command(checksum).replace('&& bash ', '&& sudo bash ')
        def as_admin(flags):
            return subprocess.run(['runuser','-u','ubuntu','--','/bin/bash','-c',user_cmd+flags],
                                  cwd=hot.parent,check=True,timeout=150,capture_output=True)
        assert b': OK' in as_admin(' --check').stdout
        assert 'Уже установлен' in as_admin('').stdout.decode()
        assert pid()==original and instance()==initial and [hash_file(p) for p in save]==before
        report.update(sudoCheckAndRepeat=True,sudoCommand=user_cmd)
    meet('done')
    call(publisher,'verify-artifact',trusted,channel,artifact)
    assert not call('ip','route','show','default').stdout.strip(), 'IPv4 route after tests'
    assert not call('ip','-6','route','show','default').stdout.strip(), 'IPv6 route after tests'
    report.update(pidUnchanged=True,invocationUnchanged=True,noDefaultRoute=True,
                  siteUnchanged=True,artifactUnchanged=True,signatureVerified=True,
                  serverSHA256=before[0],clientSHA256=before[1])
    print('VEYNELO_GUEST_RESULT='+json.dumps(report,separators=(',',':')),flush=True)
if __name__=='__main__':
    try:run()
    except subprocess.CalledProcessError as problem:
        print('GUEST rejected',problem.returncode,str(problem.stderr.decode(errors='ignore')[-700:]),flush=True)
        sys.exit(1)
    except Exception as problem:
        # Only exception type and locations reach the external harness. No
        # process arguments, account identifiers, response data or secrets.
        import traceback
        trace=traceback.extract_tb(problem.__traceback__)
        print('GUEST error',type(problem).__name__,[(f.name,f.lineno) for f in trace],flush=True)
        sys.exit(1)

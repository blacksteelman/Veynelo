"""Smoke the official .41 application + unmodified NEXT launcher on systemd.
Use a Debian 13 x86_64 host with Debian's QEMU, SeaBIOS and Linux cloud
kernel. No guest disk, network card, host mounts, guest agent or SSH.
"""
import argparse,gzip,hashlib,json,os,re,stat,subprocess,sys,tempfile,shutil
from pathlib import Path

HERE=Path(__file__).resolve().parent
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
class Initramfs:
    """Create a small newc archive without creating actual device nodes."""
    def __init__(self,output):self.out=output;self.offset=0;self.used=set()
    def write(self,block):
        self.out.write(block)
        self.offset+=len(block)
        if self.offset%4:
            n=4-self.offset%4
            self.out.write(bytes(n))
            self.offset+=n
    def entry(self,path,data=b'',mode=0o100644,dev=(0,0)):
        name=str(path).lstrip('/')
        if name in self.used or not name:return
        if '/' in name:self.entry(name.rsplit('/',1)[0],mode=0o040755)
        self.used.add(name)
        if isinstance(data,str):data=data.encode()
        filename=name.encode()+b'\0'
        fields=[len(self.used),mode,0,0,1,1,len(data),0,0,*dev,len(filename),0]
        self.write(b'070701'+b''.join(b'%08x'%n for n in fields)+filename)
        self.write(data)
    def executable(self,path):
        self.entry(path,Path(path).read_bytes(),0o100755)
    def library(self,path):
        name=str(path)
        # The image uses actual directories /lib and /lib64 (not usrmerge links).
        self.entry(name,Path(name).read_bytes(),0o100755)
        if name.startswith('/lib/'):self.entry('/usr'+name,Path(name).read_bytes(),0o100755)
    def close(self):
        self.entry('TRAILER!!!',mode=0)
        self.out.write(bytes(512-self.offset%512))
def image(out,package,source,*,loopback=None):
    root=Initramfs(out)
    add=root.entry
    for path in ['run','etc','sys','proc','tmp','var/tmp','var/lib','var/backups','etc/veynelo','opt/voice/data',
                 'dev','root','var/log','usr/lib/systemd/system','usr/share','run/lock']:
        add(path,mode=0o041777 if path in ('tmp','var/tmp') else 0o040755)
    add('dev/console',mode=0o020600,dev=(5,1))
    add('dev/null',mode=0o020666,dev=(1,3))
    add('sbin/init','/usr/lib/systemd/systemd',0o120777)
    add('bin','usr/bin',0o120777)
    add('usr/bin/sh','bash',0o120777)
    add('usr/bin/python3','python3.13',0o120777)
    add('etc/passwd','root:x:0:0:root:/root:/bin/bash\nveynelo:x:1001:1001:lab:/opt/voice:/bin/false\nnobody:x:65534:65534:nobody:/nonexistent:/bin/false\n')
    add('etc/group','root:x:0:\nveynelo:x:1001:\nnogroup:x:65534:\n')
    add('etc/nsswitch.conf','passwd: files\ngroup: files\nhosts: files\n')
    add('etc/hosts','127.0.0.1 localhost\n::1 localhost\n')
    add('etc/hostname','veynelo-lab\n')
    add('etc/machine-id','')
    add('etc/qa-guest','test')
    add('etc/qa-sha',sha(package))
    add('usr/lib/os-release',Path('/usr/lib/os-release').read_bytes())
    programs=['/usr/bin/'+f for f in ('bash','env','mkdir','mount','python3.13','ip','openssl','systemctl','chmod','sleep','uname','sha256sum')]
    programs+=['/usr/lib/systemd/systemd'+suffix for suffix in ('','-executor','-shutdown')]
    if loopback:
        # In the interactive harness only, use the corresponding Debian
        # kernel modules and kmod, with no guest route to the Internet.
        import lzma
        kmod,modules,relay=loopback
        add('usr/bin/kmod',kmod.read_bytes(),0o100755)
        add('usr/bin/insmod','kmod',0o120777)
        add('etc/qa-bridge','playwright')
        for mod in ('failover','net_failover','virtio_net'):
            path,=modules.rglob(mod+'.ko.xz')
            add('opt/modules/'+mod+'.ko',lzma.decompress(path.read_bytes()))
    for program in programs:root.executable(program)
    libraries=[]
    for path in Path('/usr/lib/python3.13').rglob('*'):
        if path.is_symlink() or not path.is_file() or path.suffix not in ('.py','.so'):continue
        add(path,path.read_bytes())
        if path.suffix=='.so':libraries.append(str(path))
    clean_env={'PATH':'/usr/bin:/bin','LANG':'C'}
    result=subprocess.check_output(['ldd',*programs,*libraries],env=clean_env,text=True)
    for dependency in sorted(set(re.findall(r'(?:=>\s*|^\s+)(/[^ \n]+) \(',result,re.M))):
        root.library(dependency)
    add('opt/deploy/VEYNELO-17.0.41-NEXT.1.sh',package.read_bytes())
    add('opt/voice/veynelo-server',(source/'Linux/veynelo-server').read_bytes(),0o100755)
    add('opt/seeds/publish_update_linux',(source/'Linux/publish_update_linux').read_bytes(),0o100755)
    add('opt/seeds/VEYNELO.exe',(source/'Windows/VEYNELO.exe').read_bytes())
    for path in sorted((source/'public').rglob('*')):
        if path.is_file():
            if path.is_symlink():raise ValueError('No links in fixture')
            add('opt/voice/'+path.relative_to(source).as_posix(),path.read_bytes())
    add('guest.py',(HERE/'joint/guest.py').read_bytes())
    add('init',"""#!/bin/bash
set -e
export PATH=/usr/bin:/bin
# Linux creates the temporary initramfs root as writable for everyone.
# Apply the Debian root policy before PID 1 or the test service starts.
chmod 0755 /
mount -t proc proc /proc
mount -t sysfs sysfs /sys
mount -t devtmpfs devtmpfs /dev
mount -t tmpfs tmpfs /run
mkdir -p /run/lock
exec /usr/lib/systemd/systemd --system --unit=joint.service --show-status=yes --log-target=console --log-level=notice
""",0o100755)
    bind='127.0.0.1'
    extra=''
    if loopback:
        bind='0.0.0.0'
        extra=f'Environment="TURN_URLS=turn:127.0.0.1:{relay.port_turn}?transport=tcp" "TURN_SECRET={relay.secret}"'
    add('etc/systemd/system/veynelo17.service',f"""[Unit]
Description=Original VEYNELO 17
DefaultDependencies=no
[Service]
User=veynelo
Group=veynelo
WorkingDirectory=/opt/voice
Environment=HOST={bind} PORT=19820 BUILTIN_STUN=0 BUILTIN_TURN=0
{extra}
ExecStart=/opt/voice/veynelo-server
NoNewPrivileges=true
StandardOutput=null
StandardError=tty
""")
    add('etc/systemd/system/joint.service',"""[Unit]
Description=One-file VEYNELO release checks
DefaultDependencies=no
[Service]
Type=oneshot
ExecStart=/bin/bash /run-qa
StandardOutput=tty
StandardError=tty
TimeoutStartSec=12min
""")
    add('run-qa',"""#!/bin/bash
set -u
echo 'GUEST booted'
/usr/bin/python3 -I -B /guest.py
echo "GUEST_EXIT=$?"
/usr/bin/systemctl --force --force poweroff
""")
    root.close()
def main():
    p=argparse.ArgumentParser(description=__doc__)
    for arg in ('package','original','out'):p.add_argument(arg,type=Path)
    p.add_argument('--kernel',type=Path,required=True)
    p.add_argument('--bios',type=Path,required=True)
    p.add_argument('--firmware',type=Path,required=True)
    p.add_argument('--qemu',type=Path,required=True)
    opt=p.parse_args()
    if not __debug__ or opt.out.exists():p.error('Use a new report and enable checks')
    if sha(opt.original/'Linux/veynelo-server')!='7d11225107a8b74d47e85cdaea2a5482abd52b495b1857e9a352b5e3564e6f90':
        raise ValueError('Original .41 server required')
    with tempfile.TemporaryDirectory() as folder:
        initrd=Path(folder)/'guest.cpio.gz'
        with gzip.GzipFile(filename=str(initrd),mode='wb',mtime=0,compresslevel=1) as stream:
            image(stream,opt.package,opt.original)
        print('Booting RAM-only guest',initrd.stat().st_size,flush=True)
        command=[str(opt.qemu),'-machine','pc,accel=tcg','-cpu','max','-smp','2','-m','2048','-nic','none',
           '-nodefaults','-serial','stdio','-display','none','-monitor','none','-no-reboot',
           '-L',str(opt.firmware),'-bios',str(opt.bios),'-kernel',str(opt.kernel),'-initrd',str(initrd),
           '-append','console=ttyS0,115200 rdinit=/init panic=-1 loglevel=4 veynelo.qa=ram-only']
        record=None
        with subprocess.Popen(command,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,
                              errors='replace',cwd=folder) as guest:
            for raw in guest.stdout:
                line=raw.strip()
                print(line[:380],flush=True)
                if 'VEYNELO_GUEST_RESULT=' in line:
                    record=json.loads(line.split('VEYNELO_GUEST_RESULT=',1)[1])
            if guest.wait()!=0:raise SystemExit('Guest did not shut down cleanly')
        if not record or record['sha256']!=sha(opt.package):raise SystemExit('No valid guest result')
        record.update(kernelSHA256=sha(opt.kernel),biosSHA256=sha(opt.bios),qemuSHA256=sha(opt.qemu))
        opt.out.write_text(json.dumps(record,indent=2)+'\n')
if __name__=='__main__':main()

"""Ubuntu 26.04 amd64 cloud images. Offline NoCloud, no host directories,
no network card and a disposable QEMU snapshot. Run only on the pinned images.
"""
import argparse, hashlib, json, os, shutil, subprocess, tempfile
from pathlib import Path
from joint_guest import HERE, sha

IDS={'server':'3deac6366b7ab3a2f0c60e96292362ec707ea245c8a5d3cbdff02f5afaa6f1c0',
     'minimal':'6276f470cea9c21de7398fddc0bc4fece670cded8b054792a797e5f80586fd2b'}

PREPARE="""#!/bin/bash
set -Eeuo pipefail
export LC_ALL=C.UTF-8
exec > /dev/ttyS0 2>&1
echo 'UBUNTU-QA start'
trap 'echo "UBUNTU-QA exit $?"; systemctl --force --no-block poweroff' EXIT
[[ "$(cat /sys/class/dmi/id/product_name)" == VEYNELO-QA-NOCLOUD ]]
[[ "$(systemd-detect-virt --vm)" == qemu ]]
[[ "$(ls /sys/class/net/)" == lo ]]
[[ ! -e /opt/voice && ! -e /etc/veynelo && ! -e /etc/qa-guest ]]
mkdir /mnt/veynelo-test
mount -t iso9660 -o ro,nosuid,nodev,noexec /dev/sr0 /mnt/veynelo-test
src=/mnt/veynelo-test
groupadd -g 1001 veynelo
useradd -g 1001 -u 1001 -M -d /opt/voice -s /usr/sbin/nologin veynelo
install -d -m 0755 /etc/veynelo /opt/voice/data /opt/seeds /opt/deploy /var/backups
install -m 0755 "$src/veynelo-server" /opt/voice/
install -m 0755 "$src/publish_update_linux" /opt/seeds/
install -m 0644 "$src/VEYNELO.exe" /opt/seeds/
install -m 0644 "$src/VEYNELO-17.0.41-NEXT.1.sh" /opt/deploy/
cp -R "$src/public" /opt/voice/
chmod -R u=rwX,go=rX /opt/voice/public
install -m 0644 "$src/unit" /etc/systemd/system/veynelo17.service
install -m 0600 "$src/qa-sha" /etc/qa-sha
printf '%s' 'ubuntu-qemu-26-test' > /etc/qa-guest
systemctl daemon-reload
/usr/bin/python3 -I -B "$src/guest.py"
"""
UNIT="""[Unit]
Description=Original VEYNELO 17 under Ubuntu
After=network.target
[Service]
User=veynelo
Group=veynelo
WorkingDirectory=/opt/voice
Environment=HOST=127.0.0.1 PORT=19820 BUILTIN_STUN=0 BUILTIN_TURN=0
ExecStart=/opt/voice/veynelo-server
NoNewPrivileges=true
"""
def file_id(path):
    with path.open('rb') as handle:return hashlib.file_digest(handle,'sha256').hexdigest()

def run():
    parser=argparse.ArgumentParser(description=__doc__)
    for arg in ('package','original','out'):parser.add_argument(arg,type=Path)
    for arg in ('image','bios','firmware','qemu','genisoimage'):parser.add_argument('--'+arg,type=Path,required=True)
    a=parser.parse_args()
    meta=json.loads((HERE/'evidence/joint-identity.json').read_text())
    if not __debug__ or a.out.exists() or sha(a.package)!=meta['sha256']:raise ValueError('Use verified release and fresh result')
    imgid=file_id(a.image)
    if imgid not in IDS.values():raise ValueError('Unexpected Ubuntu cloud image')
    kind=next(k for k,v in IDS.items() if v==imgid)
    for f,d in meta['unchangedNative'].items():assert sha(a.original/f)==d
    with tempfile.TemporaryDirectory(prefix='veynelo-ubuntu-') as tmp:
        tmp=Path(tmp)
        seed=tmp/'seed'
        seed.mkdir()
        (seed/'meta-data').write_text('instance-id: ve-26-local\nlocal-hostname: voice-test\n')
        (seed/'network-config').write_text('version: 2\nethernets: {}\n')
        (seed/'user-data').write_text(PREPARE)
        (seed/'unit').write_text(UNIT)
        (seed/'qa-sha').write_text(meta['sha256'])
        for f in ('Linux/veynelo-server','Linux/publish_update_linux','Windows/VEYNELO.exe'):
            shutil.copyfile(a.original/f,seed/Path(f).name)
        shutil.copyfile(a.package,seed/meta['file'])
        shutil.copyfile(HERE/'joint/guest.py',seed/'guest.py')
        shutil.copytree(a.original/'public',seed/'public')
        iso=tmp/'cidata.iso'
        subprocess.run([a.genisoimage,'-quiet','-o',iso,'-V','cidata','-R','-J',seed],check=True)
        cmd=[a.qemu.resolve(),'-machine','pc,accel=tcg','-cpu','max','-smp','2','-m','2304',
             '-smbios','type=1,product=VEYNELO-QA-NOCLOUD,serial=ds=nocloud',
             '-nodefaults','-serial','stdio','-monitor','none','-display','none','-nic','none',
             '-no-reboot','-L',a.firmware.resolve(),'-bios',a.bios.resolve(),
             '-drive','file='+str(a.image.resolve())+',format=qcow2,if=virtio,snapshot=on',
             '-drive','file='+str(iso)+',format=raw,if=ide,index=2,media=cdrom,readonly=on']
        print('Booting',kind,'NoCloud snapshot',imgid,flush=True)
        record=None
        started=False
        with subprocess.Popen(cmd,cwd=tmp,env=dict(os.environ,TMPDIR=str(tmp)),
                               stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,errors='replace') as p:
            for line in p.stdout:
                if 'UBUNTU-QA start' in line:started=True
                if 'VEYNELO_GUEST_RESULT=' in line:
                    record=json.loads(line.split('VEYNELO_GUEST_RESULT=',1)[1])
                    print('Received result',flush=True)
                elif started or any(s in line.lower() for s in ['ubuntu','kernel panic','error','failed','cloud-init','qemu-system','no bootable']):
                    print(line.rstrip()[:240],flush=True)
            assert p.wait()==0
        assert started and record and record['sha256']==meta['sha256'] and record['sudoCheckAndRepeat']
        assert record['signatureVerified'] and record['invocationUnchanged'] and record['network']==['lo']
        assert file_id(a.image)==imgid
        record.update(imageSHA256=imgid,image=a.image.name,variant=kind,isolatedSnapshot=True,
                      biosSHA256=sha(a.bios),qemuSHA256=sha(a.qemu),imageUnmodified=True)
        a.out.write_text(json.dumps(record,indent=2)+'\n')
        print('PASS',kind,flush=True)
if __name__=='__main__':run()

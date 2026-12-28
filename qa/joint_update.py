"""Run an unmodified .sh against a real .41 process, disposable V17 channel
and isolated /etc, /run and /var. No sudo, host services, keys or network.
Requires unprivileged user namespaces, bubblewrap and system Python >=3.9.
"""
import argparse, hashlib, json, subprocess, tempfile
from pathlib import Path
from fixture import HERE
from check_suite import digest

def run(package,baseline,fast=False):
    for needed in ['Linux/veynelo-server','Linux/publish_update_linux','Windows/VEYNELO.exe','public/index.html']:
        if not (baseline/needed).is_file():raise ValueError('Expected supplied native .41 bundle')
    if digest(baseline/'Linux/veynelo-server')!='7d11225107a8b74d47e85cdaea2a5482abd52b495b1857e9a352b5e3564e6f90':
        raise ValueError('Unexpected local fixture')
    commands=['bwrap','--unshare-user','--uid','0','--gid','0','--unshare-pid','--unshare-net',
        '--unshare-ipc','--unshare-uts','--new-session','--die-with-parent','--clearenv',
        '--ro-bind','/usr','/usr','--symlink','usr/bin','/bin','--symlink','usr/lib','/lib',
        '--symlink','usr/lib64','/lib64','--tmpfs','/tmp','--proc','/proc','--dev','/dev',
        '--dir','/var/lib','--dir','/var/backups','--dir','/run/lock','--dir','/etc/veynelo',
        '--dir','/opt/voice','--ro-bind',str(baseline),'/source',
        '--ro-bind',str(package),'/file with spaces.sh',
        '--ro-bind',str(HERE/'qa/joint/service.py'),'/usr/bin/systemctl',
        '--ro-bind',str(HERE/'qa/joint/inside.py'),'/private-joint-test',
        '--setenv','PATH','/usr/bin:/bin','--setenv','LANG','C.UTF-8','--setenv','HOME','/tmp',
        '--chdir','/opt/voice','/usr/bin/python3','-I','-B','/private-joint-test',digest(package)]
    if fast:commands.append('--fast')
    out=subprocess.run(commands,check=True,stdout=subprocess.PIPE,timeout=310)
    result=json.loads(out.stdout)
    if result['sha256']!=digest(package):raise ValueError('File changed during test')
    return result
def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('package',type=Path)
    parser.add_argument('baseline',type=Path)
    parser.add_argument('out',type=Path)
    parser.add_argument('--fast',action='store_true')
    args=parser.parse_args()
    if not __debug__ or args.out.exists():parser.error('Use fresh report and enable checks')
    report=run(args.package.resolve(),args.baseline.resolve(),args.fast)
    args.out.write_text(json.dumps(report,indent=2)+'\n')
    print(len(report['checks']),'checks',report['sha256'])
if __name__=='__main__':main()

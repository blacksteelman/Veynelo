"""Run an unmodified .sh against a real .41 process, disposable V17 channel
and isolated /etc, /run and /var. No sudo, host services, keys or network.
Requires unprivileged user namespaces, bubblewrap and system Python >=3.9.
"""
import argparse, json, subprocess
from pathlib import Path
from fixture import HERE
from check_suite import digest

def run(package,baseline,fast=False,previous_client=None):
    for needed in ['Linux/veynelo-server','Linux/publish_update_linux','Windows/VEYNELO.exe','public/index.html']:
        if not (baseline/needed).is_file():raise ValueError('Expected supplied native .41 bundle')
    if digest(baseline/'Linux/veynelo-server')!='7d11225107a8b74d47e85cdaea2a5482abd52b495b1857e9a352b5e3564e6f90':
        raise ValueError('Unexpected local fixture')
    if digest(baseline/'Linux/publish_update_linux')!='52667a5c63a4c2b040a7e8d48b6a4f3638dd14fe59f51352996773644aeb731d':
        raise ValueError('Unexpected test publisher')
    bindings=[]
    if previous_client:
        review=baseline/'NativeReview.json'
        if digest(review)!='e89cb57b94c88eebfb7a717c033b81d88f92f5c42117710107ef9dadf93b7aaa':
            raise ValueError('Expected NativeReview.json from the supplied single-file 17.0.41')
        client=previous_client.resolve(strict=True)
        if not client.is_file() or digest(client)!=json.loads(review.read_bytes())['previousClients']['17.0.39']:
            raise ValueError('Expected reviewed 17.0.39 client')
        bindings=['--ro-bind',str(client),'/seed-39/VEYNELO.exe']
    commands=['bwrap','--unshare-user','--uid','0','--gid','0','--unshare-pid','--unshare-net',
        '--unshare-ipc','--unshare-uts','--new-session','--die-with-parent','--clearenv',
        '--ro-bind','/usr','/usr','--symlink','usr/bin','/bin','--symlink','usr/lib','/lib',
        '--symlink','usr/lib64','/lib64','--tmpfs','/tmp','--proc','/proc','--dev','/dev',
        '--dir','/var/lib','--dir','/var/backups','--dir','/run/lock','--dir','/etc/veynelo',
        '--dir','/opt/voice','--ro-bind',str(baseline),'/source',*bindings,
        '--ro-bind',str(package),'/file with spaces.sh',
        '--ro-bind',str(HERE/'qa/joint/service.py'),'/usr/bin/systemctl',
        '--ro-bind',str(HERE/'qa/joint/inside.py'),'/private-joint-test',
        '--setenv','PATH','/usr/bin:/bin','--setenv','LANG','C.UTF-8','--setenv','HOME','/tmp',
        '--chdir','/opt/voice','/usr/bin/python3','-I','-B','/private-joint-test',digest(package)]
    if fast:commands.append('--fast')
    out=subprocess.run(commands,check=True,stdout=subprocess.PIPE,timeout=310)
    result=json.loads(out.stdout)
    if result['sha256']!=digest(package):raise ValueError('File changed during test')
    if previous_client and result['previousClient']['sha256']!=digest(client):
        raise ValueError('Previous client changed during test')
    return result
def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('package',type=Path)
    parser.add_argument('baseline',type=Path)
    parser.add_argument('out',type=Path)
    parser.add_argument('--fast',action='store_true')
    parser.add_argument('--previous-client',type=Path,help='Start the disposable signed channel with the reviewed 17.0.39 EXE')
    args=parser.parse_args()
    if not __debug__ or args.out.exists():parser.error('Use fresh report and enable checks')
    report=run(args.package.resolve(),args.baseline.resolve(),args.fast,args.previous_client)
    args.out.write_text(json.dumps(report,indent=2)+'\n')
    print(len(report['checks']),'checks',report['sha256'])
if __name__=='__main__':main()

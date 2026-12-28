#!/usr/bin/python3 -I
"""Read-only adapter mounted only in qa/joint_update.py's private root."""
import sys,os
from pathlib import Path
assert Path('/private-joint-test').is_file()
property_name = sys.argv[4] if len(sys.argv)==6 else None
if sys.argv[1:]!=['show','veynelo17.service','-p',property_name,'--value'] or property_name not in ('MainPID','ActiveState'):
    Path('/run/attempted-service-change').touch()
    sys.exit(73)
pid=int(Path('/run/test.pid').read_text())
os.kill(pid,0)
# Fail exactly one health read at a real switch boundary, only in this
# private fixture. Never modify the package, binaries or running process.
fault=Path('/run/qa-service-fault')
if property_name=='ActiveState' and fault.is_file():
    stage=fault.read_text().strip()
    folder=Path('/opt/voice/public')
    active=b'vnext-' in (folder/'index.html').read_bytes()
    worker=b'vnext-' in (folder/'sw.js').read_bytes()
    if ((stage=='before-worker' and active and not worker) or
        (stage=='after-worker' and active and worker) or
        (stage=='restoring' and not active and worker)):
        fault.unlink()
        print('inactive')
        sys.exit(0)
print(pid if property_name=='MainPID' else 'active')

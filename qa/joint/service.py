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
print(pid if property_name=='MainPID' else 'active')

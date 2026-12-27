"""Exploratory variants ONLY. Used by qa/tab_capture.py, service workers blocked.

Same control, different emergency ladders. Not production logic. All variants
use a locally exported immutable checkpoint. Run from a checkout with Git history.
"""
from pathlib import Path
from shutil import copytree
import subprocess,tarfile,argparse

BASE='0953f336e5593a9e854e26060bf81ee52c95affa'
parser=argparse.ArgumentParser()
parser.add_argument('folder',type=Path,help='New empty local directory outside the application')
opts=parser.parse_args()
lab=opts.folder.resolve()
project=Path(__file__).resolve().parents[1]
if lab.is_relative_to(project/'public'):
    raise ValueError("Use a new folder outside public")
lab.mkdir(exist_ok=False,parents=True)
(lab/'prev').mkdir()
with subprocess.Popen(['git','archive',BASE+':public'],stdout=subprocess.PIPE,cwd=project) as proc:
    with tarfile.open(fileobj=proc.stdout,mode='r|') as archive:
        archive.extractall(path=lab/'prev',filter='data')
    if proc.wait():raise RuntimeError("Missing baseline")
for name,level,scale,fps in [('edge',3,'1.5','30'),('edge2',4,'2','24'),('edge3',4,'1.5','18'),
                             ('edge4',3,'1.33','24'),('edge5',3,'1.33','30'),('edge6',3,'1','18')]:
    folder=lab/name
    copytree(lab/'prev',folder)
    original=(lab/'prev/next/video-budget.js').read_text()
    raw=original.replace("  if (budget.since >= 5", """  const collapse=budget.level<LEVEL && budget.since>=5 && stats.lossPct>=15 &&
    stats.packets>25 && stats.rttMs>=235 && stats.availableKbps>0 &&
    stats.availableKbps*1000<ceilings.bitrate*.4 && sample>=.7;
  if(collapse){
    budget.level=LEVEL;
    budget.reason='loss';
    budget.burst=true;
  } else if(budget.burst&&budget.level>1&&budget.clear>=7&&budget.since>=7) {
    budget.level=1;
    budget.burst=false;
  } else if (budget.since >= 5""".replace('LEVEL',str(level)))
    raw=raw.replace("  const quality = scale[step];","  const quality = budget.burst?"+scale+":scale[step];")
    raw=raw.replace("    fps:Math.min(profile.fps","    fps:Math.min(budget.burst?"+fps+":120,profile.fps")
    raw=raw.replace("economy ? 30 : 120,fps","economy ? 30 : 120,budget.burst?"+fps+":fps")
    raw=raw.replace("profile.bitrate * Math.min(economy","profile.bitrate * Math.min(budget.burst?.135:1,economy")
    folder.joinpath('next/video-budget.js').write_text(raw)

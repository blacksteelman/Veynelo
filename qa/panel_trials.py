"""Controlled desktop chat transitions. Temporary release copies only.

These layout experiments never go to the public tree or to service workers.
Selectors and invalidations, when requested, are local traces (not shipped).
"""
from pathlib import Path
import argparse,base64,hashlib,json,shutil,tempfile
from against_build import validate
from pacing import run
from style_trace import summarize

AREA="""@layer vn-access {
 @media (min-width:1340px) {
  html body #app .room-shell:not(.chat-panel-open) #workspaceChat,
  html body #app .room-shell.chat-panel-open #vnMix[hidden] {
   display:flex!important;visibility:hidden!important;pointer-events:none!important;
   content-visibility:hidden!important;overflow:clip!important
  }
 }
}"""
LAYOUT="""@layer vn-access {
 @media (min-width:1340px) {
   #app .room-shell :is(#workspaceChat,#vnMix,#workspaceChannels,.room-app) {
     contain:layout style!important
   }
 }
}"""
CASES=['control','width','skip','fixed','boundary']
def sri(data):return base64.b64encode(hashlib.sha256(data).digest()).decode()

def one(build,folder,variant,view,trace):
    copied=folder/'tree'
    shutil.copytree(build/'public',copied)
    css=copied/'next/render.css'
    if variant in ['skip','fixed','boundary']:
        # Adjust integrity for this temporary lab variant. The original
        # release and its inventory are verified independently and never edited.
        index=copied/'index.html'
        rules=LAYOUT if variant=='boundary' else AREA
        src=css.read_bytes()
        dest=src+b'\n'+rules.encode()
        text=index.read_text()
        assert text.count(sri(src))==1
        css.write_bytes(dest)
        index.write_text(text.replace(sri(src),sri(dest)))
    pref={'mixWidth':340} if variant in ['width','fixed','boundary'] else None
    metrics=run(copied,view,trace,workspace=pref,selectors=bool(trace))
    if trace:metrics['costs']=summarize(trace)
    return metrics

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('build',type=Path)
    parser.add_argument('out',type=Path)
    parser.add_argument('--variants',nargs='+',choices=CASES,default=CASES)
    parser.add_argument('--rounds',type=int,default=1)
    parser.add_argument('--view',choices=['field','grid'],default='field')
    parser.add_argument('--trace',type=Path)
    args=parser.parse_args()
    root=args.build.resolve()
    stamp=validate(root)
    if args.trace:args.trace.mkdir(exist_ok=False)
    report=dict(inventory=stamp['inventorySHA256'],samples=[])
    if args.out.exists() or not __debug__:raise ValueError('Check invocation and choose a new path')
    for i in range(args.rounds):
        variants=args.variants[i%len(args.variants):]+args.variants[:i%len(args.variants)]
        if i%2:variants=variants[::-1]
        for case in variants:
            trace=args.trace/f'{case}{i}.json' if args.trace else None
            print('BEGIN',case,i,flush=True)
            with tempfile.TemporaryDirectory() as tmp:
                data=one(root,Path(tmp),case,args.view,trace)
            print('END',case,i,data['call']['cpu'],data['clickToNextRafMs'],data['frames'],flush=True)
            report['samples'].append(dict(variant=case,run=i,trace=bool(trace),data=data))
            args.out.write_text(json.dumps(report,indent=2)+'\n')
    assert validate(root)==stamp

if __name__=='__main__':main()

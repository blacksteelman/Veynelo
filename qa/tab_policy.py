"""Run change-isolated screen-sound trials on a pinned UI tree.

Usage: python3 qa/tab_policy.py out --rounds 3 [--quick] [--include-old]
Takes a fresh directory and two git archives. Does not write public/.
"""
import argparse
import hashlib
import io
import json
from pathlib import Path
import subprocess
import sys
import tarfile
import tempfile

from fixture import HERE, BASELINE_17
from tab_capture import launch, run, Impaired

REFERENCE='3be7848493f51e2a08f0cd88d512ef5c3b50be67'
ORIGINAL=BASELINE_17
LOW="""      if (link.screenAudioSender) {
        const program=link.screenAudioSender;
        if (program.track!==audio) await program.replaceTrack(audio);
        if (audio) {
          const cap=link.videoBudget?.emergency?64_000:128_000;
          try {
            const parameters=program.getParameters();
            const encoding=parameters.encodings?.[0];
            if (encoding && encoding.maxBitrate!==cap) {
              encoding.maxBitrate=cap;
              await program.setParameters(parameters);
            }
          } catch {} // keep the negotiated parameters
        }
      }
"""


def prepare(root,variant):
    v=ORIGINAL if variant=='old' else REFERENCE
    archive=subprocess.check_output(['git','archive',v,'public'],cwd=HERE)
    with tarfile.open(fileobj=io.BytesIO(archive)) as reader:
        reader.extractall(root,filter='data')
    public=root/'public'
    technique=variant
    if variant in ('rapid','paced','sample','mid','high'):variant='combined'
    if variant in ('track','both','combined','ceiling'):
        module=public/'collaboration.js'
        script=module.read_text()
        start=script.index('      if (link.screenAudioSender && link.screenAudioSender.track!==audio) {')
        stop=script.index('      link.previewOnly=',start)
        cap={'mid':'80_000','high':'96_000'}.get(technique,'64_000')
        module.write_text(script[:start]+LOW.replace('64_000',cap)+script[stop:])
    if variant in ('picture','both'):
        module=public/'next/video-budget.js'
        script=module.read_text()
        assert script.count("='medium';")==2
        module.write_text(script.replace("='medium';","='low';"))
    if variant in ('raster','combined','ceiling'):
        module=public/'next/video-budget.js'
        script=module.read_text()
        # Same multi-signal emergency, but assume less video capacity in
        # a bundle with an active program track. Single-variable trials.
        if variant=='ceiling':
            old='*75000,675000,3600000)'
            assert script.count(old)==1
            script=script.replace(old,'*75000,675000,825000)')
        else:
            old='cap<950000?(smooth?480:540)'
            assert script.count(old)==1
            script=script.replace(old,'cap<1600000?(smooth?480:540)')
        module.write_text(script)
    if technique in ('rapid','paced'):
        module=public/'next/video-budget.js'
        code=module.read_text()
        old="""  const collapsed=!budget.emergency && budget.level<3 && budget.since>=5 && motion &&
    sample>=.7 && stats.limit!=='cpu' && stats.packets>25 && loss>=15 &&
    stats.rttMs>=235 && available>0 && available<ceilings.bitrate*.4;"""
        new="""  const spike=budget.prevAvailable>0 && available<budget.prevAvailable*.37 &&
    stats.packets>=65 && stats.kbps>stats.availableKbps*1.15 && stats.rttMs>150 &&
    budget.prevRtt>0 && stats.rttMs>budget.prevRtt+115;
  const collapsed=!budget.emergency && budget.level<3 && budget.since>=5 && motion &&
    sample>=.7 && stats.limit!=='cpu' && stats.packets>25 &&
    ((stats.rttMs>=235 && loss>=15) || spike) && available>0 && available<ceilings.bitrate*.4;
  budget.prevAvailable=available;budget.prevRtt=stats.rttMs;"""
        assert code.count(old)==1
        code=code.replace(old,new).replace('Math.round(available*1.05/75000)','Math.round(available*(spike ? .7 : 1.05)/75000)')
        module.write_text(code)
    if technique in ('sample','paced'):
        module=public/'next/video-report.js'
        code=module.read_text()
        old='schedule(document.hidden ? 4400 :'
        assert code.count(old)==1
        module.write_text(code.replace(old,"schedule(sharing && state.peers.size<=3 && !document.hidden ? 855 : document.hidden ? 4400 :"))
    return public


def one(folder,tag,variant,options):
    with tempfile.TemporaryDirectory() as tmp:
        strategy,_,codec=variant.partition('-')
        root=prepare(Path(tmp),strategy)
        options.images=HERE/'qa/fixtures/tab'
        options.program_speech=True
        options.stress=not options.moderate
        options.shots=None
        options.codec=codec or 'auto'
        with Impaired(public=root) as fixture,launch() as pair:
            data=run(fixture,*pair,options)
            if codec:assert data['steps'][0]['receiver']['codec'].upper()=='VIDEO/'+codec
        data['trial']={'policy':variant,
            'scriptSHA256':{name:hashlib.sha256((root/name).read_bytes()).hexdigest()
                for name in ['app.js','collaboration.js','next/video-budget.js'] if (root/name).exists()}}
        data['trial']['monitor']=hashlib.sha256((root/'next/video-report.js').read_bytes()).hexdigest() if strategy!='old' else None
    (folder/(tag+'.json')).write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
    ok=data['stopped'] and not data['errors'] and data['sync']['pairs']>=4
    for stage in data['steps']:
        info=stage['programAudio']
        ok=ok and info['playing'] and info['trackMatched'] and info['packets']>0 and stage['receiver']['fps']>0
    return ok


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('dest',type=Path)
    parser.add_argument('--rounds',type=int,choices=range(1,9),default=3)
    parser.add_argument('--include-old',action='store_true')
    parser.add_argument('--quick',action='store_true')
    parser.add_argument('--only',nargs='+',choices=['old','reference','picture','track','both','raster','combined','ceiling','rapid','paced','sample','mid','high',
                'reference-H264','reference-VP8','reference-VP9','reference-AV1',
                'combined-H264','combined-VP8','combined-VP9','combined-AV1'])
    parser.add_argument('--moderate',action='store_true',help='Use the 1450 kbps profile')
    options=parser.parse_args()
    plans=options.only or (['old'] if options.include_old else [])+['reference','picture','track','both']
    options.dest.mkdir(parents=True,exist_ok=False)
    rejected=[]
    for i in range(options.rounds):
        # Vary order without changing inputs or running two captures together.
        order=plans[i%len(plans):]+plans[:i%len(plans)]
        if i%2:order=order[::-1]
        for variant in order:
            tag=('base' if options.moderate else 'tight')+f'{i+1}-{variant}'
            print('BEGIN',tag,flush=True)
            try:
                ok=one(options.dest,tag,variant,options)
            except Exception as e:
                print('error',tag,type(e).__name__,flush=True)
                import traceback
                traceback.print_exc()
                ok=False
            print('END',tag,'pass' if ok else 'fail',flush=True)
            if not ok:rejected.append(tag)
    if rejected:
        print('Rejected',rejected)
        sys.exit(1)

if __name__=='__main__':
    main()

"""Record image transfers in separate, cold NEXT profiles and in the room."""
import argparse,json
from pathlib import Path
from against_build import validate
from fixture import Fixture
from local import browser,client,open_lobby,create,until

SAMPLES=[
    ('field',1440,900,1,'dark',True),
    ('grid',1440,900,1,'dark',True),
    ('field',1280,800,1.5,'light',True),
    ('grid',1280,800,1.5,'light',True),
    ('field',390,844,2,'dark',True),
    ('field',1920,1080,2,'dark',False),
    ('grid',1920,1080,2,'light',False),
]
READ=r"""()=>performance.getEntriesByType('resource').filter(r=>/\/next\/(?:preview-)?(?:orbit|grooves)-(?:day|night)\.webp$/.test(r.name))
  .map(r=>({file:r.name.slice(r.name.lastIndexOf('/')+1),bytes:r.encodedBodySize,ms:Math.round(r.duration)}))"""
def one(index,f,b,shots):
    view,width,height,dpr,theme,small=SAMPLES[index]
    prefs={'voxora-room-view':view,'voxora-performance-mode':'full','voxora-field-hint':'1',
           'voxora-design-v1':json.dumps({'surface':'glass','mode':theme})}
    p=client(b,width,height,prefs=prefs,device_scale_factor=dpr,color_scheme=theme)
    root=f.public
    try:
        open_lobby(p,f.origin)
        p.evaluate('document.fonts.ready.then(()=>true)')
        p.wait_for_selector('.vn-before-layout[data-preview="'+view+'"]')
        until(p,"()=>("+READ+")().length>0")
        p.wait_for_timeout(300)
        loads=p.evaluate(READ)
        file=('orbit' if view=='field' else 'grooves')+('-night' if theme=='dark' else '-day')+'.webp'
        expected=('preview-' if small else '')+file
        print(view,width,dpr,theme,loads,flush=True)
        assert [t['file'] for t in loads]==[expected]
        if shots:
            shots.mkdir(exist_ok=True,parents=True)
            p.screenshot(path=shots/f'preview-{view}-{width}-{dpr}.png')
        sizes={key:(root/'next'/key).stat().st_size for key in {file,expected}}
        assert sizes[expected]==loads[0]['bytes'] and sizes[expected]<=sizes[file]
        create(p,'Общий эфир','Ника')
        until(p,'view=>document.documentElement.dataset.roomView===view',arg=view)
        until(p,"s=>("+READ+")().some(r=>r.file===s)",arg=file)
        if view=='field':p.wait_for_selector('.field-self')
        else:p.wait_for_selector('.person-card')
        assert not p.faults
        return dict(view=view,width=width,height=height,ratio=dpr,theme=theme,
          launch=loads,inRoom=p.evaluate(READ),fullPlate=sizes[file],saved=sizes[file]-sizes[expected])
    finally:p.context.close()

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('build',type=Path)
    parser.add_argument('out',type=Path)
    parser.add_argument('--shots',type=Path)
    args=parser.parse_args()
    meta=validate(args.build.resolve())
    with browser(False) as engine:
        report=dict(inventory=meta['inventorySHA256'],browser=engine.version,scenes=[])
        for i in range(len(SAMPLES)):
            # The preview is an empty-server state. Do not carry the room
            # created by one iteration into the next independent visit.
            with Fixture(args.build/'public',turn=False) as fx:
                report['scenes'].append(one(i,fx,engine,args.shots))
            args.out.write_text(json.dumps(report,indent=2)+'\n')

"""Compare true, separately launched NEXT source and release screens.

No injected CSS, frozen clocks, screenshots of external sites or stub API data.
The test uses reduced motion, one known account picture and a muted microphone
on loopback. Only stationary UI regions are compared, excluding e.g. the RTT.
"""
import argparse
import hashlib
from io import BytesIO
import json
from pathlib import Path
from PIL import Image
from against_build import validate
from fixture import Fixture,HERE
from local import browser,open_lobby,until,create
from stage_clients import artist,artwork

STYLE=r"""root=>{
    const nodes=[root,...root.querySelectorAll('input,button,select,[role=slider],label,h1,h2,h3,h4')];
    const shown=e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden';
    const boxes=nodes.filter(shown).map(node=>{
      const {x,y,width,height}=node.getBoundingClientRect();
      const c=getComputedStyle(node);
      return [node.tagName,node.id,x,y,width,height,c.color,c.backgroundColor,c.fontSize,c.fontWeight,
        c.fontFamily,c.borderRadius,c.lineHeight,c.letterSpacing,c.boxShadow,c.display,c.opacity];
    });
    return {boxes,design:document.documentElement.dataset.design,mode:document.documentElement.dataset.colorScheme};
}"""

def capture(engine,source,images,mode,width,height,desktop,folder,prefix):
    with Fixture(public=source,turn=False) as fx:
        prefs={'voxora-room-view':'field','voxora-name':'Алёна',
            'voxora-design-v1':json.dumps({'surface':'glass','mode':mode,'motionMode':'disabled','motion':False})}
        page=artist(engine,images,0,width,height,prefs=prefs,reduced_motion='reduce',color_scheme=mode)
        if desktop:
            page.add_init_script("window.voxoraDesktop={desktop:true,ownFrame:true,setFrame:async()=>{}}")
        shots={}
        def watch(name,selector):
            element=page.locator(selector).first
            element.wait_for(state='visible')
            page.evaluate("""async()=>{
                await document.fonts.ready;
                await Promise.all([...document.images].filter(x=>x.loading!=='lazy')
                    .map(x=>x.decode().catch(()=>{})));
            }""")
            page.mouse.move(1,1)
            page.wait_for_timeout(370)
            key=f'{mode}-{width}{"-desktop" if desktop else ""}-{name}'
            data=element.evaluate(STYLE)
            assert data['boxes'] and data['mode']==mode and data['design']=='glass',key
            png=element.screenshot(caret='hide')
            if folder:
                folder.mkdir(parents=True,exist_ok=True)
                (folder/f'{prefix}-{key}.png').write_bytes(png)
            shots[key]=(data,png)
        try:
            open_lobby(page,fx.origin)
            watch('browse','.lobby-header-main')
            watch('preview','.vn-before-layout')
            if width>=1024:
                page.click('#lobbySettings')
                page.click('[data-settings-tab=audio]')
                watch('devices','.settings-modal-v55')
                page.click('#checkStereo')
                watch('stereo','.vn-stereo')
                page.keyboard.press('Escape')
                until(page,"()=>!document.querySelector('.vn-stereo')")
                page.click('#closeModal')
            create(page,'Вечерний эфир','Алёна')
            page.wait_for_selector('.field-self')
            if not page.locator('.field-self .is-muted').count():page.click('#mute')
            until(page,"()=>!!document.querySelector('.field-self .is-muted')")
            watch('circle','.live-field')
            assert not page.faults,page.faults
            return shots
        finally:
            page.context.close()

def check(a,b):
    meta,left=a
    other,right=b
    assert left and right
    def read(data):
        with Image.open(BytesIO(data)) as src:
            return (src.size,src.mode),src.tobytes()
    (format_a,x),(format_b,y)=map(read,(left,right))
    assert format_a==format_b and len(x)==len(y),(format_a,format_b)
    (w,h),mode=format_a
    assert mode in ('RGB','RGBA')
    over=total=high=0
    if x!=y:
        for i in range(0,len(x),len(mode)):
            distances=[abs(x[j]-y[j]) for j in range(i,i+len(mode))]
            over+=max(distances)>12
            total+=sum(distances)
            high=max(high,*distances)
    digest=lambda raw:hashlib.sha256(raw).hexdigest()
    return dict(elements=len(meta['boxes']),styleAndGeometryEqual=meta==other,pixels=w*h,
        pixelsOver12=over,meanAbsoluteError=round(total/len(x),5),
        maxChannelError=high,source=digest(left),release=digest(right))

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('build',type=Path)
    ap.add_argument('out',type=Path)
    ap.add_argument('--shots',type=Path)
    ap.add_argument('--reference',type=Path,help='Compare with a separately verified earlier NEXT build folder')
    ap.add_argument('--quick',action='store_true')
    a=ap.parse_args()
    folder=a.build.resolve()
    meta=validate(folder)
    reference=validate(a.reference.resolve()) if a.reference else None
    source=a.reference.resolve()/'public' if reference else HERE/'public'
    results={}
    states=[('dark',1440,900,False),('light',1280,800,True),
            ('light',875,725,False),('dark',390,844,False)]
    with browser(False) as engine:
        pictures=artwork(engine)
        for state in states[:1] if a.quick else states:
            left=capture(engine,source,pictures,*state,a.shots,'source')
            right=capture(engine,folder/'public',pictures,*state,a.shots,'delivery')
            assert left.keys()==right.keys()
            for k in left:
                data=results[k]=check(left[k],right[k])
                print(k,data['styleAndGeometryEqual'],data['pixelsOver12'],'/',data['pixels'],flush=True)
            record=dict(browser=engine.version,inventorySHA256=meta['inventorySHA256'],results=results)
            if reference: record['referenceSHA256']=reference['inventorySHA256']
            a.out.write_text(json.dumps(record,indent=2)+'\n')
    assert results
    for name,test in results.items():
        assert test['styleAndGeometryEqual'],name
        assert test['pixelsOver12']<=test['pixels']*.0025,name

if __name__=='__main__':main()

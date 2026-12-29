"""Lobby before there is a first room. Use real controls and settings.

Animation positioning is inspected by seeking the WAAPI timeline. This is
a geometry/continuity test, not a measurement of frame time.
"""
from pathlib import Path
import argparse,json
from fixture import Fixture
from local import browser,open_lobby,until,create
from stage_clients import artist,artwork,save
from chat_clients import record

SIZES=[(1440,900),(1190,660),(1030,590),(963,510),(887,640),(768,768),
       (617,515),(556,600),(510,682),(420,630),(390,754),(364,592),
       (340,460),(320,568),(320,412),(1920,1080),(2560,1440),(3840,2160)]

GEOMETRY="""()=>{
 const root=document.querySelector('.vn-before-room'),group=root.querySelector('#vnFirstView');
 const problems=[];
 const box=e=>e.getBoundingClientRect();
 const pick=q=>root.querySelector(q);
 const parts=[...root.querySelectorAll('button')];
 const selected=group.querySelector('[aria-checked=true]');
 if(parts.length!==7||!selected||selected.tabIndex!==0||group.querySelectorAll('[tabindex="0"]').length!==1)
   problems.push('selection');
 if(pick('[data-preview]').dataset.preview!==selected.dataset.option)problems.push('mismatched view');
 if(group.scrollWidth>group.clientWidth+2||root.scrollWidth>root.clientWidth+2||document.documentElement.scrollWidth>innerWidth+1)
    problems.push('x-scroll');
 for(const [i,b] of parts.entries()){
   const r=box(b);
   const name=b.id||b.dataset.option||b.className;
   if(r.width<24||r.height<22)problems.push('size '+name+' '+r.width+'x'+r.height);
   if(r.left<-1||r.right>innerWidth+1||r.left<box(root).left-1||r.right>box(root).right+1)problems.push('offscreen '+name);
   // The headset status marker deliberately extends 3px outside the round face.
   // It must fit inside the preview with the parent allowing visible overflow.
   const badge=b.querySelector('[data-ready-listening]:not([hidden])');
   const bleed=badge&&getComputedStyle(b).overflow==='visible'?3:0;
   if(badge){
     const pic=box(badge),area=box(pick('.vn-before-art'));
     if(pic.left<area.left||pic.right>area.right||pic.bottom>area.bottom||pic.top<area.top||pic.width<20)problems.push('badge cut');
   }
   if(b.scrollWidth>b.clientWidth+2+bleed||b.scrollHeight>b.clientHeight+2)problems.push('clip '+name);
   for(const a of parts.slice(0,i)){
     const s=box(a);
     if(Math.min(s.bottom,r.bottom)-Math.max(s.top,r.top)>1&&
        Math.min(s.right,r.right)-Math.max(s.left,r.left)>1)problems.push('overlap '+name);
   }
 }
 for(const el of root.querySelectorAll('p,h2,h3,small,button[data-option] span')){
   if(el.clientWidth!==0&&el.scrollWidth>el.clientWidth+2)problems.push('overflow '+el.tagName);
 }
 return {problems,w:innerWidth,h:innerHeight,columns:getComputedStyle(group).gridTemplateColumns.split(' ').length,
   view:selected.dataset.option,theme:document.documentElement.dataset.design,mode:document.documentElement.dataset.colorScheme};
}"""

INTERRUPT="""()=>{
 const list=document.querySelector('#vnFirstView');
 const buttons=[...list.querySelectorAll('button')];
 const points=[];
 const pos=b=>{const r=b.getBoundingClientRect();return [r.left,r.top,r.width,r.height]};
 const pick=i=>{
   const from=pos(list.querySelector('.vn-running-line')||list.querySelector('[aria-checked=true]'));
   buttons[i].click();
   const marks=list.querySelectorAll('.vn-running-line');
   if(marks.length!==1)throw Error('marker count '+marks.length);
   const mark=marks[0];
   const a=mark.getAnimations().find(a=>a.id==='vn-selection');
   a.pause();a.currentTime=0;
   const to=pos(mark);
   points.push({target:buttons[i].dataset.option,diff:Math.max(...from.map((x,j)=>Math.abs(x-to[j])))});
   a.currentTime=72;
   return a;
 };
 pick(2);pick(1);pick(3);pick(0).play();
 return points;
}"""
def selected(p,key):
    until(p,"key=>document.getElementById('vnFirstView')?.querySelector('[aria-checked=true]')?.dataset.option===key",arg=key)

def run(f,b,where):
    p=artist(b,artwork(b),prefs={'voxora-name':'Алина','voxora-field-intro':''})
    p.set_default_timeout(12000)
    open_lobby(p,f.origin)
    selected(p,'field')
    out={'layouts':[],'themes':[],'seeking':[]}
    p.wait_for_timeout(405)
    save(p,where,'lobby-before-standard')
    p.click('#vnBeforeListen')
    p.mouse.move(3,3)
    save(p,where,'lobby-before-room')
    p.click('#vnBeforeListen')
    def check(k='layouts'):
        row=p.evaluate(GEOMETRY)
        assert not row['problems'],row
        out[k].append(row)
        return row
    def set_size(w,h):
        p.set_viewport_size({'width':w,'height':h})
        p.wait_for_timeout(115)
    def layout(key):
        return '#vnFirstView [data-option='+key+']'
    for w,h in SIZES:
        set_size(w,h)
        check()
        if w in (320,420,1440):
            data=p.evaluate(INTERRUPT)
            assert max(a['diff'] for a in data)<.15,(w,h,data)
            p.wait_for_selector('#vnFirstView .vn-running-line',state='detached')
            selected(p,'field')
            out['seeking'].append([w,h,data])
    record(out,'maxJumpCssPx',max(d['diff'] for w,h,group in out['seeking'] for d in group))
    sizes=sorted([r for r in out['layouts'] if r['columns']==2],key=lambda r:r['h'],reverse=True)
    assert sizes,'expected an actual wrapping breakpoint'
    set_size(sizes[0]['w'],sizes[0]['h'])
    p.locator('#vnFirstView').scroll_into_view_if_needed()
    save(p,where,'lobby-before-compact')
    def point(key):
        r=p.locator(layout(key)).bounding_box()
        return r['x']+r['width']/2,r['y']+r['height']/2
    a,c=point('field'),point('stage')
    assert abs(a[0]-c[0])<1.5 and c[1]>a[1]+24
    p.mouse.move(*a);p.mouse.down();p.mouse.move(*c,steps=5)
    selected(p,'field')
    p.mouse.up()
    selected(p,'stage')
    p.wait_for_timeout(260)
    check()
    p.mouse.move(*c);p.mouse.down();p.mouse.move(*a,steps=5);p.mouse.move(4,4,steps=6);p.mouse.up()
    selected(p,'stage')
    record(out,'verticalScrubAndOutsideCancel')
    p.press(layout('stage'),'ArrowRight')
    selected(p,'compact')
    assert p.evaluate("document.activeElement.dataset.option==='compact'")
    p.wait_for_timeout(260)
    check()
    p.reload()
    selected(p,'compact')
    record(out,'storedAfterReload')
    p.emulate_media(reduced_motion='reduce')
    until(p,"()=>document.documentElement.dataset.motionEffective==='disabled'")
    p.press(layout('compact'),'Home')
    selected(p,'field')
    assert not p.locator('#vnFirstView .vn-running-line').count()
    record(out,'reduced')
    p.click('#vnBeforeListen')
    for scheme in ('dark','light'):
        names=p.evaluate("async()=>Object.keys((await import((document.documentElement.dataset.nextSlot?'/'+document.documentElement.dataset.nextSlot:'')+'/design.js')).DESIGN_PRESETS)")
        for i,key in enumerate(names):
            w,h=((320,610),(390,710),(830,650),(1440,900))[i%4]
            set_size(w,h)
            for choice in ('compact','stage','grid','field'):
                p.locator(layout(choice)).evaluate('b=>b.click()')
                expected=p.evaluate("""async ([key,mode])=>{
                  const {DESIGN_PRESETS,applyDesign}=await import((document.documentElement.dataset.nextSlot?'/'+document.documentElement.dataset.nextSlot:'')+'/design.js');
                  applyDesign({...DESIGN_PRESETS[key],mode,textSize:18});
                  return DESIGN_PRESETS[key].surface;
                }""",[key,scheme])
                row=check('themes')
                assert row['view']==choice and row['mode']==scheme and row['theme']==expected,row
    record(out,'themesAndViews',len(out['themes']))
    set_size(1440,900)
    p.click('.vn-before-face')
    p.wait_for_selector('.profile-studio-bg')
    p.keyboard.press('Escape')
    p.wait_for_selector('.profile-studio-bg',state='detached')
    p.press(layout('field'),'ArrowRight')
    selected(p,'grid')
    create(p)
    until(p,"()=>document.documentElement.dataset.roomView==='grid'")
    assert p.get_attribute('#vnViews [aria-checked=true]','data-option')=='grid'
    assert p.get_attribute('#mute','aria-pressed')=='true'
    record(out,'newRoomUsesSelection')
    p.click('#leave')
    out['faults']=p.faults
    assert not p.faults,p.faults
    p.context.close()
    return out

if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('out',type=Path)
    cli.add_argument('--shots',type=Path)
    args=cli.parse_args()
    with Fixture() as f,browser() as b:stats=run(f,b,args.shots)
    args.out.write_text(json.dumps(stats,ensure_ascii=False,indent=2)+'\n')

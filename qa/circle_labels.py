"""Fit 12 actual members into short, narrow and high-DPI rooms.
One Chromium frontend, eleven REST listings. No measurements of media here.
"""
import json,argparse,time
from pathlib import Path
from fixture import Fixture,HERE
from local import browser,client,open_lobby,create,until
from http_api import Client
from orbit_clients import BOUNDS
from stage_clients import save

NAMES=['Марк','Кирилл','Рита','Александр Соловьёв','Инна','Мирон','Оля','Алексей','Катерина','Даниэль','Ирина']

DETAIL=r'''()=>{
 const host=document.querySelector('.live-field'),box=host.getBoundingClientRect();
 const pos=e=>{
   let b=e.getBoundingClientRect();
   return [b.left-box.left,b.top-box.top,b.width,b.height].map(Math.round)
 };
 return [...document.querySelectorAll('.live-field .field-person')].map((el,i)=>{
    const name=el.querySelector('.field-name>span'),style=getComputedStyle(name);
    const label=el.querySelector('.field-caption');
    return {i,dir:el.dataset.caption,phone:el.classList.contains('vn-label-on-focus'),
      name:name.textContent,limit:el.style.getPropertyValue('--field-name-limit'),box:pos(el),label:pos(label),
      font:style.fontSize,fam:style.fontFamily.split(',')[0],text:[name.clientWidth,name.scrollWidth],
      hit:el.querySelector('.field-avatar').contains(document.elementFromPoint(
        el.getBoundingClientRect().left+el.clientWidth/2,el.getBoundingClientRect().top+el.clientHeight/2))};
 });
}'''

def full_name(page,entry,where,example):
    trigger=page.locator('.field-person').nth(entry['i']).locator('.field-avatar')
    full=entry['name']
    tooltip=page.locator('.vn-orbit-name')
    def verify():
        tooltip.wait_for(state='visible',timeout=2700)
        box=tooltip.evaluate("""el=>{
            const box=el.getBoundingClientRect(),root=el.closest('.live-field').getBoundingClientRect();
            const clear=[...document.querySelectorAll('.live-field .field-avatar')].every(button=>{
              const r=button.getBoundingClientRect();
              return box.left>=r.right||box.right<=r.left||box.top>=r.bottom||box.bottom<=r.top;
            });
            return {clear,width:Math.round(box.width),inside:box.left>=root.left&&box.right<=root.right&&
              box.top>=root.top&&box.bottom<=root.bottom&&el.clientWidth+1>=el.scrollWidth};
        }""")
        assert box['inside'] and box['clear'] and tooltip.inner_text()==full,(entry,box)
    trigger.hover()
    verify()
    if example:save(page,where,'circle-name-focus',75)
    page.mouse.move(5,3)
    tooltip.wait_for(state='detached',timeout=3000)
    trigger.focus()
    page.keyboard.press('Shift+Tab')
    page.keyboard.press('Tab')
    verify()
    page.keyboard.press('Escape')
    tooltip.wait_for(state='detached',timeout=3000)
    trigger.press('Enter')
    header=page.locator('.field-pop:not([hidden]) header b')
    header.wait_for(timeout=3400)
    assert header.inner_text()==full
    assert header.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    page.keyboard.press('Escape')
    page.mouse.move(1,1)
    page.keyboard.press('Tab')
    page.evaluate('document.activeElement.blur()')
    page.wait_for_timeout(245)
    return True

def run(f,b,where,dpi,brief,before):
    page=client(b,prefs={'voxora-name':'Алина','voxora-room-view':'field','voxora-field-hint':'1'},
                device_scale_factor=dpi,reduced_motion="reduce")
    page.set_default_timeout(20000)
    open_lobby(page,f.origin);create(page)
    others=[]
    rows=[]
    try:
        for value in NAMES:
            peer=Client(f.origin,value)
            peer.join(page.url.split('/room/')[-1])
            others.append(peer)
        until(page,"()=>document.querySelectorAll('.field-person').length===12",24000)
        page.evaluate('document.fonts.ready')
        sizes=[(390,740),(320,620),(3840,2160),(360,640),(1920,1080),(1366,768),
               (2560,1440),(1024,660),(736,414),(667,375),(844,390),(470,500)]
        if brief:sizes=sizes[:3]
        if dpi>1:sizes=[(1280,720),(1536,864),(1920,1080),(960,540),(390,740)]
        types=[14] if brief else [14,18,12]
        # These are real HTTP peers, without an EventSource reader to keep
        # them alive. The long DPI matrix can exceed the server idle limit.
        # Refresh each existing membership. A reconnect or missing id fails.
        refreshed=time.monotonic()
        renewals=0
        for text in types:
            if text!=14:page.evaluate("""async textSize=>{
                const lib=await import((document.documentElement.dataset.nextSlot?'/'+document.documentElement.dataset.nextSlot:'')+'/design.js');lib.applyDesign({...lib.DESIGN_PRESETS.glass,textSize})
            }""",text)
            for width,height in sizes:
                if time.monotonic()-refreshed>9:
                    for peer in others:
                        state=peer.room('/api/resume')
                        assert state['peer']['id']==peer.room_auth['peerId']
                    refreshed=time.monotonic()
                    renewals+=1
                page.set_viewport_size({'width':width,'height':height})
                page.wait_for_timeout(390)
                state=page.evaluate(BOUNDS)
                detail=page.evaluate(DETAIL)
                state.update(renewals=renewals,wrapped=page.locator('.field-person.vn-two-lines').count(),dpr=dpi,type=text,covered=[e['i'] for e in detail if not e['hit']])
                if state['hidden'] or state['ellipsis'] or state['issues'] or state['covered']:
                    state['details']=detail if before else [e for e in detail if e['phone'] or e['i'] in state['ellipsis']]
                if not before and page.is_visible('#vnMix'):
                    state['cutInMixer']=page.evaluate('''()=>[...document.querySelectorAll('.vn-mix-name b')].filter(
                       el=>el.offsetWidth&&(el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1)).length''')
                rows.append(state)
                print(width,height,text,state['hidden'],state['ellipsis'],state['issues'],state['covered'],'members',state['count'],flush=True)
                if (width in (320,390,667,3840) and text==14 and dpi==1 or width==960 and text==18 and dpi>1 or width==1366 and text==18 and dpi==1):
                    save(page,where,'circle-labels-'+str(width)+'-'+str(dpi),55)
                if not before and text==14 and state['ellipsis'] and (dpi==1 and width in (320,390,667) or dpi==2 and width==390):
                    state['accessibleFullName']=full_name(page,detail[state['ellipsis'][0]],where,width==320)
        assert not page.faults,page.faults
    finally:
        for peer in others:
            try:peer.leave()
            except Exception:pass
        page.context.close()
    return rows

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('out',type=Path)
    parser.add_argument('--public',type=Path,default=HERE/'public')
    parser.add_argument('--shots',type=Path)
    parser.add_argument('--brief',action='store_true')
    parser.add_argument('--before',action='store_true')
    args=parser.parse_args()
    rows=[]
    with browser(speech=False) as b:
        for dpi in ([1] if args.brief else [1,1.5,2]):
            with Fixture(args.public) as f:
                rows.extend(run(f,b,args.shots,dpi,args.brief,args.before))
    args.out.write_text(json.dumps(rows,indent=2,ensure_ascii=False)+'\n')
    if not args.before:
        assert not [r for r in rows if r['issues'] or r['covered'] or r['count']!=12]
        assert all(not r['ellipsis'] and not r['hidden'] for r in rows if r['width']>=1024)
        assert all(not r['hidden'] for r in rows if r['type']==14)
        assert not any(r.get('cutInMixer') for r in rows)
        if not args.brief:
            assert any('cutInMixer' in r for r in rows if r['width']==1366 and r['type']==18)

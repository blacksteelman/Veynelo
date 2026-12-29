"""Visual regressions on every shipping pair. Three browser contexts, actual
17.0.41 room state. Samples compare text fill with median pixel in a range.
The color of antialiased glyph edges is not a valid WCAG text foreground.
"""
import argparse,io,json
from pathlib import Path
from collections import Counter
from statistics import median
from PIL import Image
from fixture import Fixture
from local import browser,open_lobby,join,wait_audio,until,send
from stage_clients import artist,artwork

ROOMS={'review':'Разбор партий','films':'Кино после игры','live':'Вечерний эфир','games':'Клуб настольных игр'}
NAMES=['Алина','Марк','Лев']
LOBBY={
    'primary':'#newRoomRail', 'secondary':'#lobbyJoinByAddress','title':'.lobby-greet',
    'status':'[data-lobby-status]', 'search':'#vnFind span','selected':'#vnGoHome b',
    'channels':'[data-channels-nav] .vn-disclosure','filter':'.directory-filters>button',
    'action':'[data-directory-room=live] .directory-entry-action',
    'tools':'#lobbySounds span','profile':'#lobbySidebarProfile b',
    'stereo':'#vnHeadset span',
    **{k:f'[data-directory-room={k}] .directory-entry-info>b' for k in ROOMS}
}
FIELD={'own':'.field-person.is-self .field-name>span',
       'other':'.field-person:not(.is-self) .field-name>span',
       'voice':'.field-person:not(.is-self) .field-volume',
       'channels':'[data-channels-nav] .vn-disclosure',
       'name':'#sidebarProfile b'}
PROBE="""entries=>{
 const c=document.createElement('canvas');c.width=1;c.height=1;
 const ctx=c.getContext('2d',{willReadFrequently:true});
 const rgb=s=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=s;ctx.fillRect(0,0,1,1);
    return Array.from(ctx.getImageData(0,0,1,1).data)};
 const boxes={},issues=[],missing=[];
 for(const [key,sel] of Object.entries(entries)){
    const n=document.querySelector(sel);
    if(!n?.getClientRects().length){missing.push(key);continue}
    const own=Array.from(n.childNodes).find(n=>n.nodeType===3&&n.textContent.trim());
    const r=document.createRange();r.selectNodeContents(own||n);
    const [rect]=Array.from(r.getClientRects()).filter(p=>p.width>7&&p.height>6).sort((a,b)=>b.width-a.width);
    if(!rect){missing.push(key);continue}
    const {left,right,top,bottom,width,height}=rect;
    if(bottom>innerHeight+1||top<0||right>innerWidth||left<0){issues.push('out '+key);continue}
    const el=document.elementFromPoint(left+width/2,top+height/2);
    if(!el||(!el.contains(n)&&!n.contains(el)))issues.push('covered '+key+' by '+(el?.id||el?.className));
    if(n.clientWidth&&n.scrollWidth>n.clientWidth+1)issues.push('clip '+key+' '+(n.scrollWidth-n.clientWidth));
    const s=getComputedStyle(n);
    boxes[key]={xy:[Math.floor(left),Math.floor(top),Math.ceil(right),Math.ceil(bottom)],fg:rgb(s.webkitTextFillColor||s.color),
                large:parseFloat(s.fontSize)>=(parseFloat(s.fontWeight)>=700?18.67:24)}
 }
 for(const node of document.querySelectorAll('.directory-entry-avatars i :is(img,.avatar-still)')){
    if(node.clientWidth>node.parentElement.clientWidth+1||node.clientHeight>node.parentElement.clientHeight+1)issues.push('photo bounds');
 }
 const buttons=[...document.querySelectorAll('.vn-olive-keys button,.lobby-header-main button,#vnViews button,.control-dock button,.vn-device-toggle,.vx-pipbar button,.field-avatar')].filter(e=>e.clientWidth&&e.clientHeight);
 for(const [index,el] of buttons.entries()){
   const r=el.getBoundingClientRect(),label=el.id||el.dataset.oliveProxy||el.dataset.option||el.className;
   const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
   if(!el.contains(hit))issues.push('button '+label+' under '+(hit?.id||hit?.className));
   for(const other of buttons.slice(0,index)){
     const s=other.getBoundingClientRect();
     if(Math.min(r.right,s.right)>Math.max(r.left,s.left)+1&&Math.min(r.bottom,s.bottom)>Math.max(r.top,s.top)+1)
       issues.push('button '+label+' overlaps '+(other.id||other.className));
   }
 }
 const {design,colorScheme,tone}=document.documentElement.dataset;
 const old=JSON.parse(localStorage.getItem('voxora-design-v1')||'{}');
 return {boxes,issues,missing,theme:design+'-'+colorScheme,tone,persisted:old.surface===design&&old.mode===colorScheme};
}"""

def luminance(rgb):
    v = [a/255 for a in rgb]
    return sum(a*(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4)
               for a,x in zip([.2126,.7152,.0722],v))

def inspect(p,phase,where):
    p.mouse.move(2,2)
    p.evaluate("()=>document.fonts.ready")
    p.wait_for_timeout(319)
    entry=p.evaluate(PROBE,LOBBY if phase=='themes' else FIELD)
    boxes=entry.pop('boxes')
    data=p.screenshot()
    if phase=='circles':
        # VAD can change the foreground between the DOM read and the capture.
        # Require two equal readings straddling the actual frame. Retry only
        # if the probe state changed, never based on the contrast result.
        transitions=0
        after=p.evaluate(PROBE,FIELD)
        while after['boxes']!=boxes and transitions<8:
            transitions+=1
            entry=after
            boxes=entry.pop('boxes')
            data=p.screenshot()
            after=p.evaluate(PROBE,FIELD)
        entry['stateTransitions']=transitions
        assert after['boxes']==boxes,(entry['theme'],'unstable voice label')
    if where:
        (where/phase).mkdir(exist_ok=True,parents=True)
        (where/phase/(entry['theme']+'.png')).write_bytes(data)
    with Image.open(io.BytesIO(data)) as png:
        image=png.convert('RGB')
    ink={}
    for key,box in boxes.items():
        xy=box['xy']
        color=box['fg']
        region=image.crop(xy)
        colors=Counter(region.get_flattened_data() if hasattr(region,'get_flattened_data') else region.getdata())
        # Solid bold glyphs can outnumber individual gradient colors.
        # Choose an existing pixel close to the per-channel median.
        mid=tuple(median(channel) for channel in zip(*colors.elements()))
        bg=min(colors,key=lambda pixel:sum(abs(x-y) for x,y in zip(pixel,mid)))
        fill=tuple(round(a*color[3]/255+b*(1-color[3]/255)) for a,b in zip(color,bg))
        dist=lambda rgb:max(abs(x-y) for x,y in zip(rgb,fill))
        nearest=min(colors,key=dist)
        a,b=sorted([luminance(fill),luminance(bg)])
        ratio=(b+.05)/(a+.05)
        ink[key]=[round(ratio,3),bytes(fill).hex(),bytes(bg).hex(),dist(nearest),xy]
        if ratio<(3 if box['large'] else 4.5):
            entry['issues'].append(f'{key} contrast {ratio:.2f}')
        if dist(nearest)>76:entry['issues'].append(f'check glyph {key} delta {dist(nearest)}')
    if entry['missing']:entry['issues'].append('missing text')
    entry['samples']=ink
    return entry

def select(p,preset,mode,room):
    print('select',preset,mode,room,flush=True)
    p.click('#sidebarProfile' if room else '#lobbySidebarProfile')
    p.click('#vn-tab-interface')
    p.click(f'[data-design-preset={preset}]')
    p.click(f'[data-design-mode={mode}]')
    p.click('#applyAppearanceButton')
    p.wait_for_selector('.profile-studio',state='detached')
    if p.locator('.vx-case-hint button').count():p.click('.vx-case-hint button')
    if p.locator('.vx-boot-term').count():p.keyboard.press('Shift')
    p.mouse.move(2,2)
    p.wait_for_timeout(165)
    p.locator('.voxora-toast button[aria-label]').evaluate_all("els=>els.forEach(b=>b.click())")
    for selector in ['.vx-boot-term','.vx-door','.vx-zone-enter','.voxora-toast']:
        p.wait_for_selector(selector,state='hidden')

def rooms(a,m,l):
    for p,name,key in [(m,1,'review'),(l,2,'films'),(m,1,'live'),(l,2,'games')]:
        p.click('#newRoomRail')
        p.fill('#newRoomTitle',ROOMS[key])
        p.fill('#name',NAMES[name])
        if not p.is_visible('#room'):p.click('details.advanced summary')
        p.fill('#room',key)
        if not p.is_checked('#newRoomListed'):
            p.locator('#newRoomListed').locator('xpath=..').click()
        p.click('#join')
        p.wait_for_selector('#leave')
        if key in ['review','films']:
            p.click('#leave')
            p.wait_for_selector('#newRoomRail',state='attached')
            if p.is_visible('#closeLobbyConnect'):p.click('#closeLobbyConnect')
    a.reload()
    for key in ROOMS:a.wait_for_selector(f'[data-directory-room={key}]')

def run(f,b,where=None,surfaces=()):
    images=artwork(b)
    p,q,r=pages=[artist(b,images,i,prefs={'voxora-name':NAMES[i],'voxora-room-view':'field'}) for i in range(3)]
    for page in pages:
        page.set_default_timeout(17500)
        open_lobby(page,f.origin)
    report={'method':'1440×900. Values [contrast, text fill sRGB, median background in range, nearest glyph max channel delta, range]. Local WAV microphones, TURN on loopback. No proof for arbitrary backgrounds.'}
    rooms(p,q,r)
    presets=p.evaluate("""async()=>Object.entries((await import((document.documentElement.dataset.nextSlot?'/'+document.documentElement.dataset.nextSlot:'')+'/design.js')).DESIGN_PRESETS).map(([key,p])=>[key,p.surface])""")
    assert len(presets)==len(set(item[1] for item in presets))==13
    for phase in ['themes','circles']:
        if phase=='circles':
            r.click('#leave');r.wait_for_selector('#newRoomRail',state='attached')
            print('joining',flush=True)
            join(p,q.url,NAMES[0]);join(r,q.url,NAMES[2])
            print('RTP',flush=True)
            for peer in pages:wait_audio(peer,28000)
            until(p,"()=>document.querySelectorAll('.field-person .field-name>span').length===3")
            p.wait_for_timeout(1450)
        current=report[phase]={}
        for key,surface in presets:
            if surfaces and surface not in surfaces:continue
            for mode in ['dark','light']:
                select(p,key,mode,phase=='circles')
                label=surface+'-'+mode
                info=inspect(p,phase,where)
                assert info['theme']==label and info['persisted'],info
                del info['theme']
                current[label]=info
                print(phase,label,info['issues'] or 'OK','absent',info['missing'],flush=True)
    report['faults']=sum([a.faults for a in pages],[])
    return report

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('output',type=Path);parser.add_argument('--shots',type=Path)
    parser.add_argument('--check',nargs='*',default=[])
    o=parser.parse_args()
    with Fixture() as f,browser() as b:result=run(f,b,o.shots,o.check)
    o.output.write_text(json.dumps(result,ensure_ascii=False,indent=1)+'\n')
    assert not result['faults']
    assert all(not x['issues'] for phase in ['themes','circles'] for x in result[phase].values())

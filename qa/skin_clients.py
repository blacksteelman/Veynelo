"""Operate the real device frames, resize the interior and verify focus.
Only the host suspend signal is simulated. The voice session uses loopback TURN.
"""
import argparse,json
from pathlib import Path
from fixture import Fixture
from local import browser,open_lobby,join,create,wait_audio,until
from stage_clients import artist,artwork,save
from theme_clients import select

SIZES=[(1920,1080),(1440,900),(1366,768),(1280,720),(1120,655),(1080,540),
       (1000,620),(980,590),(885,576),(810,480),(766,515),(760,520),(676,425),
       (540,820),(390,740),(360,678),(320,550),(620,330)]
GEOMETRY="""()=>{
 const room=!!document.querySelector('#leave');
 const problems=[];
 const app=document.querySelector('#app'),bounds=app.getBoundingClientRect();
 const controls=room?
 '.control-dock button,#vnViews button,#vnRoomMore,#roomViewQuick,#sidebarProfile,#vnMixClose,.vx-pipbar button,.field-avatar':
 '#newRoomRail,#lobbyJoinByAddress,#vnHeadset,.vn-olive-keys button,#lobbySidebarProfile,#vnMixClose,#vnGoHome';
 const targets=Array.from(document.querySelectorAll(controls)).filter(e=>e.getClientRects().length&&e.clientWidth&&e.clientHeight);
 for(const [i,node] of targets.entries()){
   const label=node.id||node.dataset.option||node.dataset.pip||node.className;
   const r=node.getBoundingClientRect();
   if(!room&&r.bottom>bounds.bottom+1){
     // The lobby can scroll. The call and microphone are always available.
     const parent=node.closest('.v55-connect-surface');
     if(parent?.scrollHeight>parent?.clientHeight && parent.scrollHeight+1>=r.bottom-parent.getBoundingClientRect().top)continue;
   }
   const x=r.x+r.width/2,y=r.y+r.height/2;
   const hit=document.elementFromPoint(x,y);
   if(!node.contains(hit))problems.push('blocked '+label+' at '+[x,y].map(Math.round)+' by '+(hit?.id||hit?.className||hit?.tagName||'-'));
   if(r.x<bounds.x-1||r.right>bounds.right+1||r.y<bounds.y-1||r.bottom>bounds.bottom+1)problems.push('bounds '+label);
   for(const other of targets.slice(0,i)){
     const t=other.getBoundingClientRect();
     // Avatars are circular buttons, not the rectangles between their corners.
     if(node.matches('.field-avatar')&&other.matches('.field-avatar')){
       if(Math.hypot(r.x+r.width/2-t.x-t.width/2,r.y+r.height/2-t.y-t.height/2)<(r.width+t.width)/2-1)problems.push('intersecting seats');
       continue;
     }
     if(Math.min(r.right,t.right)>Math.max(r.left,t.left)+2 && Math.min(r.bottom,t.bottom)>Math.max(r.top,t.top)+2)problems.push('overlap '+label+' & '+(other.id||other.className));
   }
 }
 const frame=app.querySelector(room?'.room-shell':'.classic-lobby');
 if(bounds.bottom>innerHeight+1||!frame || frame.offsetHeight>app.clientHeight+1||frame.offsetWidth>app.clientWidth+1||app.scrollTop)problems.push('frame');
 if(room&&!['mute','leave','deafen'].every(id=>targets.some(t=>t.id===id)))problems.push('missing buttons');
 if(!room&&!['newRoomRail','vnHeadset','lobbyJoinByAddress'].every(id=>targets.some(t=>t.id===id)))problems.push('missing buttons');
 const d=document.documentElement.dataset;
 return [room?'circle':'lobby',d.design,d.colorScheme,innerWidth,innerHeight,targets.length,problems]
}"""
def size(p,w,h):
    p.set_viewport_size({'width':w,'height':h})
    p.wait_for_timeout(400)
    p.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))")

def inspect(p,report,where,shot=False):
    for w,h in SIZES:
        size(p,w,h)
        row=p.evaluate(GEOMETRY)
        report.append(row)
        if row[-1]:print(str(row)[:264],flush=True)
        if shot and w in [1080,980,360] and where:
            save(p,where,'frame-'+row[0]+'-'+row[1]+'-'+str(w),delay=60)
    size(p,1440,900)

def stop_check(p):
    p.evaluate("""()=>{document.documentElement.dataset.background='1';window.dispatchEvent(new Event('veynelo-background'))}""")
    until(p,"()=>[...document.querySelectorAll('[data-has-animated]')].every(h=>h.classList.contains('avatar-motion-off'))")
    p.wait_for_timeout(300)
    assert not p.evaluate("()=>document.getAnimations().some(a=>a.playState==='running'&&a.effect.getTiming().iterations===Infinity)")
    p.evaluate("""()=>{document.documentElement.dataset.background='0';window.dispatchEvent(new Event('veynelo-background'))}""")
    p.wait_for_timeout(285)

def run(f,b,where):
    images=artwork(b)
    p,q=[artist(b,images,i,prefs={'voxora-room-view':['field','compact'][i],'voxora-name':['Алина','Марк'][i]}) for i in range(2)]
    for el in [p,q]:el.set_default_timeout(22300)
    open_lobby(p,f.origin)
    layouts=[]
    info={'method':'2 Chromium contexts. Local TURN, virtual WAV. Background lifecycle event supplied to Chromium by harness.', 'layouts':layouts}
    for key in ['olive','zone','terminal']:
        select(p,key,'light' if key=='olive' else 'dark',False)
        if key=='olive':
            p.focus('#newRoomRail')
            p.keyboard.press('ArrowDown')
            assert p.locator('#lobbyJoinByAddress:focus').count()
            p.keyboard.press('ArrowDown')
            assert p.locator('.vn-olive-keys button:focus').count()
            p.keyboard.press('End')
            assert p.locator('[data-olive-proxy="#lobbyHow"]:focus').count()
            p.keyboard.press('Home')
            assert p.locator('#newRoomRail:focus').count()
            p.click('[data-olive-proxy="#lobbySettings"]')
            p.wait_for_selector('#closeModal')
            p.click('#closeModal')
            p.wait_for_selector('#closeModal',state='detached')
            info['arrowNavigation']=True
            canvas=p.locator('.olive-backdrop')
            t=canvas.get_attribute('data-t')
            p.wait_for_timeout(540)
            assert t and t==canvas.get_attribute('data-t')
            p.evaluate("""()=>{localStorage.setItem('voxora-olive-motion','1');dispatchEvent(new Event('voxora-olive-motion'))}""")
            until(p,"prev=>document.querySelector('.olive-backdrop').dataset.t!==prev",arg=t)
            p.emulate_media(reduced_motion='reduce')
            p.wait_for_timeout(490)
            t=canvas.get_attribute('data-t')
            p.wait_for_timeout(490)
            assert t==canvas.get_attribute('data-t')
            info['canvas']=['still','explicit motion','OS reduce']
            p.evaluate("localStorage.setItem('voxora-olive-motion','0')")
            p.emulate_media(reduced_motion='no-preference')
        inspect(p,layouts,where,True)
        stop_check(p)
    create(p,'Акустика «Круг»')
    join(q,p.url)
    for page in [p,q]:wait_audio(page,28000)
    p.wait_for_timeout(700)
    for key in ['terminal','zone','olive']:
        if key!='terminal':select(p,key,'light' if key=='olive' else 'dark',True)
        if key in ['zone','terminal']:
            if key=='zone':
                for layout in ['grid','stage','compact']:
                    p.click('#vnViews [data-option='+layout+']')
                    p.wait_for_selector('#vnViews [data-option='+layout+'][aria-checked=true]')
                    p.click('[data-strip="Круг"]')
                    p.wait_for_selector('#vnViews [data-option=field][aria-checked=true]')
                    p.wait_for_selector('.live-field .field-avatar')
                info['stripToCircle']=['grid','stage','compact']
            button='[data-pda=call]' if key=='zone' else '[data-wrist=mic]'
            for value in ['true','false']:
                p.click(button)
                until(p,"v=>document.getElementById('mute').getAttribute('aria-pressed')===v",arg=value)
                until(p,"v=>document.querySelector('.vx-pip-status')?.textContent.includes(v)",arg='Выкл' if value=='true' else 'Вкл')
            until(p,"()=>document.querySelector('.vx-route')?.textContent.includes('TURN')&&document.querySelector('.vx-pip-status')?.textContent.includes('2')")
            if key=='zone':p.click('[data-strip="Чат"]')
            else:p.click('[data-wrist=chat]')
            p.wait_for_selector('#chatComposer')
            if key=='zone':p.click('[data-strip="Чат"]')
            else:p.click('[data-wrist=chat]')
            p.wait_for_selector('#chatComposer',state='hidden')
            info[key]=['case microphone off/on','TURN route','two people','open/close room chat']
            save(p,where,'device-'+key+'-call')
        inspect(p,layouts,where,True)
        stop_check(p)
    assert not p.locator('#vxPdaKeys,#vxWrist,#vxPdaStrip,#vxPdaLeds').count()
    for page in [p,q]:wait_audio(page,22000)
    info['faults']=p.faults+q.faults
    return info

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('output',type=Path);parser.add_argument('--shots',type=Path)
    o=parser.parse_args()
    with Fixture() as f,browser() as b:report=run(f,b,o.shots)
    o.output.write_text(json.dumps(report,ensure_ascii=False,indent=1)+'\n')
    print(len(report['layouts']),'layouts',len([x for x in report['layouts'] if x[-1]]),'bad')
    assert not report['faults']
    assert all(not row[-1] for row in report['layouts'])

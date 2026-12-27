"""Hot-swap Chromium test devices through both dock arrows on a live call."""
import argparse,json
from pathlib import Path
from local import browser,open_lobby,create,join,wait_audio,until
from fixture import Fixture
from stage_clients import save,artwork
from video_clients import instrumented
from voice_checks import observe,audible
from voice_clients import capture,listen,ON,OFF

GEOMETRY="""()=>{
 const errors=[],buttons=Array.from(document.querySelectorAll('.control-dock button')).filter(e=>e.offsetHeight);
 const dock=document.querySelector('.control-dock').getBoundingClientRect();
 let end=dock.left;
 for(const b of buttons){
   const r=b.getBoundingClientRect();
   if(r.left<end-.5||r.right>dock.right+.5||r.top<dock.top-.5||r.bottom>dock.bottom+.5)errors.push(b.id||b.dataset.device);
   if(Math.min(r.width,r.height)<24)errors.push('small '+(b.id||b.dataset.device));
   end=r.right;
 }
 return {width:innerWidth,callWidth:Math.round(dock.width),buttons:buttons.length,errors};
}"""
def resize(p,w,h):
    p.set_viewport_size({'width':w,'height':h});p.wait_for_timeout(260)
    return p.evaluate(GEOMETRY)

def picker(p,kind):
    p.click('.vn-picker-toggle[data-device="'+kind+'"]')
    group=p.locator('#vnDevicePicker')
    group.wait_for()
    p.wait_for_timeout(530)
    assert not p.locator('#shortcutTip').is_visible()
    assert group.locator('[role=menuitemradio][aria-checked=true]:focus').count()==1
    return group

def run(f,b,where):
    art=artwork(b)
    pages=[instrumented(b,prefs={'voxora-avatar-data':art[i],'voxora-room-view':['field','compact'][i],
                                 'voxora-field-hint':'1'}) for i in range(2)]
    p,q=pages
    for page in pages:page.add_init_script(script=observe)
    open_lobby(p,f.origin);create(p)
    join(q,p.url)
    for page in pages:wait_audio(page,25000);listen(page)
    p.evaluate("""()=>{window.prevLink=[...__qaPeers].find(x=>x.connectionState==='connected');}""")
    result={'source':'2 separate Chromium contexts, virtual input and output devices. Rust host and local TURN TCP. No physical USB devices.',
            'layouts':[p.evaluate(GEOMETRY)]}
    for kind in ('input','output'):
        group=picker(p,kind)
        entries=group.locator('[role=menuitemradio]:enabled')
        count=entries.count()
        assert count>=3,(count,kind)
        if kind=='input':save(p,where,'device-microphone')
        p.keyboard.press('ArrowDown')
        assert group.locator('[data-option="1"]:focus').count()==1
        p.keyboard.press('Enter')
        group.wait_for(state='detached',timeout=20000)
        key='voxora-direct-'+('mic' if kind=='input' else 'output')
        assert p.evaluate("k=>!!localStorage.getItem(k)",key),key
        assert p.evaluate("()=>window.prevLink.connectionState==='connected'")
        group=picker(p,kind)
        assert group.locator('[data-option="1"][aria-checked=true]').count()==1
        if kind=='output':save(p,where,'device-output')
        p.keyboard.press('Escape')
        assert p.locator('.vn-picker-toggle[data-device="'+kind+'"]:focus').count()==1
        result[kind]={'options':count,'selected':True,'focusRestored':True}
    p.mouse.move(1,1)
    result['rtpAfterSwitch']=capture(pages,3.2)
    for stats in result['rtpAfterSwitch']:
        assert stats['packetsReceived']>0 and stats['packetsSent']>0 and audible(stats),stats
    p.click('#mute');until(p,OFF)
    p.click('#mute');until(p,ON)
    p.click('#deafen');until(p,OFF)
    p.click('#deafen');until(p,ON)
    result['muteAndDeafen']=True
    p.locator('#mute').press('Alt+ArrowUp')
    p.wait_for_selector('#vnDevicePicker')
    p.keyboard.press('Escape')
    assert p.locator('#mute:focus').count()==1
    p.reload()
    p.wait_for_selector('#leave',timeout=24000);wait_audio(p,30000)
    for kind in ('input','output'):
        group=picker(p,kind)
        assert group.locator('[data-option="1"][aria-checked=true]').count()==1
        result[kind]['afterReload']=True
        p.keyboard.press('Escape')
    p.click('#chatToggle')
    for w,h in [(3840,2160),(2560,1440),(1920,1080),(1540,864),(1280,720),(1100,635),(1051,710),(1024,660),(920,630),(767,550),(642,608),(545,599),(512,630),(390,720),(320,620)]:
        result['layouts'].append(resize(p,w,h))
        if w==1051:p.click('#chatToggle')
    p.locator('#deafen').click(button='right')
    sheet=p.locator('#vnDevicePicker');sheet.wait_for()
    box=sheet.bounding_box()
    assert 0<=box['x'] and box['x']+box['width']<=320 and 0<=box['y'] and box['y']+box['height']<=620,box
    p.keyboard.press('Escape')
    result['contextMenuNarrow']=True
    result['errors']=p.faults+q.faults
    return result

if __name__=='__main__':
    a=argparse.ArgumentParser()
    a.add_argument('output',type=Path);a.add_argument('--shots',type=Path)
    opt=a.parse_args()
    with Fixture() as f,browser() as b:
        r=run(f,b,opt.shots)
        opt.output.write_text(json.dumps(r,indent=2,ensure_ascii=False)+'\n')
        problems=[x for x in r['layouts'] if x['errors']]
        assert not problems and not r['errors'],(problems,r['errors'])
        print(r['input'],r['output'],len(r['layouts']))

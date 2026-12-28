"""Detect retained settings trees after repeated opens and closes on loopback.

Use a WeakRef rather than a Playwright handle, which itself would hold the
element. Forced collections and zeroing the console are confined to this test.
No profiles, heap snapshots or console content are written to evidence.
"""
from pathlib import Path
import argparse,json
from fixture import Fixture,HERE
from local import browser,client,open_lobby,until
from benchmark import perf

INIT=r"""()=>{
  window.__qaSettings=[];
  window.__opened=()=>{
    const root=document.querySelector('.settings-modal-v55')?.closest('.modal-bg');
    if(!root)throw Error('Settings never appeared');
    Object.defineProperty(root,'__vyClosedPreferences',{value:true});
    __qaSettings.push(new WeakRef(root));
  };
}"""

def inspect(c,p):
    p.wait_for_timeout(850)
    c.send('Runtime.discardConsoleEntries')
    c.send('HeapProfiler.collectGarbage')
    p.wait_for_timeout(160)
    c.send('HeapProfiler.collectGarbage')
    memory=c.send('Memory.getDOMCounters')
    vals=perf(c)
    record=p.evaluate("""()=>{
        const refs=__qaSettings.map(t=>t.deref()).filter(Boolean);
        return {open:document.querySelectorAll('.settings-modal-v55').length,
          retained:refs.length,retainedElements:refs.reduce((n,e)=>n+e.querySelectorAll('*').length,0),
          activeAnimations:document.getAnimations().length,
          visibleElements:document.getElementsByTagName('*').length};
    }""")
    return dict(**record,**memory,jsHeapMiB=round(vals['JSHeapUsedSize']/2**20,3))

def shortcuts(p):
    """Programmatic opening is covered above. Exercise actual keyboard focus too."""
    def show():
        p.focus('#lobbySettings')
        p.keyboard.press('Enter')
        until(p,"()=>document.querySelector('.settings-modal-v55')?.contains(document.activeElement)")
        p.evaluate("()=>__opened()")
    def edit():
        p.click('[data-settings-tab=keys]')
        p.click('.keymap-key[data-key=mute]')
        until(p,"()=>document.activeElement.matches('.keymap-key.is-waiting')")
    def closed():
        until(p,"()=>!document.querySelector('.settings-modal-v55')&&document.activeElement.id==='lobbySettings'")
    show()
    p.click('[data-settings-tab=audio]')
    p.focus('#checkStereo')
    p.keyboard.press('Enter')
    until(p,"()=>document.querySelector('.vn-stereo')?.contains(document.activeElement)")
    p.keyboard.press('Escape')
    until(p,"()=>!document.querySelector('.vn-stereo')&&document.activeElement.id==='checkStereo'")
    previous=p.evaluate("localStorage.getItem('voxora-keys')")
    edit()
    p.focus('.settings-search')
    p.keyboard.type('stereo')
    assert p.input_value('.settings-search')=='stereo'
    assert not p.locator('.keymap-key.is-waiting').count()
    assert p.evaluate("localStorage.getItem('voxora-keys')")==previous
    p.press('.settings-search','Escape')
    edit()
    p.keyboard.press('q')
    until(p,"()=>JSON.parse(localStorage.getItem('voxora-keys')||'{}').mute==='KeyQ'")
    p.keyboard.press('Escape')
    closed()
    show()
    edit()
    p.click('[data-settings-tab=audio]')
    assert not p.locator('.keymap-key.is-waiting').count()
    edit()
    p.click('#closeModal')
    closed()
    assert p.evaluate("JSON.parse(localStorage.getItem('voxora-keys')).mute")== 'KeyQ'
    return dict(restoreNested=True,restoreLauncher=True,searchNotRebound=True,
                muteKeySaved=True,releaseOnCategoryChange=True,closeDuringCapture=True)

def run(base,engine,mode,count,trace=None,exercise=False,desktop=False):
    p=client(engine)
    if desktop:
        p.add_init_script("window.voxoraDesktop={desktop:true,ownFrame:true,setFrame:async()=>{}}")
    open_lobby(p,base)
    if desktop:p.wait_for_selector('#vxFrameDrag',state='attached')
    c=p.context.new_cdp_session(p)
    c.send('Performance.enable')
    p.evaluate(INIT)
    if mode!='normal':
        p.evaluate("""v=>{localStorage.setItem('voxora-design-v1',
            JSON.stringify({...JSON.parse(localStorage.getItem('voxora-design-v1')||'{}'),motionMode:v,motion:v!=='disabled'}));}""",mode)
        p.reload()
        p.wait_for_selector('#newRoomRail')
        p.evaluate(INIT)
    p.wait_for_timeout(1900)
    result=dict(ownFrame=desktop,mode=p.evaluate('document.documentElement.dataset.motionEffective'),browser=engine.version,windows=count,history=[])
    def capture(i):
        row=dict(closed=i,**inspect(c,p))
        print(row,flush=True)
        result['history'].append(row)
    capture(0)
    for i in range(count):
        p.evaluate("()=>{document.querySelector('#lobbySettings').click();__opened()}")
        p.wait_for_timeout(365 if i<count/2 else 110)
        p.evaluate("()=>document.querySelector('#closeModal').click()")
        p.wait_for_timeout(286 if i<count/2 else 104)
        if i+1 in (1,count//2,count):capture(i+1)
    if exercise:
        result['keyboard']=shortcuts(p)
        capture(count+2)
    result['errors']=p.faults
    if trace:trace(c)
    c.detach()
    p.context.close()
    return result

if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('out',type=Path)
    cli.add_argument('--public',type=Path,default=HERE/'public')
    cli.add_argument('--cycles',type=int,default=18)
    cli.add_argument('--mode',choices=['normal','disabled','full'],default='normal')
    cli.add_argument('--keyboard',action='store_true')
    cli.add_argument('--desktop',action='store_true')
    a=cli.parse_args()
    with Fixture(public=a.public,turn=False) as f,browser(False) as app:
        stats=run(f.origin,app,a.mode,a.cycles,exercise=a.keyboard,desktop=a.desktop)
    a.out.write_text(json.dumps(stats,indent=2,ensure_ascii=False)+'\n')
    assert not stats['errors']
    assert all(x['open']==0 and x['retained']==0 for x in stats['history'])

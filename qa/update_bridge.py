"""IPC contract exercised against a recorded API shape, no native installer call.
This adapter is only installed by Playwright in a local disposable document."""
import argparse,json
from pathlib import Path
from fixture import Fixture
from local import browser,client,open_lobby,until,create
from preferences_clients import pref

bridge="""async()=>{
  const {installAppUpdateCard}=await import((document.documentElement.dataset.nextSlot?'/'+document.documentElement.dataset.nextSlot:'')+'/app-update.js');
  const {icon}=await import((document.documentElement.dataset.nextSlot?'/'+document.documentElement.dataset.nextSlot:'')+'/next/icons.js');
  const flags={autoCheckUpdates:true,autoInstallUpdates:true,unrelated:9};
  const bus=new Set();
  let current=null;
  const qa=window.__upgrade={
    calls:0,starts:0,flags,errors:[],
    state(status,extra={}){current={status,version:'17.0.42',...extra};for(const fn of bus)fn(current)},
    get active(){return Boolean(document.querySelector('#leave,.join-progress'))},
    count:()=>bus.size,
  };
  const pending=new Promise(resolve=>qa.finishOld=()=>resolve({status:'up-to-date'}));
  let n=0;
  const ipc={
    onUpdateState(fn){bus.add(fn);return ()=>bus.delete(fn)},
    getUpdateState:async()=>n++?current:pending,
    getUpdateDiagnostics:async()=>({currentVersion:'17.0.41',state:current,keyPresent:true,exeWritable:true}),
    getSettings:async()=>({...flags}),
    setSettings:async obj=>{Object.assign(flags,obj);return {...flags};},
    checkForUpdates:async()=>current,
    async installUpdate(){qa.calls++;return false;},
    async openUpdateInstaller(){qa.starts++},
  };
  window.voxoraDesktop=ipc;
  qa.card=installAppUpdateCard({desktop:ipc,icon,inRoom:()=>qa.active,toast:(t,k)=>qa.errors.push([t,k]),grace:1200});
}"""
def run(f,b):
    p=client(b)
    open_lobby(p,f.origin)
    p.evaluate(bridge)
    p.evaluate("""()=>{
        __upgrade.state('downloading',{progress:0.1,size:4194304,downloaded:419430});
        __upgrade.finishOld();
    }""")
    p.wait_for_selector('.app-update-card .app-update-bar[aria-valuenow="10"]')
    p.click('#lobbySettings')
    pref(p,'updates')
    p.wait_for_selector('.vx-updater-progress')
    checks=p.evaluate("""()=>{
      const root=document.querySelector('.vx-updater-box'),card=document.querySelector('.app-update-card');
      const toggle=root.querySelector('[data-vx-pref]');
      toggle.focus();root.querySelector('details').open=true;
      for(let i=0;i<=100;i++)__upgrade.state('downloading',{progress:i/100,size:1000000,downloaded:i*10000});
      return [toggle===document.activeElement,root.isConnected,card.isConnected,root.querySelector('details').open,
        ...[root,card].map(el=>el.querySelector('[role=progressbar]').ariaValueNow==='100')];
    }""")
    assert all(checks),checks
    p.evaluate("__upgrade.state('verifying')")
    assert p.locator('.vx-updater-history').first.evaluate('d=>d.open')
    # The native preference and pending install share one guard.
    p.locator('[data-vx-pref=autoInstallUpdates]').evaluate('b=>b.click()')
    until(p,"()=>!__upgrade.flags.autoInstallUpdates")
    p.evaluate("__upgrade.state('ready',{notes:'<b>literal</b>'})")
    p.wait_for_selector('[data-up-install]')
    p.wait_for_timeout(1650)
    assert p.evaluate("__upgrade.calls===0 && __upgrade.flags.unrelated===9")
    assert p.locator('.app-update-card small').inner_text().endswith('<b>literal</b>')
    for width,height in [(1440,900),(1060,744),(364,610),(320,512)]:
        p.set_viewport_size({'width':width,'height':height})
        p.wait_for_timeout(130)
        for sel in ['.app-update-card','.vx-updater-box']:
            dims=p.locator(sel).evaluate("e=>[e.scrollWidth,e.clientWidth]")
            assert dims[0]<=dims[1]+2,(width,sel,dims)
    p.set_viewport_size({'width':1440,'height':900})
    p.click('[data-up-later]')
    p.evaluate("__upgrade.state('ready')")
    assert not p.locator('.app-update-card').count()
    p.locator('[data-vx-pref=autoInstallUpdates]').evaluate('b=>b.click()')
    until(p,"()=>__upgrade.flags.autoInstallUpdates")
    p.keyboard.press('Escape')
    until(p,"()=>__upgrade.count()===1")
    # A real active room, no installer will be invoked by the test adapter.
    create(p,'Разговор','Марина')
    p.evaluate("__upgrade.state('ready',{version:'17.0.43'})")
    p.wait_for_timeout(2410)
    assert p.evaluate('__upgrade.active && !__upgrade.calls')
    p.evaluate("__upgrade.state('needs-setup',{version:'17.0.43'})")
    p.click('[data-up-setup]')
    assert p.evaluate('__upgrade.starts===0')
    p.evaluate("__upgrade.state('ready',{version:'17.0.43'})")
    p.click('#leave')
    p.wait_for_selector('main.classic-lobby')
    until(p,"()=>__upgrade.calls===1",7000)
    # The adapter declined. Never loop auto-install on failure.
    p.wait_for_timeout(3100)
    assert p.evaluate('__upgrade.calls===1 && !__upgrade.active && __upgrade.errors.length>0')
    p.evaluate("__upgrade.state('ready',{version:'18.0.0'})")
    assert p.locator('.app-update-card').get_attribute('data-state')=='error'
    p.evaluate("""()=>{
      __upgrade.card.dispose();
      __upgrade.state('ready');
    }""")
    assert p.evaluate("__upgrade.count()===0 && !document.querySelector('.app-update-card')")
    assert not p.faults,p.faults
    return dict(bridge='Playwright contract adapter only',oldPollIgnored=True,progressPushes=101,
        stableFocusAndNodes=all(checks),widths=[1440,1060,364,320],manualNoInstall=True,dismissed=True,
        duringRoomInvocations=0,afterRoomInvocations=1,repeatedRejectedInstall=0,
        savedPreferences=True,unsupportedVersionBlocked=True,listenersAfterDispose=0,actualInstallation=False)
if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('out',type=Path)
    args=ap.parse_args()
    with Fixture() as f,browser() as b:
        result=run(f,b)
        print(result)
        args.out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')

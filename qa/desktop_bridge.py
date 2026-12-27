"""Windows server view contract only. No OS API, installation or nonlocal network."""
import argparse,json
from pathlib import Path
from fixture import Fixture
from local import browser,client,open_lobby,until

adapter="""()=>{
  const config={closeToTray:true,startAtLogin:false,notifications:true,startMinimized:false,
    autoCheckUpdates:true,autoInstallUpdates:false,extra:10};
  let servers=[
   {name:'Студия',url:'https://5.16.20.122'},
   {name:'Запись звука',url:'https://audio.example',unread:true},
   {name:'Редакция',url:'http://127.0.0.1:2000',active:true}];
  const test=window.qaBridge={changes:[],config,deny:false,get list(){return servers}};
  window.voxoraDesktop={
    desktop:true,
    getConnection:async()=>({mode:'remote',url:servers.at(-1).url}),
    getServers:async()=>({local:{active:false},servers}),
    useLocalServer:async()=>{test.changes.push('local');return {ok:false}},
    renameServer:async(url,name)=>{servers.find(s=>s.url===url).name=name},
    removeServer:async url=>{servers=servers.filter(s=>s.url!==url)},
    connectToServer:async target=>{test.changes.push(target);return {ok:false}},
    getSettings:async()=>({...config}),
    setSettings:async next=>{
      if(test.deny)return false;
      await new Promise(r=>setTimeout(r,50));
      Object.assign(config,next);return {...config};
    }
  };
}"""

def run(f,b):
    p=client(b)
    open_lobby(p,f.origin)
    p.evaluate(adapter)
    p.click('#lobbyServer')
    p.wait_for_selector('.vn-host-row')
    assert p.locator('.vn-host-row').count()==4
    assert '5.16.20.122' not in p.locator('.desktop-server-modal').inner_text()
    assert 'veynelo.ru' in p.locator('.desktop-server-modal').inner_text()
    p.click('[data-row="1"] [data-server-go]')
    assert p.evaluate("qaBridge.changes[0]==='https://veynelo.ru'")
    p.click('[data-row="2"] [data-server-rename]')
    p.fill('.vn-host-edit input','Моя студия')
    p.press('.vn-host-edit input','Enter')
    p.wait_for_selector('.vn-host-name b:text("Моя студия")')
    p.click('[data-row="2"] [data-server-remove]')
    p.click('[data-cancel]')
    assert p.evaluate('qaBridge.list.length===3')
    p.click('[data-row="2"] [data-server-remove]')
    p.click('[data-remove]')
    until(p,'()=>qaBridge.list.length===2')
    p.click('.desktop-server-other summary')
    for address,target in [
        ('10.0.0.7:9987','10.0.0.7:9987'),
        ('http://5.16.20.122/room/тест','https://veynelo.ru/room/тест'),
        ('https://5.16.20.122.example','https://5.16.20.122.example')]:
        p.fill('#desktopServerUrl',address)
        p.click('#desktopConnectRemote')
        p.wait_for_selector('#desktopServerError')
        assert p.evaluate("qaBridge.changes.at(-1)")==target
    p.fill('#desktopServerUrl','file:///invalid')
    p.click('#desktopConnectRemote')
    assert p.evaluate('qaBridge.changes.length===4')
    p.click('#desktopUseLocal')
    assert p.evaluate("qaBridge.changes.at(-1)==='local'")
    geometry=[]
    for tab in ['server','app']:
        p.click('#vnHostTabs [data-option='+tab+']')
        for w,h in [(1280,720),(960,604),(420,680),(320,500)]:
            p.set_viewport_size({'width':w,'height':h})
            p.wait_for_timeout(200)
            result=p.locator('.desktop-server-modal').evaluate("""el=>{
              const r=el.getBoundingClientRect();
              const clip=[...el.querySelectorAll('.vn-host-body,[data-host-tab],.vn-host-name,button')].filter(
               b=>b.clientWidth && b.scrollWidth>b.clientWidth+2).map(n=>n.id||n.className);
              return [r.x,r.y,r.right,r.bottom,clip];
            }""")
            assert result[0]>=0 and result[1]>=0 and result[2]<=w+1 and result[3]<=h+1 and not result[4],(w,tab,result)
            geometry.append([w,h,tab])
    p.set_viewport_size({'width':1280,'height':780})
    p.evaluate("""()=>{
      document.querySelector('#desktopStartAtLogin').click();
      document.querySelector('#desktopCloseToTray').click();
    }""")
    until(p,'()=>qaBridge.config.startAtLogin && !qaBridge.config.closeToTray')
    assert p.evaluate("!qaBridge.config.autoInstallUpdates && qaBridge.config.autoCheckUpdates && qaBridge.config.extra===10")
    p.evaluate('qaBridge.deny=true')
    p.click('#desktopNotifications')
    p.wait_for_selector('#desktopSettingsStatus:text("отменено")')
    assert p.is_checked('#desktopNotifications')
    p.click('#autojoinToggle')
    assert p.evaluate("localStorage.getItem('voxora-autojoin')==='1'")
    p.keyboard.press('Escape')
    until(p,"()=>!document.querySelector('.desktop-server-modal')")
    assert p.evaluate("document.activeElement.id==='lobbyServer'")
    assert not p.faults,p.faults
    return dict(platform='UI protocol with Playwright adapter, no Windows runtime',layouts=geometry,
        nativeWriteAndReadback=True,preservesUpdater=True,deniedChangeRolledBack=True,concurrentSwitches=2,
        serverListActions=['rename','remove','cancel removal','local','connect'],
        displaysDomain=True,customServersUnchanged=True,invalidInputBlocked=True,restoresFocus=True)

if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('out',type=Path)
    args=ap.parse_args()
    with Fixture() as f,browser(speech=False) as b:
        result=run(f,b)
        print(result)
        args.out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')

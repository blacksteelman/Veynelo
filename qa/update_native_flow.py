"""Load the app's normal bootstrap and update watchers against local IPC contracts."""
import argparse,json
from pathlib import Path
from fixture import Fixture
from local import browser,client,open_lobby,until
from chat_clients import topic,enter,sent
from stage_clients import save

ADAPTER="""(()=>{
  const changes=new Set();
  let current={status:'up-to-date'};
  const version='17.0.43';
  const qa=window.__updateProbe={calls:0,push(status,extra={}){
    current={status,version,...extra};changes.forEach(f=>f(current));
  }};
  window.voxoraDesktop={
    onUpdateState:f=>{changes.add(f);return ()=>changes.delete(f)},
    getUpdateState:async()=>current,
    getSettings:async()=>({autoCheckUpdates:true,autoInstallUpdates:true}),
    installUpdate:async()=>{qa.calls++;return true},
    getUpdateDiagnostics:async()=>({currentVersion:'17.0.41',state:current})
  };
})()"""

def check(f,b,shots):
    p=client(b,prefs={'voxora-name':'Сергей'})
    p.add_init_script(script=ADAPTER)
    open_lobby(p,f.origin)
    topic(p)
    p.fill('.channel-composer textarea','Сегодня в 20:00 начнём разбирать новую запись.')
    p.evaluate("__updateProbe.push('ready')")
    until(p,"()=>document.querySelector('.app-update-card small')?.textContent.includes('сообщением')")
    geometry=[]
    for w,h in [(1440,900),(1050,750),(768,420),(390,700),(320,490)]:
        p.set_viewport_size(dict(width=w,height=h))
        p.wait_for_timeout(320)
        measurement=p.evaluate('''()=>{
          const card=document.querySelector('.app-update-card'),submit=document.querySelector('.channel-send');
          const top=card.getBoundingClientRect(),r=submit.getBoundingClientRect();
          const button=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
          const list=document.querySelector('.channel-list').getBoundingClientRect();
          return {width:innerWidth,insideHeader:top.bottom<=list.top+1&&top.y>=0,
            sendAvailable:r.bottom<=innerHeight&&submit.contains(button),
            horizontalOverflow:card.scrollWidth-card.clientWidth,listHeight:Math.round(list.height)};
        }''')
        geometry.append(measurement)
        print(measurement,flush=True)
        if w in (1440,320):save(p,shots,'update-editor'+('' if w==1440 else '-320'))
    p.set_viewport_size(dict(width=1440,height=900))
    assert all(m['sendAvailable'] and m['insideHeader'] and m['horizontalOverflow']<2 and m['listHeight']>=48 for m in geometry)

    p.wait_for_timeout(5870)
    result={'geometry':geometry,'type':'IPC adapter in a real app page, no executable installer','callsDuringEditing':p.evaluate('__updateProbe.calls')}
    assert result['callsDuringEditing']==0
    p.click('.channel-send');sent(p)
    p.click('.channel-top [data-close]')
    until(p,"()=>Boolean(document.querySelector('[data-up-remain]'))")
    save(p,shots,'update-countdown')
    # Interrupt the countdown inside the normal connect panel.
    p.click('#newRoomRail')
    until(p,"()=>document.querySelector('.app-update-card small')?.textContent.includes('микрофона')")
    p.wait_for_timeout(5560)
    result['callsDuringPreparation']=p.evaluate('__updateProbe.calls')
    assert result['callsDuringPreparation']==0
    p.click('#closeLobbyConnect')
    until(p,"()=>__updateProbe.calls===1",timeout=9700)
    result['invocationAfterIdle']=True
    p.evaluate("__updateProbe.push('installing')")
    p.wait_for_selector('.app-update-card[data-state=installing]')
    p.evaluate("__updateProbe.push('error',{error:'Обновление не удалось установить.'})")
    p.wait_for_selector('.app-update-card[data-state=error]')
    p.evaluate("__updateProbe.push('ready')")
    p.wait_for_selector('[data-up-install]')
    p.wait_for_timeout(5720)
    result['noAutomaticLoopOnInstallError']=p.evaluate('__updateProbe.calls')==1
    p.click('[data-up-install]')
    until(p,"()=>__updateProbe.calls===2")
    result['explicitRetryWorks']=True
    result['errors']=p.faults
    assert not p.faults and result['noAutomaticLoopOnInstallError']
    return result

if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('out',type=Path)
    cli.add_argument('--shots',type=Path)
    o=cli.parse_args()
    with Fixture(turn=False) as f,browser(speech=False) as b:
        result=check(f,b,o.shots)
    print(result,flush=True)
    o.out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')

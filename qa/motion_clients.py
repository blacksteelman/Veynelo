"""Real UI events. Never alter the application's CSS or intercept its API."""
import argparse, json
from pathlib import Path
from fixture import Fixture
from local import browser,client,open_lobby,until,create,join,wait_audio
from chat_clients import topic,enter,sent
from stage_clients import artwork,artist,save

def motion(p):
    return p.evaluate("""()=>({
      choice:document.documentElement.dataset.motionMode,
      effective:document.documentElement.dataset.motionEffective,
      active:document.getAnimations().filter(a=>a.playState==='running').map(a=>a.id||a.animationName||a.transitionProperty),
      ghosts:document.querySelectorAll('.vn-close-surface,.vx-ghost').length
    })""")

def click(p,what):
    p.locator(what).first.click()
def menu(p):
    el=p.locator('.vn-context')
    el.wait_for(state='visible')
    p.wait_for_timeout(200)
    el.evaluate("""m=>{
      const {top:t,left:l,right:r,bottom:b}=m.getBoundingClientRect();
      if(t<0||l<0||r>innerWidth||b>innerHeight)throw Error('menu outside window');
      if(!m.contains(document.activeElement))throw Error('menu has no keyboard focus');
    }""")
    return el

def run(f,b,where):
    s={'modes':[]}
    pictures=artwork(b)
    p=artist(b,pictures)
    open_lobby(p,f.origin)
    for mode in ('disabled','minimal','full','balanced'):
        click(p,'#lobbySidebarProfile')
        click(p,'[data-studio-tab=interface]')
        p.select_option('[data-design=motionMode]',mode)
        click(p,'#applyAppearanceButton')
        p.wait_for_selector('.profile-studio-bg',state='detached')
        assert p.evaluate("document.activeElement.id")== 'lobbySidebarProfile'
        p.reload()
        p.wait_for_selector('#lobbySidebarProfile')
        p.wait_for_timeout(300)
        main=motion(p)
        assert main['choice']==mode and main['effective']==mode,main
        assert not main['ghosts']
        click(p,'#lobbySettings')
        current=motion(p)
        if mode=='disabled':assert not current['active'],current
        if mode=='minimal':assert 'vn-arrival' not in current['active']
        assert p.evaluate("document.querySelector('.modal-bg').contains(document.activeElement)")
        p.keyboard.press('Escape')
        p.wait_for_selector('.modal-bg',state='detached')
        p.wait_for_timeout(240)
        assert not motion(p)['ghosts'],[mode,motion(p)]
        s['modes'].append([mode,current['active']])
    p.emulate_media(reduced_motion='reduce')
    until(p,"()=>document.documentElement.dataset.motionEffective==='disabled'")
    click(p,'#lobbySettings')
    assert not motion(p)['active']
    p.keyboard.press('Escape')
    p.emulate_media(reduced_motion='no-preference')
    until(p,"()=>document.documentElement.dataset.motionEffective==='balanced'")
    s['systemReducedThenRestored']=True
    s['rapid']=p.evaluate("""()=>{
      const samples=[];
      for(let i=0;i<12;i++){
       document.getElementById('lobbySettings').click();
       const at=performance.now();
       document.getElementById('closeModal').click();
       samples.push(Math.round((performance.now()-at)*100)/100);
      }
      return samples;
    }""")
    p.wait_for_timeout(320)
    assert motion(p)['ghosts']==0 and not p.locator('.modal-bg').count()
    channel=p.locator('[data-channel-open=general]').first
    channel.focus()
    p.keyboard.press('Shift+F10')
    menu(p)
    p.keyboard.press('End')
    assert p.evaluate("document.activeElement.textContent")=='Найти сообщение'
    p.keyboard.press('Home')
    p.keyboard.press('Escape')
    assert p.evaluate("document.activeElement.matches('[data-channel-open=general]')")
    channel.click(button='right')
    menu(p)
    save(p,where,'06-channel-menu')
    p.keyboard.press('Enter')
    until(p,"()=>document.querySelector('.channel-sheet')?.dataset.stream==='live'")
    v='Проверим настройки звука перед началом?'
    enter(p,v)
    sent(p)
    own=p.locator('.channel-list article.own[data-mid]').last
    own.wait_for()
    own.click(button='right')
    actions=menu(p)
    actions.get_by_text('Редактировать').click()
    until(p,"v=>document.querySelector('.channel-composer textarea').value===v",arg=v)
    v='Проверим микрофоны перед началом?'
    enter(p,v)
    sent(p)
    q=artist(b,pictures,1,prefs={'voxora-name':'Марк'})
    open_lobby(q,f.origin)
    topic(q)
    q.get_by_text(v,exact=True).last.wait_for()
    q.locator('.channel-list article[data-mid]').last.click(button='right')
    other=menu(q)
    labels=other.locator('[role=menuitem]').all_text_contents()
    assert 'Редактировать' not in labels and 'Удалить' not in labels,labels
    s['chatMenu']={'editAcknowledged':True,'otherActions':labels}
    q.keyboard.press('Escape')
    p.reload();q.reload()
    p.wait_for_selector('#newRoomRail')
    create(p)
    join(q,p.url)
    wait_audio(p)
    p.click('#vnViews [data-option=grid]')
    p.wait_for_timeout(300)
    p.locator('.person-card[data-local=false] .vn-user-title').click(button='right')
    pop=menu(p)
    save(p,where,'07-person-menu')
    pop.get_by_text('Заглушить у себя').click()
    until(p,"()=>document.querySelector('[data-volume]').value==='0'")
    p.locator('.person-card[data-local=false] .vn-user-title').click(button='right')
    menu(p).get_by_text('Вернуть звук').click()
    until(p,"()=>+document.querySelector('[data-volume]').value>0")
    s['participantMenuMuteRestored']=True
    before=p.get_attribute('#mute','aria-pressed')
    for n in range(4):p.click('#mute')
    p.wait_for_timeout(260)
    assert p.get_attribute('#mute','aria-pressed')==before
    assert p.locator('#mute .vn-slash').count()==1
    assert p.locator('#mute .vn-slash').evaluate("s=>s.getAnimations().length===0")
    s['interruptions']=4
    s['errors']=p.faults+q.faults
    assert not s['errors'],s['errors']
    return s

if __name__=='__main__':
    a=argparse.ArgumentParser()
    a.add_argument('output',type=Path)
    a.add_argument('--shots',type=Path)
    opt=a.parse_args()
    with Fixture() as f,browser() as b:
        result=run(f,b,opt.shots)
        opt.output.write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')
        print(result)

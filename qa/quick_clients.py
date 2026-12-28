"""Ctrl+K over a real room, accounts, channel and contacts.
The final stress case passes in-memory strings directly to the mounted
switcher to measure scrolling, without creating any fake users on the server.
"""
import argparse,json
from pathlib import Path
from fixture import Fixture
from local import browser,create,join,wait_audio,until
from stage_clients import artwork,save
from chat_clients import record,live,enter,sent,textrow
from contacts_clients import people,boot,SIZES

SEARCH='#commandSearch'
WIN='.vn-switcher'
def show(p,text=''):
    p.keyboard.press('Control+k')
    p.wait_for_selector(SEARCH+':focus')
    if text:p.fill(SEARCH,text)
    return p.locator('.vn-jump.selected')
def choose(p,text):
    row=show(p,text)
    assert row.is_visible(),text
    p.keyboard.press('Enter')
    p.wait_for_selector(WIN,state='detached')

CHECK="""()=>{
 const bounds=document.querySelector('.vn-switcher').getBoundingClientRect();
 const errors=[];
 if(bounds.x<-.51||bounds.right>innerWidth+.51||bounds.y<-.51||bounds.bottom>innerHeight+.51)errors.push('bounds');
 const list=document.querySelector('#commandList');
 if(!list.hidden&&list.clientHeight<56)errors.push('too short');
 const selector='.vn-query,.vn-query-actions,.vn-query-meta,.vn-jump,button:not([hidden])';
 for(const node of document.querySelector('.vn-switcher').querySelectorAll(selector)){
   if(!node.clientWidth)continue;
   if(node.scrollWidth>node.clientWidth+1)errors.push('width '+(node.className||node.id));
   if(node.scrollHeight>node.clientHeight+1)errors.push('height '+(node.className||node.id));
   const box=node.getBoundingClientRect();
   if(box.left<bounds.left-1||box.right>bounds.right+1)errors.push('x '+(node.className||node.id));
   if(!node.matches('button'))continue;
   if(node.closest('#commandList')&&(box.y<list.getBoundingClientRect().y||box.bottom>list.getBoundingClientRect().bottom))continue;
   const hit=document.elementFromPoint(box.x+box.width/2,box.y+box.height/2);
   if(!node.contains(hit))errors.push('covered '+(node.className||node.id));
 }
 return [innerWidth,innerHeight,list.clientHeight,errors];
}"""
def stress(p):
    n=2800
    r=p.evaluate("""async n=>{
      const {showQuick}=await import((document.documentElement.dataset.nextSlot?'/'+document.documentElement.dataset.nextSlot:'')+'/next/quick.js');
      const names=Array.from({length:n},(_,i)=>({group:'people',title:'Метка '+i,iconName:'users',hint:'выбор',run(){}}));
      names[1].title='<svg onload="window.unwanted=1"> & >';
      window.subscriptions=0;
      const a=performance.now();
      showQuick({commands:names,mailbox:{subscribe(){++window.subscriptions;return ()=>--window.subscriptions;}},
        valid:()=>true,failed(){throw new Error("unexpected action")},findMessages(){}});
      return [+((performance.now()-a).toFixed(1)),document.querySelectorAll('.vn-jump').length];
    }""",n)
    assert p.locator('.vn-jump b svg').count()==0 and not p.evaluate('()=>!!window.unwanted')
    p.keyboard.press('End')
    for w,h in [(1366,768),(360,600),(2560,1440)]:
        p.set_viewport_size(dict(width=w,height=h))
        p.wait_for_timeout(170)
        dims=p.evaluate("""()=>{
          const query=document.querySelector('#commandSearch');
          const first=document.querySelector('.vn-jump[aria-selected=true]');
          const list=document.querySelector('#commandList');
          const r=first.getBoundingClientRect(),bounds=list.getBoundingClientRect();
          return [query.getAttribute('aria-activedescendant')===first.id,+first.getAttribute('aria-posinset'),
            document.querySelectorAll('.vn-jump').length,r.bottom<=bounds.bottom+1&&r.top>=bounds.top-1];
        }""")
        assert dims[0] and dims[1]==n and dims[2]<=17 and dims[3],dims
    p.keyboard.press('ArrowDown')
    assert p.get_attribute(SEARCH,'aria-activedescendant')=='vnJump0'
    p.evaluate("document.querySelector('.vn-quick').remove()")
    assert p.evaluate('window.subscriptions')==0
    return dict(input=n,initialMounted=r[1],setupMs=r[0],wrap=True,escaped=True,detached=True)
def run(f,b,shots):
    pics=artwork(b)
    team=people(f.origin,pics)
    p,q=[boot(b,f,pics,peer,i) for i,peer in enumerate(team[:2])]
    report={'method':'Two Chromium clients with accounts, four friends, group, channel, live TURN voice. Extra strings only in stress().','layouts':[]}
    row=show(p,'/Плотность интерфейса')
    assert row.inner_text().startswith('Плотность интерфейса')
    p.keyboard.press('Enter')
    p.wait_for_selector('#vnDensity')
    p.keyboard.press('Escape')
    p.wait_for_selector('.vn-preferences',state='detached')
    record(report,'lobbyDirectSetting')
    create(p,'Клуб настольных игр','Алина')
    join(q,p.url,'Марк')
    for page in [p,q]:wait_audio(page)
    p.focus('#vnCommands')
    row=show(p,'@Марк')
    assert 'громкость и профиль' in row.inner_text() and p.locator('.vn-jump').count()==2
    p.fill(SEARCH,'@')
    p.mouse.move(0,0)
    save(p,shots,'quick-people',400)
    p.fill(SEARCH,'@чернышева')
    assert 'Чернышёва' in row.inner_text()
    p.keyboard.press('Escape')
    p.wait_for_selector('#vnCommands:focus')
    record(report,'peopleAndFocusRestore')
    choose(p,'@Марк')
    p.wait_for_selector('.participant-inspector')
    p.keyboard.press('Escape')
    p.wait_for_selector('.participant-inspector',state='hidden')
    choose(p,'>плитки')
    p.wait_for_selector('.person-card')
    row=show(p,'rheu')
    assert 'Круг' in row.inner_text() and 'раскладка' in p.inner_text('.vn-query-meta')
    p.keyboard.press('Enter')
    p.wait_for_selector('.live-field .field-avatar')
    assert p.evaluate("localStorage.getItem('voxora-room-view')")=='field'
    record(report,'gridToOrbit')
    choose(p,'/шумоподавление')
    p.wait_for_selector('.noise-level [aria-checked=true]:focus')
    p.keyboard.press('Escape')
    p.wait_for_selector('.vn-preferences',state='hidden')
    record(report,'voiceSettingKeepsChoice')
    choose(p,'>включить ptt')
    assert p.get_attribute('#vnPTT','aria-pressed')=='true'
    show(p,'>включить микрофон')
    assert p.locator('.vn-query-empty').is_visible()
    p.click('[data-quick-clear]')
    p.fill(SEARCH,'>выключить ptt')
    p.keyboard.press('Enter')
    assert p.get_attribute('#vnPTT','aria-pressed')=='false'
    record(report,'pttPolicy')
    show(p)
    for key in ('Tab','Tab','End'):
        p.keyboard.press(key)
    assert p.locator('[data-quick-group=option]:focus').count()
    p.keyboard.press('ArrowDown')
    p.keyboard.press('PageDown')
    assert p.get_attribute(SEARCH,'aria-activedescendant')!='vnJump0'
    p.keyboard.press('Home')
    assert p.get_attribute(SEARCH,'aria-activedescendant')=='vnJump0'
    p.fill(SEARCH,'#круг')
    p.click('[data-query-other]')
    assert p.locator('.vn-jump.selected b').inner_text()=='Круг'
    record(report,'scopesAndKeys')
    p.fill(SEARCH,'/')
    p.wait_for_timeout(360)
    for w,h in SIZES:
        p.set_viewport_size(dict(width=w,height=h))
        p.wait_for_timeout(140)
        report['layouts'].append(p.evaluate(CHECK))
        if w==390:save(p,shots,'quick-narrow')
    p.set_viewport_size(dict(width=1440,height=900))
    p.fill(SEARCH,'/звук')
    save(p,shots,'quick-audio')
    p.keyboard.press('Escape')
    choose(p,'#общий')
    live(p)
    msg='Встречаемся в субботу'
    enter(p,msg);sent(p);textrow(p,msg).wait_for()
    p.keyboard.press('Escape')
    p.wait_for_selector('.channel-sheet',state='hidden')
    show(p,'субботу')
    p.keyboard.press('Control+Enter')
    p.wait_for_selector('[data-gs-q]')
    assert p.input_value('[data-gs-q]')=='субботу'
    p.locator('.global-search-results').get_by_text(msg,exact=False).first.wait_for()
    record(report,'serverHistoryFromLocalSearch')
    p.keyboard.press('Escape')
    p.wait_for_selector('.global-search-results',state='hidden')
    wait_audio(q)
    record(report,'boundedOptions',stress(p))
    report['faults']=p.faults+q.faults
    return report

if __name__=='__main__':
    arg=argparse.ArgumentParser()
    arg.add_argument('output',type=Path);arg.add_argument('--shots',type=Path)
    opt=arg.parse_args()
    with Fixture() as f,browser() as b:report=run(f,b,opt.shots)
    opt.output.write_text(json.dumps(report,ensure_ascii=False,indent=1)+'\n')
    assert not report['faults']
    assert all(not row[-1] for row in report['layouts']),[x for x in report['layouts'] if x[-1]]

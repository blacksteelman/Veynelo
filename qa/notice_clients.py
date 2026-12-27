"""Server-backed notifications, private chat and actual virtual-monitor capture.
Only the recipient's native notify IPC boundary is a Playwright test adapter.
"""
import argparse,json,secrets
from pathlib import Path
from fixture import Fixture
from local import browser,open_lobby,create,join,wait_audio,until
from stage_clients import artwork,artist,save
from social_clients import sign,request
from chat_clients import live,enter,record,sent,topic,textrow
from preferences_clients import pref
from video_clients import start,watch

SIZES=[(1440,900),(1920,1080),(1280,680),(1080,570),(960,560),
       (820,450),(790,390),(660,350),(480,710),(390,844),(360,600),(320,550)]
GEOMETRY="""()=> {
 const panel=document.querySelector('#vnNotices'),r=panel.getBoundingClientRect(),list=panel.querySelector('.notify-center-list');
 const errors=[];
 if(r.top<0||r.left<0||r.right>innerWidth||r.bottom>innerHeight)errors.push('viewport');
 if(panel.scrollHeight>panel.clientHeight+1||panel.scrollWidth>panel.clientWidth+1)errors.push('overflow');
 if(list.clientHeight<64)errors.push('short list '+list.clientHeight);
 for(const item of panel.querySelectorAll('button:not([hidden]),h3,.notify-center-text')){
   if(!item.offsetHeight)continue;
   const b=item.getBoundingClientRect();
   if(b.x<r.x||b.right>r.right+.5||item.scrollWidth>item.clientWidth+2)errors.push('width '+(item.id||item.className||item.tagName));
   if(!item.matches('button'))continue;
   if(item.closest('.notify-center-list')&&b.bottom>list.getBoundingClientRect().bottom)continue;
   const hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
   if(!item.contains(hit))errors.push('covered '+item.className+' '+hit?.tagName);
 }
 return [innerWidth,innerHeight,Math.round(list.clientHeight),errors];
}"""

def toggle(p,show=True):
    if p.locator('#vnNotices').is_visible()!=show:p.click('[data-notify-center]')
    p.wait_for_selector('#vnNotices',state='visible' if show else 'detached')

def run(f,b,where):
    result={'method':'Three Chromium contexts, 17.0.41, TURN, virtual monitor. Notify IPC sink instrumented. No OS banner.'}
    art=artwork(b)
    p,q,r=[artist(b,art,i,prefs={'voxora-name':n}) for i,n in enumerate(['Алина','Марк','Лев'])]
    for page in [p,q,r]:page.set_default_timeout(21000)
    p.add_init_script("window.handoff=[];window.voxoraDesktop={notify:x=>window.handoff.push(x)}")
    for page,name in [(p,'Алина'),(q,'Марк')]:
        open_lobby(page,f.origin)
        sign(page,name,secrets.token_urlsafe(22))
    request(q,p,'Алина')
    topic(q)
    mention='@Алина, у нас поменялось расписание репетиций'
    enter(q,mention);sent(q)
    until(p,"()=>handoff.some(x=>x.kind==='mention')")
    q.click('[data-friend]')
    live(q)
    for line in ['В наушниках стало заметно лучше','Завтра встречаемся в студии. Начнём в восемь?']:
        enter(q,line);sent(q)
    until(p,"()=>handoff.filter(x=>x.kind==='dm').length===2")
    p.bring_to_front()
    toggle(p)
    toggle(p,False)
    p.focus('[data-notify-center]')
    p.keyboard.press('Enter')
    p.wait_for_selector('#vnNotices')
    p.wait_for_timeout(450)
    p.keyboard.press('ArrowDown')
    assert p.locator('[data-nc-item]:focus').count()
    p.keyboard.press('Escape')
    assert p.locator('[data-notify-center]:focus').count()
    record(result,'keyboard')
    toggle(p)
    p.mouse.move(660,378)
    save(p,where,'activity-inbox',delay=450)
    dims=[]
    for w,h in SIZES:
        p.set_viewport_size({'width':w,'height':h})
        p.wait_for_timeout(350)
        toggle(p)
        p.wait_for_timeout(210)
        row=p.evaluate(GEOMETRY)
        dims.append(row)
        if row[-1]:print('layout',row,flush=True)
        if w in (320,820):save(p,where,'activity-inbox-'+str(w))
    result['layouts']=dims
    p.set_viewport_size({'width':1440,'height':900})
    p.wait_for_timeout(450)
    toggle(p)
    p.click('#vnNoticeFilter [data-option=dm]')
    assert p.locator('[data-nc-item]').count()==2
    p.click('#vnNoticeFilter [data-option=new]')
    before=p.locator('[data-nc-item]').count()
    p.locator('[data-nc-read]').first.click()
    assert p.locator('[data-nc-item]').count()==before-1
    p.click('[data-nc-clear]')
    p.keyboard.press('Escape')
    assert p.locator('#vnNotices').is_visible()
    p.locator('[data-nc-item]').filter(has_text=mention).first.click()
    live(p)
    textrow(p,mention).and_(p.locator('.is-found')).wait_for()
    record(result,'mentionLeadsToExactMessage')
    p.click('.channel-top [data-close]')
    p.click('#lobbySettings')
    pref(p,'interface')
    p.select_option('#vnNoticePrivacy','always')
    p.click('#closeModal')
    p.reload()
    p.wait_for_selector('[data-friend]')
    toggle(p)
    assert mention not in p.locator('#vnNotices').inner_text()
    assert p.locator('[data-nc-private]').is_visible()
    toggle(p,False)
    p.click('#lobbySettings')
    pref(p,'interface')
    assert p.input_value('#vnNoticePrivacy')=='always'
    p.select_option('#vnNoticePrivacy','auto')
    p.click('#closeModal')
    record(result,'overrideSurvivesReload')
    create(p,'Вечерняя сессия','Алина')
    join(r,p.url,'Лев')
    for page in (p,r):wait_audio(page,25000)
    p.bring_to_front()
    start(p,720,30)
    watch(r)
    record(result,'remoteDecodes')
    private='Личный план выступления'
    enter(q,private);sent(q)
    until(p,"()=>handoff.some(x=>x.kind==='dm')")
    items=p.evaluate("handoff.filter(x=>x.kind==='dm')")
    assert items[-1]['title']=='VEYNELO' and items[-1]['body']=='Личное сообщение'
    assert 'Марк' not in str(items) and private not in str(items)
    assert private not in p.locator('body').inner_text()
    toggle(p)
    panel=p.locator('#vnNotices')
    assert p.locator('[data-nc-private]').is_visible()
    assert 'Марк' not in panel.inner_html() and private not in panel.inner_html()
    save(p,where,'activity-screen-private')
    record(result,'notificationDomAndIpcMaskedDuringLiveScreen')
    toggle(p,False)
    p.click('#shareScreen')
    p.wait_for_selector('#screenStage video',state='detached')
    toggle(p)
    p.locator('[data-nc-item]').filter(has_text=private).first.click()
    live(p);textrow(p,private).wait_for()
    record(result,'directMessageVisibleAfterStop')
    toggle(p)
    p.click('[data-nc-all]')
    assert p.locator('[data-nc-all]').is_disabled()
    p.click('[data-nc-clear]')
    p.click('[data-nc-remove]')
    assert not p.locator('[data-nc-item]').count()
    record(result,'markAllAndConfirmClear')
    result['faults']=p.faults+q.faults+r.faults
    return result

if __name__=='__main__':
    arg=argparse.ArgumentParser();arg.add_argument('out',type=Path);arg.add_argument('--shots',type=Path)
    opts=arg.parse_args()
    with Fixture() as f,browser() as b:result=run(f,b,opts.shots)
    opts.out.write_text(json.dumps(result,ensure_ascii=False,indent=1)+'\n')
    assert not result['faults']
    assert all(not d[-1] for d in result['layouts'])

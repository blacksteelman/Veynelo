"""Actual contacts of a disposable 17.0.41 server. Supplemental profiles use
the loopback account API, not simulated entries injected into the DOM.
"""
from pathlib import Path
import argparse,secrets,json
from fixture import Fixture
from local import browser,open_lobby,create,join,wait_audio,until
from chat_clients import live,enter,sent,textrow,record
from social_clients import sign,request,identity,card
from stage_clients import artist,artwork,save
from http_api import Client

def register(origin,name,avatar='',status='',about='',zone=''):
    c=Client(origin,name)
    info=c.post('/api/account/register',dict(password=secrets.token_urlsafe(22)))
    c.id=info['account']['id']
    if avatar:c.post('/api/account/profile',{'profile':{'avatarData':avatar}})
    if status or about or zone:
        c.post('/api/account/card',{'about':about,'status':{'text':status,'until':0} if status else None,'tz':zone})
    return c

def connect(c,b):
    c.post('/api/friends/request',dict(name=b.name))
    b.post('/api/friends/respond',dict(id=c.id,accept=True))

def people(origin,art):
    a=register(origin,'Алина',art[0])
    m=register(origin,'Марк',art[1],'Вечер настольных игр','Веду разговорный клуб по четвергам. Собираемся вечером, иногда до самого утра.','Europe/Moscow')
    l=register(origin,'Лев',art[2],'За рулём')
    s=register(origin,'Соня',art[3],'Делаю обложку для выпуска')
    i=register(origin,'Ирина Чернышёва')
    d=register(origin,'Денис')
    v=register(origin,'Вера')
    for peer in [m,l,s,i]:connect(a,peer)
    a.post('/api/group/create',dict(name='Вечерняя редакция', members=[m.id,s.id]))
    return a,m,l,s,i,d,v

def boot(b,f,pictures,c,index):
    p=artist(b,pictures,index,prefs={'voxora-name':c.name,'voxora-member-key':c.key,'voxora-room-view':'field'})
    p.set_default_timeout(17000)
    open_lobby(p,f.origin)
    p.wait_for_selector('[data-contacts]')
    return p

SIZES=[(3840,2160),(2560,1440),(1920,1080),(1440,900),(1366,768),(1180,620),(980,590),
       (820,480),(742,562),(740,562),(708,454),(660,398),(580,480),(430,760),(390,844),
       (360,662),(320,550),(640,340)]
GEOMETRY="""()=> {
 const panel=document.querySelector('.vn-book'),rect=panel.getBoundingClientRect();
 const issues=[];
 const add=(value)=>{if(!issues.includes(value))issues.push(value)};
 if(rect.x<-1||rect.y<-1||rect.right>innerWidth+1||rect.bottom>innerHeight+1)add('viewport '+[rect.x,rect.y,rect.right,rect.bottom].join(','));
 const nodes=panel.querySelectorAll('header,button,form,.vn-book-index,.vn-book-info,.vn-book-content,.vn-book-detail,.vn-book-rows,.vn-book-split,.vn-book-search,.vn-book-status');
 for(const el of [panel,...nodes]){
   if(!el.clientWidth)continue;
   const name=el.dataset.bookAct||el.dataset.option||el.className||el.tagName;
   const r=el.getBoundingClientRect();
   if(el.clientWidth+1<el.scrollWidth)add('wide '+name);
   if(!['auto','scroll'].includes(getComputedStyle(el).overflowY)&&el.clientHeight+1<el.scrollHeight)add('tall '+name);
   if(el.tagName!=='BUTTON'||el.disabled)continue;
   const parent=el.closest('.vn-book-content,.vn-book-rows');
   if(parent){
     const b=parent.getBoundingClientRect();
     if(r.bottom>b.bottom||r.top<b.top)continue;
   }
   if(!el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))add('pointer '+name);
 }
 return [innerWidth,innerHeight,panel.dataset.reading,issues]
}"""

def probe(p,layouts):
    p.wait_for_timeout(330)
    row=p.evaluate(GEOMETRY)
    if row[-1]:print('geometry',row,flush=True)
    layouts.append(row)

def run(f,b,shots):
    pics=artwork(b)
    a,m,l,s,i,d,v=people(f.origin,pics)
    p,q,r=[boot(b,f,pics,peer,j) for j,peer in enumerate([a,m,l])]
    report={'layouts':[],'method':'Three Playwright contexts. Four extra accounts via HTTP, one shared room and one group, 17.0.41 loopback.'}
    row=lambda name:p.locator('[data-contact]').filter(has_text=name).first
    act=lambda name:'[data-book-act='+name+']'
    book='[data-contacts]'
    p.click(book)
    search='.vn-book-search input'
    p.fill(search,'Чернышева')
    assert p.locator('[data-contact]').count()==1
    p.keyboard.press('ArrowDown')
    assert p.locator('[data-contact]:focus').count()
    p.keyboard.press('Home')
    p.keyboard.press('Control+f')
    assert p.locator(search+':focus').count()
    p.fill(search,'вечер игр')
    assert p.locator('[data-contact]').count()==1
    p.keyboard.press('Escape')
    row('Марк').click()
    p.click(act('pin'))
    p.click(act('watch'))
    assert p.locator('[data-contact]').first.inner_text().startswith('Марк')
    assert p.get_attribute(act('watch'),'aria-pressed')=='true'
    record(report,'statusKeyboardAndRussianSearch')
    p.keyboard.press('Escape')
    p.reload()
    p.wait_for_selector('[data-favorite] [data-friend]')
    p.click(book)
    p.wait_for_selector('[data-contact] [data-watch-mark]')
    assert p.get_attribute(act('pin'),'aria-pressed')=='true'
    record(report,'pinnedAndWatchedAfterReload')
    create(q,'Вечерний эфир','Марк')
    p.wait_for_selector(act('join'),timeout=36000)
    p.mouse.move(135,668)
    save(p,shots,'contacts-room')
    record(report,'liveFriendRoom')
    p.context.set_offline(True)
    p.wait_for_selector('.vn-book-stale')
    assert p.is_disabled(act('join'))
    p.context.set_offline(False)
    p.wait_for_selector('.vn-book-stale',state='hidden')
    p.wait_for_selector(act('join')+':enabled')
    record(report,'stalePresenceRetry')
    for w,h in SIZES:
        p.set_viewport_size({'width':w,'height':h})
        probe(p,report['layouts'])
        if w<=740:
            if w==320:save(p,shots,'contacts-320')
            row('Марк').click()
            probe(p,report['layouts'])
            if w==390:save(p,shots,'contacts-390')
            if w==360:p.click(act('back'))
            else:p.keyboard.press('Escape')
            p.wait_for_selector('.vn-book-index:visible')
    p.set_viewport_size({'width':1440,'height':900})
    p.wait_for_timeout(550)
    p.click('#vnBookFilter [data-option=online]')
    assert p.locator('[data-contact]').count()==1
    p.fill(search,'вечерний')
    assert p.locator('[data-contact]').count()==1
    p.keyboard.press('Escape')
    p.click('[data-shared-chat]')
    live(p)
    assert 'Вечерняя редакция' in p.locator('.channel-top').inner_text()
    enter(p,'Встреча в восемь');sent(p)
    p.click('.channel-top [data-close]')
    record(report,'commonGroupChat')
    p.click(book)
    r.locator('[data-friend]').filter(has_text='Алина').first.click()
    live(r)
    enter(r,'Давай поговорим');sent(r)
    p.wait_for_selector('[data-contact] .vn-book-new')
    p.click(act('fresh'))
    assert 'Лев' in p.locator('[data-contact]').first.inner_text()
    p.click(act('write'))
    live(p)
    textrow(p,'Давай поговорим').wait_for()
    p.click('.channel-top [data-close]')
    record(report,'arrivingDirectMessage')
    p.click(book)
    p.click(act('add'))
    p.fill('.vn-book-add input','Вера')
    p.route('**/api/friends/request',lambda x:x.abort('connectionreset'),times=1)
    p.click('.vn-book-add [type=submit]')
    p.wait_for_selector('.vn-book-warning:visible')
    assert p.input_value('.vn-book-add input')=='Вера'
    p.click('.vn-book-add [type=submit]')
    p.wait_for_selector('.vn-book-add',state='hidden')
    row('Вера').wait_for()
    assert any(friend['id']==v.id for friend in a.post('/api/account/me')['outgoing'])
    d.post('/api/friends/request',dict(name=a.name))
    row('Денис').wait_for()
    row('Денис').click()
    save(p,shots,'contacts-requests')
    p.click(act('accept'))
    p.wait_for_selector('#vnBookFilter [data-option=all][aria-checked=true]')
    assert any(friend['id']==d.id for friend in a.post('/api/account/me')['friends'])
    record(report,'requestRetryAndIncomingAccept')
    p.click(act('close'))
    p.keyboard.press('Control+k')
    p.fill('#commandSearch','избранные и заявки')
    p.locator('.command-item').filter(has_text='Друзья и беседы').first.click()
    p.wait_for_selector('.vn-book')
    row('Марк').click()
    p.click(act('join'))
    p.wait_for_selector('#leave')
    for client in p,q:wait_audio(client,29000)
    record(report,'joinThroughCommandsAndContacts')
    p.click(book)
    p.click('#vnBookFilter [data-option=groups]')
    p.wait_for_selector(act('manage'))
    save(p,shots,'contacts-group')
    p.click(act('manage'))
    p.wait_for_selector('.group-members')
    p.keyboard.press('Escape')
    record(report,'groupManagementDuringRtp')
    report['faults']=p.faults+q.faults+r.faults
    return report

if __name__=='__main__':
    arg=argparse.ArgumentParser()
    arg.add_argument('output',type=Path);arg.add_argument('--shots',type=Path)
    opt=arg.parse_args()
    with Fixture() as f,browser() as b:report=run(f,b,opt.shots)
    opt.output.write_text(json.dumps(report,ensure_ascii=False,indent=1)+'\n')
    assert not report['faults']
    assert all(not row[-1] for row in report['layouts'])

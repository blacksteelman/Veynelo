"""Check actual application reading position across reconnect, relaunch and account change."""
import json, argparse, secrets,time
from pathlib import Path
from fixture import Fixture
from seed_chat import populate
from stage_clients import artist,artwork,save
from local import browser,open_lobby,until,create,join
from chat_clients import topic,live,textrow,enter,sent
from social_clients import sign,request
from mailbox_clients import close,logout,talk
from http_api import Client

POSITION="""expected=>{
 const bookmarks=Object.keys(localStorage).filter(k=>k.startsWith('veynelo-mail:v1:')&&k.endsWith(':veynelo-read-positions-v1'));
 return bookmarks.some(k=>Object.values(JSON.parse(localStorage.getItem(k))).some(v=>v.id===expected&&
     Number.isSafeInteger(v.at)&&Object.keys(v).length===2));
}"""

LAYOUT="""()=>{
  const parent=document.querySelector('.channel-sheet,#workspaceChat');
  const area=parent.querySelector('.channel-list,#voxChatList').getBoundingClientRect();
  const jump=parent.querySelector('.vn-latest');
  const rect=jump.getBoundingClientRect();
  const header=parent.querySelector('header');
  const buttons=[...header.querySelectorAll('button')].filter(e=>e.getClientRects().length);
  const issues=[];
  for(const button of buttons){
     const r=button.getBoundingClientRect();
     if(r.x<0||r.right>innerWidth+1||r.height<24||r.width<24||r.bottom>area.top+.6)issues.push(button.className);
  }
  const label=parent.querySelector('.channel-title b,#roomChatHeading');
  return {width:innerWidth,available:Math.round(label.getBoundingClientRect().width),
          count:buttons.length,clearText:rect.bottom<=area.top+.6&&rect.width>0,issues};
}"""

LAYOUTS=[(1480,920),(1065,673),(834,625),(736,395),(512,575),(390,724),(320,548)]
def geometry(p,shots,prefix):
    layouts=[]
    for w,h in LAYOUTS:
        p.set_viewport_size(dict(width=w,height=h))
        p.wait_for_timeout(350)
        layouts.append(p.evaluate(LAYOUT))
        if w in (1480,320):save(p,shots,prefix+'-'+str(w))
    p.set_viewport_size(dict(width=1440,height=900))
    return layouts

def general(f,app,shots):
    # Commit the old read location through the UI. Append messages only
    # to a stopped, disposable seed so no running server state is modified.
    f.stop_host()
    catalog=f.home/'archive'
    populate(catalog,382)
    records=json.loads((catalog/'channels/general.json').read_text())
    words=['Записал гитару с первого дубля','Попробуем ещё раз после восьми?','Да, я буду в студии',
           'Возьму второй микрофон','Супер. Отправлю новую версию сюда','Мне нравится, как звучит припев',
           'Может, сделаем тише бас?','На пару децибел','Согласна, у меня тоже перегружает',
           'Вторые голоса оставляем?','Думаю, да','Нужна проверка в наушниках']
    for i,word in enumerate(words):
        records[79+i].update(text=word,replyTo=None)
    cut=84
    history=f.home/'data/channels/general.json'
    history.parent.mkdir(parents=True,exist_ok=True)
    history.write_text(json.dumps(records[:cut]))
    f.start_host()
    p=artist(app,artwork(app),0,prefs={'voxora-name':'Алина'})
    p.set_default_timeout(18000)
    open_lobby(p,f.origin)
    topic(p)
    textrow(p,records[cut-1]['text']).wait_for()
    until(p, POSITION, arg=records[cut-1]['id'])
    close(p)
    p.goto('about:blank')
    f.stop_host()
    history.write_text(json.dumps(records))
    f.start_host()
    open_lobby(p,f.origin)
    trace=[]
    p.on('response',lambda r:trace.append(r.status) if r.url.startswith(f.origin+'/api/channels/general/messages') else None)
    topic(p)
    marker=p.locator('.channel-list .chat-unread-divider')
    marker.wait_for()
    p.wait_for_timeout(550)
    out={'channelMarks':p.evaluate(POSITION,records[cut-1]['id']),
      'firstUnreadMatches':marker.evaluate("e=>e.nextElementSibling.dataset.mid") == records[cut]['id'],
      'visibleOnOpen':marker.evaluate("e=>Math.abs(e.getBoundingClientRect().top-e.parentElement.getBoundingClientRect().top)<10"),
      'latestStillUnread':not p.evaluate(POSITION,records[-1]['id']),
      'requestsAfterRestart':len(trace)}
    print('opened',out,flush=True)
    out['channelLayouts']=geometry(p,shots,'channel-first-unread')
    p.click('.channel-top [data-latest]')
    until(p,POSITION,arg=records[-1]['id'],timeout=12000)
    close(p)
    topic(p)
    p.locator('.channel-list').get_by_text(records[-1]['text'],exact=True).wait_for()
    out['consumedOnce']=not marker.count()
    out['errors']=p.faults
    p.context.close()
    return out

def direct(f,app,shots):
    art=artwork(app)
    p,q=[artist(app,art,i,prefs={'voxora-name':name}) for i,name in enumerate(['Алина','Марк'])]
    for page in (p,q):
        page.set_default_timeout(18000)
        open_lobby(page,f.origin)
    first=secrets.token_urlsafe(23)
    sign(p,'Алина',first)
    sign(q,'Марк',secrets.token_urlsafe(23))
    request(p,q,'Марк')
    talk(q)
    enter(q,'Встречаемся в десять');sent(q)
    p.wait_for_selector('[data-friend].is-unread')
    p.bring_to_front()
    talk(p)
    m=textrow(p,'Встречаемся в десять')
    m.wait_for()
    until(p,POSITION,arg=m.get_attribute('data-mid'))
    close(p)
    phrases=['Подойду к студии немного раньше','Ключи у меня','Увидимся!']
    for line in phrases:
        enter(q,line);sent(q)
    p.wait_for_selector('[data-friend].is-unread')
    p.reload()
    p.wait_for_selector('[data-friend]')
    p.bring_to_front();talk(p)
    marker=p.locator('.channel-list .chat-unread-divider')
    marker.wait_for()
    out={'dmFirstUnread':phrases[0] in marker.evaluate("e=>e.nextElementSibling.innerText")}
    until(p,POSITION,arg=textrow(p,phrases[-1]).get_attribute('data-mid'))
    save(p,shots,'dm-first-unread')
    close(p)
    enter(q,'Проверка двух профилей');sent(q)
    close(q)
    logout(p)
    sign(p,'Дарья',secrets.token_urlsafe(23))
    request(p,q,'Марк')
    talk(p)
    p.wait_for_selector('.channel-empty')
    out['otherAccountNoMarker']=not marker.count() and 'Встречаемся' not in p.inner_text('.channel-list')
    close(p)
    logout(p)
    sign(p,'Алина',first,'login')
    p.wait_for_selector('[data-friend]')
    p.bring_to_front();talk(p)
    marker.wait_for()
    out.update(returnedToProfile='Проверка двух профилей' in marker.evaluate("e=>e.nextElementSibling.innerText"),
               errors=p.faults+q.faults)
    print('direct',out,flush=True)
    p.context.close();q.context.close()
    return out

def room(f,app,shots):
    p=artist(app,artwork(app),0,prefs={'voxora-name':'Алина','voxora-room-view':'field'})
    p.set_default_timeout(17000)
    host=Client(f.origin,'Марк')
    info=host.join('mixarchive')
    join(p,f.origin+'/room/'+info['roomId'],'Алина')
    if not p.is_visible('#chatComposer'):p.click('#chatToggle')
    for i in range(6):
        host.room('/api/chat/send',dict(text=('Дорожка '+str(i+1)+' • ')+
            'Подключили пульт. Слушаем вокал и гитару в наушниках. '*3))
        p.wait_for_timeout(240)
    p.locator('#voxChatList').evaluate('e=>e.scrollTop=0')
    p.wait_for_selector('#chatJumpLatest')
    host.room('/api/chat/send',dict(text='Проверь, пожалуйста, громкость гитары'))
    p.wait_for_selector('#chatJumpLatest[data-new="1"]')
    out={'roomLayouts':geometry(p,shots,'room-return')}
    p.click('#chatJumpLatest')
    p.wait_for_selector('#chatJumpLatest',state='hidden')
    out['remainingAtHide']=p.locator('#voxChatList').evaluate("e=>e.scrollHeight-e.scrollTop-e.clientHeight")
    until(p,"()=>{const e=document.getElementById('voxChatList');return e.scrollHeight-e.scrollTop-e.clientHeight<4}")
    p.wait_for_timeout(300)
    out['remainingAfterSettle']=p.locator('#voxChatList').evaluate("e=>e.scrollHeight-e.scrollTop-e.clientHeight")
    out['chatReturned']=out['remainingAfterSettle']<4
    p.locator('#voxChatList').evaluate('e=>e.scrollTop=e.scrollHeight-e.clientHeight-44')
    p.wait_for_selector('#chatJumpLatest')
    host.room('/api/chat/send',dict(text='Гитара готова'))
    p.wait_for_selector('#chatJumpLatest[data-new="1"]')
    out['unseenLineKept']=p.locator('#voxChatList').evaluate("e=>e.scrollHeight-e.scrollTop-e.clientHeight>44")
    out['errors']=p.faults
    print('room',out,flush=True)
    p.context.close()
    host.leave()
    return out

if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('out',type=Path)
    cli.add_argument('--shots',type=Path)
    cli.add_argument('--cases',nargs='+',choices=['general','direct','room'],default=['general','direct','room'])
    o=cli.parse_args()
    result={}
    with browser(speech=False) as app:
        for case in o.cases:
            with Fixture(turn=False) as f:
                data={'general':general,'direct':direct,'room':room}[case](f,app,o.shots)
            result[case]=data
            o.out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
            assert not data['errors'] and all(v for v in data.values() if isinstance(v,bool)),data
            for layout in data.get('channelLayouts',data.get('roomLayouts',[])):
                assert not layout['issues'] and layout['clearText'] and layout['available']>34,layout

"""Reproduce real late HTTP receipts, SSE ordering and scrolled history recovery.

All edits, messages, reactions and moderation use the unmodified local server.
Only age and surrounding test messages come from seed_chat, before a restart.
No URL, member key, token, ticket or post body is saved in the report.
"""
from pathlib import Path
from time import time,monotonic
from argparse import ArgumentParser
import json
from fixture import Fixture
from chat_clients import accounts,identity_page,topic,live,enter,sent,textrow,toolbar
from local import browser,client,open_lobby,create,join,until
from seed_chat import populate

CHANNEL='/api/channels/general'
EDIT='В семь у сцены'
GONE='Сняли с программы'
VOTE='Здесь встречаемся'
REVISED='Переносим начало на восемь'
BOX='.channel-list'

def held(page,url):
    captured=[]
    def request(route):
        response=route.fetch()
        assert response.ok,response.status
        captured.append((route,response))
    page.route(url,request,times=1)
    def release():
        route,response=captured.pop()
        route.fulfill(response=response)
    return captured,release

def channel_races(p,a2,out):
    topic(p)
    sheet=p.locator(BOX)
    msg='Лишняя реплика'
    captured,release=held(p,'**'+CHANNEL+'/send')
    enter(p,msg)
    textrow(p,msg).wait_for()
    mid=captured[0][1].json()['message']['id']
    a2.post(CHANNEL+'/delete',{'messageId':mid})
    textrow(p,msg).wait_for(state='detached')
    release()
    sent(p)
    p.wait_for_timeout(220)
    out['lateChannelReceiptAfterDelete']=textrow(p,msg).count()==0
    msg='Подготовка к записи'
    enter(p,msg);sent(p)
    row=textrow(p,msg);row.wait_for()
    mid=row.get_attribute('data-mid')
    captured,release=held(p,'**'+CHANNEL+'/edit')
    first='Запись началась'
    last='Выпуск готов'
    toolbar(p,row,'edit');enter(p,first)
    textrow(p,first).wait_for()
    a2.post(CHANNEL+'/edit',{'messageId':mid,'text':last})
    textrow(p,last).wait_for()
    release()
    sent(p)
    p.wait_for_timeout(250)
    out['newerDeviceEditWins']=textrow(p,last).count()==1 and textrow(p,first).count()==0
    p.click('.channel-top [data-close]')
    print('channel',out,flush=True)

def dm_races(p,b,a2,out):
    p.click('[data-friend]')
    live(p)
    url='/api/dm/'+b.id
    msg='Зайду после семи'
    captured,release=held(p,'**'+url+'/send')
    enter(p,msg)
    textrow(p,msg).wait_for()
    mid=captured[0][1].json()['message']['id']
    a2.post(url+'/delete',{'messageId':mid})
    textrow(p,msg).wait_for(state='detached')
    release();sent(p)
    p.wait_for_timeout(210)
    out['lateDmReceiptAfterDelete']=textrow(p,msg).count()==0
    p.click('.channel-top [data-close]')
    print('dm',out,flush=True)

def room_races(f,p,host,out):
    info=host.join('latenotes')
    join(p,f.origin+'/room/'+info['roomId'],'Ирина')
    if not p.locator('#chatComposer').is_visible():p.click('#chatToggle')
    msg='Черновая ссылка'
    captured,release=held(p,'**/api/chat/send')
    p.fill('#chatComposer',msg)
    p.press('#chatComposer','Enter')
    row=p.locator('#voxChatList [data-chat-message]').filter(has_text=msg)
    row.wait_for()
    mid=captured[0][1].json()['message']['id']
    host.room('/api/chat/delete',{'messageId':mid})
    row.wait_for(state='detached')
    release()
    until(p,"()=>!document.querySelector('#chatComposer').disabled&&!document.querySelector('#chatComposer').value")
    p.wait_for_timeout(250)
    out['lateRoomReceiptAfterModeration']=row.count()==0
    p.click('#leave')
    host.leave()
    print('room',out,flush=True)

def seed(f,a,count):
    entries=[a.post(CHANNEL+'/send',{'text':msg})['message'] for msg in (EDIT,GONE,VOTE)]
    f.stop_host()
    new=f.home/'seed'
    populate(new,count)
    rows=json.loads((new/'channels/general.json').read_text())
    now=int(time()*1000)
    for i,entry in enumerate(entries):rows[32+i]=entry
    for i,entry in enumerate(rows):entry['at']=now-(count-i)*68
    (f.home/'data/channels/general.json').write_text(json.dumps(rows,ensure_ascii=False))
    f.start_host()
    return [m['id'] for m in entries]

def visible(p):
    return p.locator(BOX).evaluate("""box=>{
       const top=box.getBoundingClientRect().top;
       const first=[...box.querySelectorAll('article')].find(e=>e.getBoundingClientRect().bottom>=top);
       return {key:first?.dataset.mid,delta:first?.getBoundingClientRect()?.top-top};
    }""")

def recover(f,app,n=326):
    a,b,c=accounts(f.origin)
    edit,gone,vote=seed(f,a,n)
    p=identity_page(app,b)
    p.set_default_timeout(16000)
    topic(p)
    box=p.locator(BOX)
    until(p,"()=>!!document.querySelector('.channel-list[data-virtual]')")
    for _ in range(20):
        if int(box.get_attribute('data-rows'))>=n:break
        current=box.get_attribute('data-rows')
        box.evaluate('b=>b.scrollTop=0')
        until(p,"n=>document.querySelector('.channel-list').dataset.rows!==n",arg=current)
        p.wait_for_timeout(150)
    assert int(box.get_attribute('data-rows'))>=n
    # Use an actual search jump so the reader is looking at an old page.
    p.click('.channel-top [data-search]')
    p.fill('.channel-search input',EDIT)
    p.click('.channel-results [data-hit]')
    p.wait_for_selector('.channel-list article.is-found')
    p.click('.channel-top [data-search]')
    for text in (GONE,EDIT,VOTE):textrow(p,text).wait_for()
    p.fill('.channel-composer textarea','Неотправленная фраза')
    p.wait_for_timeout(470)
    before=visible(p)
    assert before['key']
    p.context.set_offline(True)
    p.wait_for_selector('.channel-sheet[data-stream=offline]')
    a.post(CHANNEL+'/edit',{'messageId':edit,'text':REVISED})
    a.post(CHANNEL+'/delete',{'messageId':gone})
    a.post(CHANNEL+'/react',{'messageId':vote,'emoji':'👍'})
    new='Новая реплика у нижней границы'
    a.post(CHANNEL+'/send',{'text':new})
    requests=[]
    p.on('response',lambda r:requests.append(r.status) if r.url.startswith(f.origin+CHANNEL+'/messages') else None)
    t=monotonic()
    p.context.set_offline(False)
    p.wait_for_selector('.channel-sheet[data-stream=live]')
    until(p,"()=>performance.now()>0")
    for _ in range(90):
        p.wait_for_timeout(65)
        if requests and textrow(p,REVISED).count() and not textrow(p,GONE).count():break
    p.wait_for_timeout(220)
    after=visible(p)
    elapsed=round((monotonic()-t)*1000)
    drift=round(abs(after['delta']-before['delta']),2) if after['key']==before['key'] else None
    out={'loaded':n,'historyGET':len(requests),'elapsedUntilCheckMs':elapsed,'anchorDriftPx':drift,
         'anchorKept':drift is not None and drift<5,'editRecovered':textrow(p,REVISED).count()==1,
         'deletedGone':textrow(p,GONE).count()==0,'reactionRecovered':textrow(p,VOTE).locator('.chat-reaction').count()==1,
         'draftKept':p.locator('.channel-composer textarea').input_value()=='Неотправленная фраза'}
    if p.is_visible('[data-latest]'):p.click('[data-latest]')
    textrow(p,new).wait_for()
    out['liveTailAvailable']=textrow(p,new).count()==1
    out['errors']=p.faults
    print('recovery',out,flush=True)
    return out

def run(output,source,before):
    result={'source':'local .41 Rust, Playwright, two devices of the same test account and moderator','reproduction':before}
    with browser(speech=False) as app:
        with Fixture(source,turn=False) as f:
            a,b,c=accounts(f.origin)
            page=identity_page(app,a)
            page.set_default_timeout(15500)
            races={}
            channel_races(page,c,races)
            dm_races(page,b,c,races)
            room_races(f,page,b,races)
            result.update(receipts=races,errors=page.faults)
            page.context.close()
        with Fixture(source,turn=False) as f:
            result['history']=recover(f,app)
    output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    if not before:
        assert all(races.values()) and not result['errors'],races
        h=result['history']
        assert not h['errors'] and all(v for v in h.values() if isinstance(v,bool)),h

if __name__=='__main__':
    parser=ArgumentParser()
    parser.add_argument('out',type=Path)
    parser.add_argument('--public',type=Path)
    parser.add_argument('--before',action='store_true')
    args=parser.parse_args()
    run(args.out,args.public,args.before)

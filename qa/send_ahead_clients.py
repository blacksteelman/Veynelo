"""Prove that typing ahead never posts into a changed destination.

Delay or drop a client HTTP request before it can reach the fixture. Also
test a committed POST whose response is delayed. No artificial ACK or SSE.
"""
import argparse,json,time
from pathlib import Path
from local import browser,until
from chat_clients import accounts,identity_page,topic,enter,sent,textrow,live
from fixture import Fixture,HERE
from races_clients import held
from contacts_clients import register,connect
from stage_clients import save
from check_suite import digest

CHANNEL='/api/channels/general'
FIELD='.channel-composer textarea'
STATUS='.channel-sheet [data-send-state]'
def hold(p,base=CHANNEL):
    waiting=[]
    p.route('**'+base+'/send',lambda route:waiting.append(route),times=1)
    return waiting

def wait(p,condition,timeout=8500):
    end=time.monotonic()+timeout/1000
    while time.monotonic()<end:
        if condition():return
        p.wait_for_timeout(30)
    raise AssertionError('Expected client request did not arrive')

def idle(p):
    until(p,"()=>!document.querySelector('.channel-composer[data-sending]')")
def written(client,base):
    return [m.get('text') for m in client.get(base+'/messages')['messages']]
def queue(p,first,second,base=CHANNEL):
    waiting=hold(p,base)
    enter(p,first)
    wait(p,lambda:waiting)
    assert p.locator(FIELD).is_editable() and not p.input_value(FIELD)
    assert p.locator(STATUS+' [data-send-preview]').inner_text()==first
    assert textrow(p,first).count()==0
    enter(p,second)
    p.wait_for_selector(STATUS+'[data-queued]')
    p.press(FIELD,'Enter')
    assert p.input_value(FIELD)==second
    return waiting.pop()

def run(tree,shots):
    with Fixture(tree,turn=False) as f,browser(False) as app:
        anna,lev,c=accounts(f.origin)
        p=identity_page(app,anna)
        q=identity_page(app,lev)
        for page in [p,q]:
            page.set_default_timeout(18000)
            topic(page)
        p.bring_to_front()
        result={'server':digest(f.server),'worker':digest(tree/'sw.js'),'browser':app.version}
        seen=[]
        def outbound(req):
            if req.method=='POST' and req.url.endswith('/send'):
                seen.append((req.post_data_json.get('text'),req.headers.get('x-veynelo-operation')))
        p.on('request',outbound)
        first='Кто будет на репетиции?'
        second='Предлагаю встретиться у сцены в семь.'
        r=queue(p,first,second)
        assert written(anna,CHANNEL)==[] and len(seen)==1
        save(p,shots,'chat-next-draft')
        r.continue_()
        sent(p);textrow(q,second).wait_for()
        assert written(anna,CHANNEL)==[first,second] and [k for k,_ in seen]==[first,second]
        assert seen[0][1] and seen[0][1]!=seen[1][1]
        result['orderedOnceAfterExplicitEnter']=True
        print('confirmed',flush=True)

        first='Присоединюсь чуть позже'
        second='Буду к половине восьмого'
        captured,release=held(p,'**'+CHANNEL+'/send')
        enter(p,first)
        textrow(q,first).wait_for()
        textrow(p,first).wait_for()
        assert not p.locator(STATUS+' [data-send-preview]').is_visible()
        assert p.locator('.channel-composer[data-sending]').count()==1
        enter(p,second)
        p.wait_for_selector(STATUS+'[data-queued]')
        p.press(FIELD,'Escape')
        assert not p.locator(STATUS+'[data-queued]').count()
        assert p.input_value(FIELD)==second
        release()
        idle(p)
        p.wait_for_timeout(300)
        assert p.input_value(FIELD)==second and second not in written(anna,CHANNEL)
        assert textrow(p,first).count()==1
        result['cancelAndEarlySSE']=True
        print('cancelled',flush=True)

        first='Осталось проверить звук'
        second='Попробую с другим микрофоном'
        r=queue(p,first,second)
        p.fill(FIELD,second+' вечером')
        assert not p.locator(STATUS+'[data-queued]').count()
        r.continue_()
        idle(p)
        assert p.input_value(FIELD)==second+' вечером'
        assert second not in written(anna,CHANNEL) and second+' вечером' not in written(anna,CHANNEL)
        result['editCancelsOnlySecond']=True

        first='У меня пропала сеть'
        second='Снова на связи'
        r=queue(p,first,second)
        r.abort('connectionreset')
        p.wait_for_selector(STATUS+'.is-error')
        assert p.input_value(FIELD)==second and first not in written(anna,CHANNEL)
        p.set_viewport_size(dict(width=390,height=780))
        p.wait_for_timeout(380)
        save(p,shots,'chat-pair-error')
        assert p.evaluate("""()=>[...document.querySelectorAll('[data-send-state] button')].every(b=>{
          const r=b.getBoundingClientRect();return r.width>0&&r.left>=0&&r.right<=innerWidth+1
        })""")
        p.click('[data-send-again]')
        textrow(q,first).wait_for()
        idle(p)
        assert p.input_value(FIELD)==second and second not in written(anna,CHANNEL)
        ids=[uid for value,uid in seen if value==first]
        assert len(ids)==2 and ids[0] and ids[0]==ids[1]
        p.press(FIELD,'Enter')
        sent(p);textrow(q,second).wait_for()
        assert written(anna,CHANNEL)[-2:]==[first,second]
        result['failureKeptBothSameOperationOnRetry']=True
        p.set_viewport_size(dict(width=1440,height=900))
        p.wait_for_timeout(580)
        print('recovered',flush=True)

        first='Проверка перед выходом'
        second='Только в черновик'
        r=queue(p,first,second)
        p.click('.channel-top [data-close]')
        p.click('[data-friend]');live(p)
        private='Личная запись'
        p.fill(FIELD,private)
        r.continue_()
        textrow(q,first).wait_for()
        p.wait_for_timeout(380)
        assert p.input_value(FIELD)==private and second not in written(anna,CHANNEL)
        p.click('.channel-top [data-close]')
        topic(p)
        assert p.input_value(FIELD)==second
        p.reload(wait_until='domcontentloaded')
        p.wait_for_selector('[data-friend]')
        topic(p)
        assert p.input_value(FIELD)==second and second not in written(anna,CHANNEL)
        result['switchDisarmsAndReloadPreserves']=True
        p.click('.channel-top [data-close]')
        p.click('[data-friend]');live(p)
        assert p.input_value(FIELD)==private
        q.click('.channel-top [data-close]')
        q.click('[data-friend]');live(q)
        direct='/api/dm/'+lev.id
        one='После встречи напишу лично'
        two='Скинь, пожалуйста, время.'
        r=queue(p,one,two,direct)
        r.continue_();sent(p);textrow(q,two).wait_for()
        assert written(anna,direct)==[one,two]
        result['dmIsolated']=True
        print('direct',flush=True)

        first='<svg onload=alert(1)>'
        second='После ошибки оставлю это здесь.'
        r=queue(p,first,second,direct)
        assert not p.locator(STATUS+' [data-send-preview] svg').count()
        r.abort('connectionreset')
        p.wait_for_selector(STATUS+'.is-error')
        p.click('[data-send-disarm]')
        assert p.input_value(FIELD)==first
        assert p.locator('[data-next-draft] bdi').inner_text()==second
        p.fill(FIELD,'')
        p.click('[data-draft-open]')
        assert p.input_value(FIELD)==second
        assert written(anna,direct)==[one,two]
        result['failedTextInertAndEditable']=True
        p.click('.channel-top [data-close]')
        q.click('.channel-top [data-close]')
        third=register(f.origin,'Соня')
        connect(anna,third)
        group=anna.post('/api/group/create',dict(name='Вечерний эфир',members=[lev.id,third.id]))['group']
        base='/api/group/'+group['id']
        for page in (p,q):
            page.reload(wait_until='domcontentloaded')
            page.click('[data-group]')
            live(page)
        s=identity_page(app,third)
        s.click('[data-group]')
        live(s)
        first='Заходим через пять минут.'
        second='Пригласите ещё ребят'
        r=queue(p,first,second,base)
        r.continue_();sent(p)
        for page in (q,s):
            textrow(page,second).wait_for()
            assert textrow(page,first).count()==1 and not page.faults
        for user in (anna,lev,third):assert written(user,base)==[first,second]
        result['groupThreeMembers']=True
        assert not p.faults and not q.faults,(p.faults,q.faults)
        result.update(jsErrors=0,requests=len(seen),channelMessages=len(written(anna,CHANNEL)),dmMessages=len(written(anna,direct)))
        return result

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('--public',type=Path,default=HERE/'public')
    parser.add_argument('--shots',type=Path)
    args=parser.parse_args()
    if args.out.exists() or not __debug__:parser.error('New path required with assertions on')
    if args.shots:args.shots.mkdir(parents=True,exist_ok=True)
    result=run(args.public.resolve(strict=True),args.shots)
    args.out.write_text(json.dumps(result,indent=2)+'\n')

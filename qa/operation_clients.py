"""Test a lost request and an HTTP receipt from the actual optional guard."""
from pathlib import Path
import argparse
import json
from uuid import UUID
from chat_clients import accounts,identity_page,topic,enter,sent,textrow
from local import browser, create, send, until
from fixture import Fixture, HERE

def check(fx,guarded):
    a,b,_=accounts(fx.origin)
    evidence={'guarded':guarded}
    with browser(speech=False) as app:
        p,q=identity_page(app,a),identity_page(app,b)
        topic(p)
        topic(q)
        outbound,wrong=[],[]
        def observe(req):
            if req.method!='POST':return
            op=req.headers.get('x-veynelo-operation')
            if not op:return
            if req.url.endswith('/send'):
                outbound.append(op)
            else:wrong.append(req.url.split('?')[0].split('/')[-1])
        p.on('request',observe)
        path='**/api/channels/general/send'
        p.route(path,lambda r:r.abort("connectionreset"),times=1)
        phrase='Первый запрос не дошёл'
        enter(p,phrase)
        p.wait_for_selector('[data-send-state].is-error')
        p.click('[data-send-again]')
        sent(p)
        textrow(q,phrase).wait_for()
        assert len(outbound)==2 and outbound[0]==outbound[1] and UUID(outbound[0]).version==4
        evidence['sameUUIDOnRetry']=True

        def receipt(route):
            # Deliver the *second* HTTP response to the UI. Both writes hit
            # the real guarded service. No synthetic success or SSE injection.
            response=route.fetch()
            assert response.status==200 and response.json().get('message',{}).get('id')
            repeat=route.fetch()
            assert repeat.status==200 and repeat.json()=={'ok':True,'duplicate':True}
            route.fulfill(response=repeat)
        if guarded:p.route(path,receipt,times=1)
        sentence='Подтверждение доставки'
        enter(p,sentence)
        sent(p)
        for page in [p,q]:textrow(page,sentence).wait_for()
        assert len(outbound)==3 and outbound[-1]!=outbound[0]
        for s in [phrase,sentence]:
            assert sum(m['text']==s for m in a.get('/api/channels/general/messages')['messages'])==1
        evidence['channelEntries']=2
        evidence['replayHTTP']=guarded
        p.click('.channel-top [data-close]')
        create(p,'Проверка сообщения',a.name)
        if guarded:p.route('**/api/chat/send',receipt,times=1)
        send(p,'Проверка отправки в комнату')
        until(p,"()=>document.getElementById('chatComposer').value===''")
        assert len(outbound)==4 and len(set(outbound))==3
        assert all(UUID(t).version==4 for t in outbound)
        assert not wrong and not p.faults and not q.faults
        assert p.locator('article[data-chat-message]').filter(has_text='Проверка отправки в комнату').count()==1
        evidence.update(roomMessages=1,uniqueOperations=3,browserPosts=4,unrelatedHeaders=len(wrong),exceptions=0)
    return evidence

def run(path):
    from server_fixture import Lab
    rows=[]
    for guarded in [False,True]:
        with (Lab(public=HERE/'public',guarded=True,turn=True) if guarded else Fixture()) as f:
            rows.append(check(f,guarded))
            print(rows[-1],flush=True)
    path.write_text(json.dumps(rows,indent=2)+'\n')
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('out',type=Path)
    run(parser.parse_args().out)

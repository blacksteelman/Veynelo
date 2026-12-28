"""Playwright integration on a private, disposable 17.0.41 with no production calls."""
from pathlib import Path
import json,sys,time
from http_api import Client,secrets
from local import browser,client,open_lobby,until,create,join

def accounts(origin):
    people = []
    password = secrets.token_urlsafe(20)
    for nickname in ('Анна','Лев'):
        c=Client(origin,nickname+secrets.token_hex(3))
        me=c.post('/api/account/register',dict(password=password))
        c.id=me['account']['id']
        people.append(c)
    anna,lev=people
    anna.post('/api/friends/request',dict(name=lev.name))
    lev.post('/api/friends/respond',dict(id=anna.id,accept=True))
    anna2=Client(origin,anna.name)
    anna2.id=anna2.post('/api/account/login',dict(password=password))['account']['id']
    assert anna2.id==anna.id
    return anna,lev,anna2

def identity_page(app,c):
    p=client(app,prefs={'voxora-member-key':c.key,'voxora-name':c.name})
    open_lobby(p,c.origin)
    p.wait_for_selector('[data-friend]')
    return p

def topic(p):
    p.click('[data-channel-open=general]')
    live(p)

def live(p):
    p.wait_for_selector('.channel-sheet[data-stream=live]')
    until(p,"()=>!document.querySelector('.channel-list').innerText.includes('Загружаем историю')")

def textrow(p,text):
    return p.locator('article[data-mid]').filter(has=p.locator('.chat-rich').get_by_text(text,exact=True)).first

def toolbar(p,row,act):
    row.hover()
    button=row.locator('[data-act='+act+']')
    if button.is_visible():
        button.click()
        return
    row.locator('[data-vn-message-actions]').click()
    menu={'delete':'trash','react':'smile'}.get(act,act)
    p.locator('.vn-context [data-menu='+menu+']').click()

def enter(p,message):
    p.fill('.channel-composer textarea',message)
    p.press('.channel-composer textarea','Enter')

def sent(p):
    until(p,"""()=>{const el=document.querySelector('.channel-composer textarea');return !el.disabled && !el.value && !el.form.hasAttribute("data-sending")}""")

def record(out,name,result=True):
    out[name]=result
    print(name,result,flush=True)

def inject_single_fault(page, pattern, *, acknowledged):
    # Drop one client HTTP response. route.fetch still commits it to the actual server.
    # With acknowledged=False no bytes reach the server.
    def once(route):
        if acknowledged:
            assert route.fetch().ok
        route.abort("connectionreset")
    page.route(pattern,once,times=1)

def run(origin,destination):
    out={}
    tag=secrets.token_hex(3)
    a,b,c=accounts(origin)
    record(out,'friendsAndTwoDevices')
    with browser(speech=False) as app:
        pa,pb,pc=[identity_page(app,person) for person in (a,b,c)]
        for p in (pa,pb,pc):topic(p)
        first='Добрый вечер '+tag
        pa.fill('.channel-composer textarea', first)
        pb.wait_for_selector('.channel-typing:visible')
        record(out,'typing')
        start=time.perf_counter()
        pa.press('.channel-composer textarea','Enter')
        textrow(pb,first).wait_for()
        record(out,'submitToSecondDomMs',round(1000*(time.perf_counter()-start),1))
        sent(pa)
        for p in (pa,pb,pc):
            assert p.locator('article[data-mid] .chat-rich').get_by_text(first,exact=True).count()==1
        record(out,'httpAndSseDeduplicated')
        # Someone else can reply, but sees no edit affordance.
        original=textrow(pb,first)
        assert original.locator('[data-act=edit]').count()==0
        original.hover()
        toolbar(pb,original,'reply')
        enter(pb,'@'+a.name+' Готов '+tag)
        sent(pb)
        pa.wait_for_selector('article[data-mid] .vox-chat-reply-ref')
        record(out,'replyAndMention',bool(pa.locator('.channel-list .chat-mention').count()))
        original.hover()
        toolbar(pb,original,'react')
        pb.locator('.emoji-picker-grid [data-emoji]').first.click()
        textrow(pa,first).locator('.chat-reaction').wait_for()
        record(out,'reactionAndEmojiPicker')
        row=textrow(pa,first)
        row.hover()
        toolbar(pa,row,'edit')
        updated='Встречаемся в восемь '+tag
        enter(pa,updated)
        sent(pa);textrow(pb,updated).wait_for()
        record(out,'edit')
        pc.click('.channel-top [data-close]')
        topic(pc)
        remote=textrow(pc,updated)
        remote.hover()
        remote.locator('[data-act=edit]').wait_for(state='attached')
        toolbar(pc,remote,'edit')
        edit2='План изменился '+tag
        enter(pc,edit2);sent(pc);textrow(pb,edit2).wait_for()
        record(out,'secondDeviceCanEdit')
        textrow(pa,edit2).hover()
        toolbar(pa,textrow(pa,edit2),'delete')
        textrow(pb,edit2).wait_for(state='detached')
        record(out,'delete')
        file={'name':'Тайминг '+tag+'.txt','buffer':'Привет'.encode(),'mimeType':'text/plain'}
        pa.set_input_files('.channel-composer input[type=file]',file)
        pa.wait_for_selector('.channel-attachments .attach-chip.is-ready')
        pa.click('.channel-send')
        pb.locator('article .chat-file').filter(has_text=tag).wait_for()
        pa.wait_for_selector('.channel-attachments .attach-chip',state='detached')
        record(out,'attachmentAlone')
        inject_single_fault(pa,'**/api/channels/general/send',acknowledged=True)
        lost='Ответ потерян '+tag
        enter(pa,lost);sent(pa)
        textrow(pb,lost).wait_for()
        assert len([x for x in a.get('/api/channels/general/messages')['messages'] if x['text']==lost])==1
        record(out,'lostHttpResponseSingleWrite')
        inject_single_fault(pa,'**/api/channels/general/send',acknowledged=False)
        retry='Повтор '+tag
        enter(pa,retry)
        pa.wait_for_selector('[data-send-state].is-error')
        assert pa.input_value('.channel-composer textarea')==retry
        pa.click('[data-send-again]')
        sent(pa);textrow(pb,retry).wait_for()
        assert len([x for x in a.get('/api/channels/general/messages')['messages'] if x['text']==retry])==1
        record(out,'explicitRetry')
        pb.context.set_offline(True)
        pb.wait_for_selector('.channel-sheet[data-stream=offline]')
        enter(pb,'Локальный черновик '+tag)
        pb.wait_for_selector('[data-send-state].is-error')
        offline='Пока не было связи '+tag
        enter(pa,offline);sent(pa)
        pb.context.set_offline(False)
        live(pb)
        textrow(pb,offline).wait_for()
        assert tag in pb.input_value('.channel-composer textarea')
        pb.reload()
        topic(pb)
        assert tag in pb.input_value('.channel-composer textarea')
        pb.fill('.channel-composer textarea','')
        record(out,'offlineRecoveryAndDraftAfterReload')
        for p in (pa,pb,pc):
            p.click('.channel-top [data-close]')
        pa.click('[data-friend]')
        live(pa)
        direct='Только лично '+tag
        enter(pa,direct);sent(pa)
        pb.wait_for_selector('[data-friend].is-unread')
        pb.click('[data-friend]')
        live(pb)
        textrow(pb,direct).wait_for()
        pc.click('[data-friend]')
        live(pc)
        textrow(pc,direct).wait_for()
        record(out,'dmUnreadAndHistoryAcrossDevices')
        reply='Вижу тебя '+tag
        enter(pb,reply);sent(pb)
        textrow(pa,reply).wait_for();textrow(pc,reply).wait_for()
        record(out,'dmLiveTwoDevices')
        pb.bring_to_front()
        textrow(pa,direct).locator('.chat-read-mark').wait_for()
        record(out,'dmReadReceipt')
        for p in (pa,pb,pc):
            p.click('.channel-top [data-close]')
        pc.context.close()
        create(pa,'Проверка чата',a.name)
        join(pb,pa.url,b.name)
        for p in (pa,pb):
            if not p.locator('#chatComposer').is_visible():p.click('#chatToggle')
            p.wait_for_selector('#chatComposer')
        room='На связи '+tag
        inject_single_fault(pa,'**/api/chat/send',acknowledged=True)
        pa.fill('#chatComposer',room)
        pa.press('#chatComposer','Enter')
        pb.locator('#voxChatList').get_by_text(room,exact=True).wait_for()
        if pa.locator('.vn-room-retry').is_visible():pa.click('.vn-room-retry')
        until(pa,"()=>!document.getElementById('chatComposer').value")
        assert pa.locator('#voxChatList .chat-rich').get_by_text(room,exact=True).count()==1
        record(out,'roomDeliveryAfterMissingAck')
        pa.press('#chatComposer','ArrowUp')
        pa.fill('#chatComposer',room+'!')
        pa.press('#chatComposer','Enter')
        pb.locator('#voxChatList').get_by_text(room+'!',exact=True).wait_for()
        record(out,'roomEdit')
        pa.set_input_files('#chatForm [data-chat-file]',file)
        pa.wait_for_selector('#chatAttachments .attach-chip.is-ready')
        pa.press('#chatComposer','Enter')
        pb.locator('#voxChatList .chat-file').filter(has_text=tag).wait_for()
        pb.reload()
        pb.wait_for_selector('#leave')
        if not pb.locator('#chatComposer').is_visible():pb.click('#chatToggle')
        pb.locator('#voxChatList .chat-file').filter(has_text=tag).wait_for()
        record(out,'roomFileOnlyAfterResume')
        msg=pa.locator('article[data-chat-message]').filter(has_text=room+'!').first
        msg.hover()
        msg.locator('[data-vn-message-actions]').click()
        pa.locator('.vn-context [data-menu=trash]').click()
        pb.locator('#voxChatList').get_by_text(room+'!',exact=True).wait_for(state='detached')
        record(out,'roomDelete')
        faults=[e for x in (pa,pb,pc) for e in x.faults]
        assert not faults, faults
        record(out,'unexpectedJsErrors',len(faults))
    Path(destination).write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
if __name__=='__main__':run(*sys.argv[1:])

"""Check lost updates across fully authenticated device sessions, local Rust 17.0.41 only."""
import argparse,json
from pathlib import Path
from fixture import Fixture
from local import browser,join,until
from chat_clients import accounts,identity_page,topic,live,textrow,toolbar,enter,sent
from stage_clients import save
from races_clients import held

TEXT='.channel-composer textarea'
ORIGINAL='Слушаем новую запись завтра в семь'
LOCAL='Слушаем новую запись завтра в восемь'
REMOTE='Встречаемся в студии сегодня в десять'
DRAFT='Нашёл хорошие наушники для записи'
CLOSE='.channel-top [data-close]'

def opened(p,q,direct):
    for page in (p,q):
        if direct:
            page.click('[data-friend]');live(page)
        else:topic(page)
    enter(p,ORIGINAL);sent(p)
    row=textrow(p,ORIGINAL)
    row.wait_for()
    mid=row.get_attribute('data-mid')
    # Second client has the persisted device-to-account mapping on history load.
    q.click(CLOSE)
    if direct:q.click('[data-friend]');live(q)
    else:topic(q)
    item=textrow(q,ORIGINAL)
    item.wait_for()
    item.locator('[data-act=edit]').wait_for(state='attached')
    p.fill(TEXT,DRAFT)
    toolbar(p,row,'edit')
    p.fill(TEXT,LOCAL)
    return item,mid

def conflict(f,app,case,shots,before):
    a,b,c=accounts(f.origin)
    p,q=identity_page(app,a),identity_page(app,c)
    for page in (p,q):page.set_default_timeout(15000)
    direct=case=='direct'
    path='/api/dm/'+b.id if direct else '/api/channels/general'
    item,mid=opened(p,q,direct)
    posted=[]
    p.on('request',lambda request: posted.append(1) if request.url.endswith('/edit') else None)
    def actual():
        return next((m['text'] for m in a.get(path+'/messages')['messages'] if m['id']==mid),None)
    toolbar(q,item,'edit')
    enter(q,REMOTE)
    sent(q)
    textrow(p,REMOTE).wait_for()
    print(case,'stored on second device, first still has local draft',p.input_value(TEXT)==LOCAL,flush=True)
    out={}
    p.bring_to_front()
    if before:
        p.press(TEXT,'Enter')
        p.wait_for_timeout(650)
        out['beforeSilentOverwrite']=actual()==LOCAL and bool(posted)
    else:
        review=p.locator('.vn-edit-review')
        review.wait_for()
        out['preservedText']=p.input_value(TEXT)==LOCAL
        out['protectedSend']=p.locator('.channel-send').is_disabled()
        p.press(TEXT,'Enter')
        p.wait_for_timeout(220)
        out['didNotOverwrite']=actual()==REMOTE and not posted
        if not direct:
            for w,h in [(1440,900),(736,386),(390,649),(320,490)]:
                p.set_viewport_size(dict(width=w,height=h))
                p.wait_for_timeout(175)
                row=textrow(p,REMOTE)
                row.hover()
                p.wait_for_timeout(195)
                metadata=row.evaluate('''e=>{
                  const history=e.querySelector('.chat-edited'),edit=history.getBoundingClientRect();
                  const tools=e.querySelector('.vox-chat-actions').getBoundingClientRect();
                  const list=e.closest('.channel-list').getBoundingClientRect();
                  return {width:innerWidth,noClip:history.scrollWidth<=history.clientWidth+1,actionsInside:tools.right<=list.right+.5,
                    distinct:tools.left>edit.right,selectable:!!document.elementFromPoint(edit.x+edit.width/2,edit.y+6)?.closest('.chat-edited')};
                }''')
                print('metadata',metadata,flush=True)
                out.setdefault('metadata',[]).append(metadata)
                assert all(metadata.values())
                if w in (1440,320): save(p,shots,'chat-conflict-'+str(w))
                assert review.evaluate("""e=>[...e.querySelectorAll('button')].every(b=>{
                   const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&
                     r.bottom<=innerHeight&&r.width>=28&&r.height>=26&&b.scrollWidth<=b.clientWidth+1
                })"""),w
            p.set_viewport_size(dict(width=1440,height=900))
        textrow(p,REMOTE).locator('.chat-edited').click()
        p.locator('.conv-dialog').filter(has_text='История правок').wait_for()
        out['historyShowsOriginal']=ORIGINAL in p.inner_text('.conv-dialog')
        p.keyboard.press('Escape')
        review.locator('[data-resolve=latest]' if direct else '[data-resolve=keep]').click()
        review.wait_for(state='hidden')
        if direct:
            out['latestInInput']=p.input_value(TEXT)==REMOTE and not posted
            p.press(TEXT,'Escape')
        else:
            out['keptLocal']=p.input_value(TEXT)==LOCAL and not posted
            p.press(TEXT,'Enter')
            textrow(q,LOCAL).wait_for()
            out['confirmedWrite']=actual()==LOCAL and len(posted)==1
        until(p,'arg=>document.querySelector(".channel-composer textarea").value===arg',arg=DRAFT)
        out['originalDraft']=p.input_value(TEXT)==DRAFT
        target=REMOTE if direct else LOCAL
        row=textrow(p,target)
        toolbar(p,row,'edit');p.fill(TEXT,'Не теряй эту заметку')
        c.post(path+'/delete',dict(messageId=mid))
        row.wait_for(state='detached')
        review.locator('[data-resolve=copy]').wait_for()
        p.press(TEXT,'Enter')
        p.wait_for_timeout(190)
        out['deleteKeptUnsentEdit']=actual() is None and p.input_value(TEXT)=='Не теряй эту заметку' and len(posted)==(0 if direct else 1)
        review.locator('[data-resolve=cancel]').click()
        out['deleteRestoresOriginalDraft']=p.input_value(TEXT)==DRAFT
    out['errors']=p.faults+q.faults
    p.context.close();q.context.close()
    return out

def room(f,app,shots,before):
    a,b,_=accounts(f.origin)
    p=identity_page(app,a)
    info=b.join('editarchive')
    join(p,f.origin+'/room/'+info['roomId'],'Алина')
    if not p.is_visible('#chatComposer'):p.click('#chatToggle')
    entry='#chatComposer'
    p.fill(entry,ORIGINAL);p.press(entry,'Enter')
    row=p.locator('#voxChatList [data-chat-message]').filter(has_text=ORIGINAL)
    row.wait_for()
    mid=row.get_attribute('data-chat-message')
    until(p,"()=>!document.querySelector('#chatComposer').value")
    p.fill(entry,DRAFT)
    p.press(entry,'Control+a');p.press(entry,'Backspace')
    p.press(entry,'ArrowUp')
    until(p,"arg=>document.querySelector('#chatComposer').value===arg",arg=ORIGINAL)
    p.fill(entry,LOCAL)
    b.room('/api/chat/delete',{'messageId':mid})
    row.wait_for(state='detached')
    out={'editRetained':p.input_value(entry)==LOCAL}
    if not before:
        review=p.locator('#workspaceChat .vn-edit-review')
        review.wait_for()
        p.press(entry,'Enter')
        p.wait_for_timeout(250)
        out['noRepostAfterDelete']=p.input_value(entry)==LOCAL and not p.locator('#voxChatList [data-chat-message]').count()
        save(p,shots,'room-edit-removed')
        review.locator('[data-resolve=cancel]').click()
        out['cancelWorked']=p.input_value(entry)==''
    out['errors']=p.faults
    p.click('#leave')
    p.context.close()
    b.leave()
    return out

def disrupted(f,app,case):
    a,b,c=accounts(f.origin)
    p,q=identity_page(app,a),identity_page(app,c)
    for page in (p,q):page.set_default_timeout(14500)
    path='/api/channels/general'
    if case=='miss':
        # Lose exactly one SSE event after the server committed the write.
        p.add_init_script("""window.EventSource=class extends window.EventSource{
          constructor(url,...options){
            super(url,...options);
            this.addEventListener('channel-edited',event=>{
              window.lostOneEdit=true;
              event.stopImmediatePropagation();
            },{once:true});
          }
        }""")
        p.reload();p.wait_for_selector('[data-friend]')
    item,mid=opened(p,q,False)
    posted=[]
    p.on('request',lambda request: posted.append(1) if request.url.endswith('/edit') else None)
    def other():
        toolbar(q,item,'edit')
        enter(q,REMOTE);sent(q)
    def first():
        p.bring_to_front()
        p.press(TEXT,'Enter')
    out={}
    cursor='**'+path+'/messages?before=*'
    if case=='miss':
        other()
        until(p,'()=>!!window.lostOneEdit')
        out['missedEventOnDevice']=textrow(p,ORIGINAL).count()==1
        first()
    elif case=='late':
        captured,release=held(p,cursor)
        first()
        for i in range(50):
            if captured:break
            p.wait_for_timeout(50)
        assert captured
        other()
        textrow(p,REMOTE).wait_for()
        release()
        out['deliveryDuringRead']=True
    elif case=='offline':
        p.context.set_offline(True)
        p.wait_for_selector('.channel-sheet[data-stream=offline]')
        other()
        p.context.set_offline(False)
        live(p)
        out['sessionRestored']=True
    elif case=='timeout':
        p.route(cursor,lambda route:route.abort('connectionreset'),times=1)
        first()
        p.wait_for_selector('.channel-sheet [data-send-state].is-error')
        out['checkFailedClosed']=not posted and p.input_value(TEXT)==LOCAL
        other()
        textrow(p,REMOTE).wait_for()
    review=p.locator('.vn-edit-review')
    review.wait_for()
    textrow(p,REMOTE).wait_for()
    p.press(TEXT,'Enter')
    p.keyboard.press('Enter')
    p.wait_for_timeout(190)
    actual=next((m['text'] for m in a.get(path+'/messages')['messages'] if m['id']==mid),None)
    out.update(keptUserText=p.input_value(TEXT)==LOCAL,stillOffered=review.is_visible(),
               noWrite=not posted and actual==REMOTE,errors=p.faults+q.faults)
    p.context.close();q.context.close()
    return out

if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('out',type=Path)
    cli.add_argument('--shots',type=Path)
    cli.add_argument('--public',type=Path)
    cli.add_argument('--before',action='store_true')
    disruptions=['miss','late','offline','timeout']
    cases=['general','direct','room',*disruptions]
    cli.add_argument('--cases',nargs='+',choices=cases,default=cases)
    o=cli.parse_args()
    result={}
    with browser(speech=False) as app:
        for case in o.cases:
            with Fixture(o.public,turn=False) as f:
                if case in disruptions:data=disrupted(f,app,case)
                else:data=room(f,app,o.shots,o.before) if case=='room' else conflict(f,app,case,o.shots,o.before)
            print(case,data,flush=True)
            result[case]=data
            o.out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
            if not o.before:assert not data['errors'] and all(v for v in data.values() if isinstance(v,bool)),data

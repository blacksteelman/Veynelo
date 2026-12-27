"""Polls, reactions, draws and reply-safe drafts on the original local Rust server."""
import argparse,json
from pathlib import Path
from fixture import Fixture
from local import browser,open_lobby,create,join,until,wait_audio
from stage_clients import artwork,artist,save
from chat_clients import topic,inject_single_fault,enter,sent

def run(f,b,shots):
    out={}
    art=artwork(b)
    a=artist(b,art,0,prefs={'voxora-name':'Даша'})
    z=artist(b,art,1,prefs={'voxora-name':'Артём'})
    editor='.vn-action-editor'
    pick='.emoji-picker'
    button='.channel-tools [data-emoji]'
    draft='.channel-composer textarea'
    submit=editor+' [type=submit]'
    def vote(p,i):
        p.locator('.chat-poll-option').nth(i).click()
        p.locator('.chat-poll-option[aria-pressed=true]').first.wait_for()
    def question(title):
        for key,s in [('q',title),('o1','В 18:30'),('o2','В 20:15'),('o3','После 21:00')]:
            a.fill(editor+' [name='+key+']',s)
    def equalVotes(p):
        until(p,"()=>[...document.querySelectorAll('.chat-poll-option b')].filter(n=>n.textContent==='50%').length===2")
    def fit(p,sel):
        rect=p.locator(sel).evaluate("""e=>{
           let r=e.getBoundingClientRect();
           return [r.x,r.y,innerWidth-r.right,innerHeight-r.bottom,e.clientWidth-e.scrollWidth];
        }""")
        assert min(rect)>=-1,(rect,sel)
    for p in (a,z):
        open_lobby(p,f.origin)
        topic(p)
    a.evaluate("""localStorage.setItem('voxora-emoji-recent',JSON.stringify(['<b>bad</b>', '🔥','🔥',1]))""")
    a.click(button)
    a.wait_for_selector('.emoji-picker-grid [role=option]')
    assert a.locator('.emoji-picker-grid [role=option]').count()==1
    a.fill(pick+' input','кошка')
    a.press(pick+' input','ArrowDown')
    a.keyboard.press('Enter')
    assert a.input_value(draft)=='🐱'
    a.click(pick+' button[data-group="0"]')
    a.press(pick+' [data-group="0"]','ArrowDown')
    a.keyboard.press('End')
    assert a.evaluate("document.activeElement.ariaPosInSet===document.activeElement.ariaSetSize && document.activeElement.ariaSetSize==='169'")
    a.keyboard.press('Escape')
    assert a.evaluate("document.activeElement.matches('.channel-tools [data-emoji]')")
    a.fill(draft,'а'*999)
    a.click(button)
    a.fill(pick+' input','кошка')
    a.press(pick+' input','Enter')
    assert a.input_value(draft)=='а'*999
    a.keyboard.press('Escape')
    out.update(safeRecent=True,emojiKeyboard=['search','ArrowDown','Enter','End','Escape'],noSurrogateTruncation=True)
    enter(a,'Когда удобно созвониться?')
    sent(a)
    enter(z,'Вечером. Могу после работы.')
    sent(z)
    draftText='Уточню время и напишу здесь'
    a.fill(draft,draftText)
    a.click('[data-channel-poll]')
    question('Во сколько собираемся?')
    save(a,shots,'28-poll-editor')
    # Lose the reply after the server commit. The normal SSE or history
    # confirmation must prevent duplicating the poll.
    inject_single_fault(a,'**/api/channels/general/send',acknowledged=True)
    a.click(submit)
    a.wait_for_selector(editor,state='detached')
    z.wait_for_selector('.chat-poll')
    assert a.input_value(draft)==draftText
    vote(a,1)
    vote(z,2)
    for p in (a,z):
        equalVotes(p)
        assert p.locator('.chat-poll').count()==1
    out.update(pollAfterLostAck=1,channelReactions=[0,1,1],retainedDraft=True)
    save(a,shots,'29-poll')
    a.click(button)
    a.click(pick+' button[data-group="0"]')
    save(a,shots,'30-emoji')
    for w,h in [(1240,760),(878,640),(400,640),(320,510)]:
        a.set_viewport_size({'width':w,'height':h})
        a.wait_for_timeout(335)
        fit(a,pick)
        fit(a,'.channel-composer')
    a.keyboard.press('Escape')
    a.click('[data-channel-poll]')
    a.wait_for_timeout(230)
    fit(a,editor)
    a.keyboard.press('Escape')
    out.update(widths=[1240,878,400,320])
    for p in (a,z):p.click('.channel-top [data-close]')
    a.set_viewport_size({'width':1440,'height':900})
    a.reload()
    a.wait_for_selector('#newRoomRail')
    topic(a)
    equalVotes(a)
    assert a.input_value(draft)==draftText
    out['reloadedVotesAndDraft']=True
    a.click('.channel-top [data-close]')
    create(a,'Вечер в студии','Даша')
    join(z,a.url,'Артём')
    wait_audio(a)
    wait_audio(z)
    for p in (a,z):
        if not p.locator('#chatComposer').is_visible():p.click('#chatToggle')
    a.fill('#chatComposer',draftText)
    a.click('[data-chat-poll]')
    question('Когда следующая встреча?')
    inject_single_fault(a,'**/api/chat/send',acknowledged=False)
    a.click(submit)
    a.wait_for_selector(editor+' [role=alert]:visible')
    assert a.locator(editor+' input[name=q]').input_value()=='Когда следующая встреча?'
    a.click(submit)
    a.wait_for_selector(editor,state='detached')
    z.wait_for_selector('.chat-poll')
    z.wait_for_selector('.vox-chat-avatar [data-chat-person] img.is-ready')
    z.click('.vox-chat-avatar [data-chat-person]')
    z.wait_for_selector('.inspector-close')
    z.click('.inspector-close')
    out.update(roomAvatarOpensInspector=True)
    vote(a,0)
    vote(z,1)
    for p in (a,z):equalVotes(p)
    a.click('[data-poll-spin]')
    for p in (a,z):p.wait_for_selector('.chat-roulette.is-done')
    chosen=[p.locator('.roulette-result b').inner_text() for p in (a,z)]
    assert chosen[0] in ('В 18:30','В 20:15') and chosen[0]==chosen[1],chosen
    assert a.input_value('#chatComposer')==draftText
    assert a.locator('.chat-poll').count()==1
    assert not a.faults and not z.faults,(a.faults,z.faults)
    save(z,shots,'31-room-poll')
    out.update(roomPollManualRetry=1,roomVotes=[1,1,0],sameChoice=True,preservedRoomDraft=True)
    return out
if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('out',type=Path)
    ap.add_argument('--shots',type=Path)
    args=ap.parse_args()
    with Fixture() as f,browser() as b:
        result=run(f,b,args.shots)
        print(result)
        args.out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')

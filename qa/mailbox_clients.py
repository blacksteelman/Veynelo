"""Private test. Two people using the same browser in turn, with the same friend.
The old member key is reused by the host. None of the secrets go into evidence.
"""
import argparse,json,secrets
from pathlib import Path
from fixture import Fixture
from local import browser,open_lobby,until
from stage_clients import artwork,artist
from social_clients import sign,request
from chat_clients import enter,sent,live,textrow,toolbar,record

def close(p):
    p.click('.channel-top [data-close]')
    p.wait_for_selector('.channel-sheet',state='detached')

def logout(p):
    p.click('.vn-devices summary')
    p.click('[data-account-logout]')
    p.wait_for_selector('[data-account-open]')
    assert not p.locator('.channel-sheet').count()

def protected(p,title,expected):
    p.click('[data-saved-open]')
    p.wait_for_selector('.global-search-results')
    assert bool(p.locator('.global-search-results').get_by_text(title,exact=False).count())==expected
    p.keyboard.press('Escape')
    p.click('[data-notify-center]')
    panel=p.locator('.notify-center')
    panel.wait_for()
    assert (title in panel.inner_text())==expected
    p.keyboard.press('Escape')

def talk(p):
    p.click('[data-friend]')
    live(p)

def run(f,b):
    result={}
    pics=artwork(b)
    p,q=[artist(b,pics,i,prefs={'voxora-name':name}) for i,name in enumerate(['Алина','Марк'])]
    anna=secrets.token_urlsafe(22)
    for page in (p,q):
        page.set_default_timeout(16500)
        open_lobby(page,f.origin)
    sign(p,'Алина',anna)
    sign(q,'Марк',secrets.token_urlsafe(22))
    request(p,q,'Марк')
    p.click('[data-friend-card]')
    p.check('[data-watch]')
    p.keyboard.press('Escape')
    talk(q)
    title='Билеты на выходные'
    draft='Встречаемся у входа'
    enter(q,title)
    sent(q)
    p.wait_for_selector('[data-friend].is-unread')
    p.bring_to_front()
    p.keyboard.press('Control+k')
    p.fill('#commandSearch','Марк')
    p.locator('.command-item').filter(has_text='написать лично').first.click()
    live(p)
    message=textrow(p,title)
    message.wait_for()
    p.wait_for_selector('[data-friend].is-unread',state='detached')
    record(result,'readFromCommands')
    toolbar(p,message,'save')
    box='.channel-composer textarea'
    p.fill(box,draft)
    close(p)
    protected(p,title,True)
    enter(q,'Осталось два билета')
    sent(q)
    p.wait_for_selector('[data-friend].is-unread')
    logout(p)
    protected(p,title,False)
    record(result,'noSavedOrNoticeAsGuest')
    close(q)
    sign(p,'Дарья',secrets.token_urlsafe(22))
    request(p,q,'Марк')
    protected(p,title,False)
    assert not p.locator('[data-friend].is-unread').count()
    p.click('[data-friend-card]')
    assert not p.is_checked('[data-watch]')
    p.keyboard.press('Escape')
    talk(p)
    assert not textrow(p,title).count()
    assert not p.input_value(box)
    p.fill(box,'Увидимся в клубе')
    logout(p)
    record(result,'noDirectTextDraftWatchOrNoticeAsOtherAccount')
    sign(p,'Алина',anna,'login')
    p.wait_for_selector('[data-friend].is-unread')
    p.reload()
    p.wait_for_selector('[data-friend].is-unread')
    protected(p,title,True)
    p.click('[data-friend-card]')
    assert p.is_checked('[data-watch]')
    p.keyboard.press('Escape')
    talk(p)
    assert p.input_value(box)==draft
    textrow(p,title).wait_for()
    p.wait_for_selector('[data-friend].is-unread',state='detached')
    record(result,'draftWatchBookmarksUnreadNoticesRestoredAcrossReload')
    close(p)
    p.reload()
    p.wait_for_selector('[data-friend]')
    assert not p.locator('[data-friend].is-unread').count()
    record(result,'readPersisted')
    twin=p.context.new_page()
    twin.on('pageerror',lambda e:p.faults.append(str(e)[:170]))
    open_lobby(twin,f.origin)
    talk(twin)
    assert twin.input_value(box)==draft
    twin.fill(box,'Черновик со второй вкладки')
    logout(p)
    twin.wait_for_selector('[data-account-open]')
    twin.wait_for_selector('.channel-sheet',state='detached')
    protected(twin,title,False)
    sign(p,'Алина',anna,'login')
    twin.wait_for_selector('[data-friend]')
    talk(twin)
    assert twin.input_value(box)=='Черновик со второй вкладки'
    record(result,'liveSecondTabFollowsLogoutAndReauthentication')
    result['faults']=p.faults+q.faults
    assert not result['faults']
    return result

if __name__=='__main__':
    arg=argparse.ArgumentParser();arg.add_argument('out',type=Path)
    o=arg.parse_args()
    with Fixture() as f,browser() as b:report=run(f,b)
    o.out.write_text(json.dumps(report,ensure_ascii=False,indent=1)+'\n')

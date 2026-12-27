"""Exercise server-backed profiles, device linking, private notes and group chat.
No cookie, member key, account ID, password or pairing code is written to evidence.
"""
from pathlib import Path
import argparse,json,secrets,tempfile,time,base64
from fixture import Fixture
from local import browser,open_lobby,until
from stage_clients import artist,artwork,save
from http_api import Client
from preferences_clients import pref
from chat_clients import enter,live,textrow,sent,record

def identity(origin,p):
    return Client(origin,'Профиль',p.evaluate("localStorage.getItem('voxora-member-key')"))

def sign(p,name,pw,mode='register'):
    p.click('[data-account-open]')
    p.click(f'#vnSignMode [data-mode={mode}]')
    p.fill('#vnUser',name)
    p.fill('#vnPass',pw)
    p.click('.account-form [type=submit]')
    p.wait_for_selector('[data-profile-edit]')
    assert p.locator('[data-profile-edit] span').first.inner_text()==name

def request(p,to,name):
    p.click('[data-friend-add]')
    box='[data-friends-nav] .channel-new input'
    p.fill(box,name)
    p.press(box,'Enter')
    to.wait_for_selector('[data-accept]')
    to.click('[data-accept]')
    to.wait_for_selector('[data-friend]')
    p.locator('[data-friend]').filter(has_text=name).first.wait_for()

def card(actor):
    return actor.post('/api/account/me')['account']

def open_my(p):
    p.click('[data-profile-edit]')
    p.wait_for_selector('.vn-profile-edit')

def submit_my(p):
    p.click('.vn-profile-edit .profile-form [type=submit]')
    p.wait_for_selector('.vn-profile-edit',state='detached')

def record_import(f,p,account,report):
    p.on('dialog',lambda dialog:dialog.accept())
    old=identity(f.origin,p).key
    p.click('#lobbySettings');pref(p,'about')
    with tempfile.TemporaryDirectory() as d:
        path=Path(d)/'preferences.json'
        with p.expect_download() as dl:p.click('#exportSettings')
        dl.value.save_as(path)
        text=path.read_text()
        assert old not in text and account['id'] not in text
        with p.expect_navigation(wait_until='load'):
            p.set_input_files('#importSettingsFile',path)
        p.wait_for_selector('[data-profile-edit]')
        peer=identity(f.origin,p)
        assert peer.key==old and card(peer)['id']==account['id']
        assert card(peer)['statusRaw']==account['statusRaw']
        record(report,'loggedInAfterImport')

def run(f,b,shots):
    report={}
    pics=artwork(b)
    name='Алина'
    pw=secrets.token_urlsafe(20)
    p,q,r,t=[artist(b,pics,n,prefs={'voxora-name':nick}) for n,nick in enumerate([name,'Марк',name,'Лена'])]
    for page in (p,q,r,t):open_lobby(page,f.origin)
    save(p,shots,'16-connected')
    p.click('[data-account-open]')
    p.wait_for_selector('#vnPass')
    save(p,shots,'17-sign-in')
    dims=[]
    for w,h in [(1440,900),(800,580),(768,516),(390,844),(320,600)]:
        p.set_viewport_size({'width':w,'height':h})
        for mode in ('login','register','code'):
            p.click('#vnSignMode [data-mode='+mode+']')
            p.wait_for_timeout(280)
            issues=p.locator('.account-modal').evaluate("""root=>[root,...root.querySelectorAll('input,button,.vn-auth-panel,.account-form')].filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+1).map(e=>e.tagName+'.'+e.className)""")
            dims.append([w,h,mode,issues])
    print('geometry', [d for d in dims if d[-1]],flush=True)
    report['authLayout']=dims
    p.keyboard.press('Escape')
    p.set_viewport_size({'width':1440,'height':900})
    sign(p,name,pw)
    sign(q,'Марк',secrets.token_urlsafe(20))
    sign(t,'Лена',secrets.token_urlsafe(20))
    a=identity(f.origin,p);m=identity(f.origin,q);l=identity(f.origin,t)
    record(report,'separateRegistrations',3)
    p.click('[data-account-code]')
    code=p.locator('.link-code').text_content()
    r.click('[data-account-open]')
    r.fill('#vnPass','12')
    r.click('#vnSignMode [data-mode=code]')
    assert r.locator('#vnPass').is_disabled()
    r.fill('#vnCode',code)
    r.click('.account-form [type=submit]')
    r.wait_for_selector('[data-profile-edit]')
    linked=identity(f.origin,r)
    assert card(linked)['id']==card(a)['id']
    assert a.key!=linked.key
    record(report,'codeInsteadOfShortPassword')
    p.keyboard.press('Escape')
    r.click('.vn-devices summary')
    r.click('[data-account-logout]')
    r.wait_for_selector('[data-account-open]')
    assert not card(linked)
    sign(r,name,pw,'login')
    assert card(linked)['id']==card(a)['id']
    record(report,'logoutAndPasswordLogin')

    open_my(p)
    p.click('[data-change-face]')
    p.click('[data-voice-face]')
    p.fill('.profile-form input[name=status]','Записываю подкаст')
    p.select_option('.profile-form [name=until]','hour')
    p.fill('.profile-form [name=about]','Люблю ночные прогулки и настольные игры. Обычно в сети после девяти.')
    p.check('.profile-form [name=tz]')
    save(p,shots,'18-profile')
    submit_my(p)
    accepted=card(a)
    status=accepted['statusRaw']
    assert status and status['text']=='Записываю подкаст' and 3500<status['until']/1000-time.time()<=3605
    assert accepted['card']['tz'] and accepted['profile']['avatarData'].startswith('/api/avatars/')
    assert card(linked)['statusRaw']==status
    record(report,'statusAndAvatarLinked')
    open_my(p)
    assert p.input_value('.profile-form [name=until]')=='keep'
    p.fill('.profile-form [name=about]','Студия на набережной')
    attach='.profile-banner-tools input'
    p.set_input_files(attach,dict(name='empty.png',mimeType='image/png',buffer=b'no pixels'))
    p.wait_for_selector('[data-cover-state][data-failed]')
    data=base64.b64decode(pics[3].partition(',')[2])
    mime=pics[3].split(';')[0][5:]
    p.set_input_files(attach,dict(name='header.'+mime.split('/')[1],mimeType=mime,buffer=data))
    p.wait_for_selector('[data-preview] img')
    submit_my(p)
    accepted=card(a)
    assert accepted['statusRaw']==status and accepted['card']['banner'].startswith('/api/files/')
    record(report,'expiryPreservedAndCoverValidated')
    record_import(f,p,accepted,report)
    request(p,q,'Марк')
    record(report,'friendsAccepted')
    q.click('[data-friend-card]')
    q.wait_for_selector('[data-note]')
    until(q,"()=>document.querySelector('.vn-person-dialog .person-letter img')?.naturalWidth>0")
    until(q,"()=>document.querySelector('.vn-person-dialog .person-banner')?.naturalWidth>0")
    assert 'Записываю подкаст' in q.locator('.person-status').first.inner_text()
    assert 'Студия на набережной' in q.locator('.person-about').first.inner_text()
    q.fill('[data-note]','Запись в среду')
    q.check('[data-watch]')
    until(q,"()=>document.querySelector('[data-note-status]')?.textContent.includes('сохранена')")
    save(q,shots,'19-contact')
    q.keyboard.press('Escape')
    q.click('[data-friend-card]');q.wait_for_selector('[data-note]')
    assert q.input_value('[data-note]')=='Запись в среду'
    assert q.is_checked('[data-watch]')
    assert 'Запись в среду' not in json.dumps(a.post('/api/account/me'),ensure_ascii=False)
    record(report,'privateNoteAndWatch')
    q.keyboard.press('Escape')
    open_my(p)
    p.click('[data-banner-clear]')
    p.fill('.profile-form input[name=status]','')
    p.select_option('.profile-form [name=until]','')
    submit_my(p)
    assert not card(a)['statusRaw'] and not card(a)['card']['banner']
    record(report,'statusAndBannerRemoved')
    request(p,t,'Лена')
    p.click('[data-group-new]')
    p.fill('.conv-dialog [name=name]','Вечерняя редакция')
    for box in p.locator('.group-pick [type=checkbox]').all():box.check()
    p.click('.conv-dialog [type=submit]');live(p)
    for friend in (q,t):
        friend.click('[data-group]');live(friend)
    enter(p,'Встречаемся в девять');sent(p)
    for friend in (q,t):textrow(friend,'Встречаемся в девять').wait_for()
    enter(q,'Я подключусь из дома');sent(q)
    for friend in (p,t):textrow(friend,'Я подключусь из дома').wait_for()
    save(t,shots,'20-group')
    record(report,'groupThreeClients')
    report['errors']=sum((page.faults for page in (p,q,r,t)),[])
    assert not any(d[-1] for d in dims)
    assert not report['errors']
    return report

if __name__=='__main__':
    arg=argparse.ArgumentParser()
    arg.add_argument('output',type=Path)
    arg.add_argument('--shots',type=Path)
    opt=arg.parse_args()
    with Fixture() as f,browser() as b:
        result=run(f,b,opt.shots)
        opt.output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')

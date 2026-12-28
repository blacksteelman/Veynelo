"""Four Chromium contexts on a disposable 17.0.41. No session links in reports or screenshots."""
import argparse,json,secrets
from pathlib import Path
from http.client import HTTPConnection
from urllib.parse import urlsplit,parse_qs
from fixture import Fixture
from http_api import Client
from local import browser,create,join,open_lobby,wait_audio,until
from stage_clients import artwork,artist,save
from chat_clients import inject_single_fault

def bounds(p,query):
    return p.locator(query).first.evaluate("""el=>{
        const rect=el.getBoundingClientRect();
        const faults=[];
        if(rect.left< -1||rect.top< -1||rect.right>innerWidth+1||rect.bottom>innerHeight+1)faults.push('bounds');
        for(const node of [el,...el.querySelectorAll('button,[role=group],footer,header,.vn-catalogue-row,b')]){
            if(!node.clientWidth || node.closest('[hidden]'))continue;
            if(node.scrollWidth>node.clientWidth+3)faults.push([node.id||node.className,node.scrollWidth-node.clientWidth]);
        }
        return faults;
    }""")
def layouts(p,selector,report):
    for w,h in ((1440,900),(810,555),(375,680),(320,551),(678,345)):
        p.set_viewport_size({'width':w,'height':h})
        p.wait_for_timeout(218)
        issues=bounds(p,selector)
        if issues:print(selector,w,h,issues[:4],flush=True)
        report['layout'].append([selector,w,h,issues])
    p.set_viewport_size({'width':1440,'height':900})
    p.wait_for_timeout(190)
def pref(p):
    p.click('#settings')
    p.click('[data-settings-tab=room]')
    p.wait_for_selector('#roomTitleInput')
def submit(p,action,route='/api/room/options',expected=200):
    with p.expect_response(lambda r:r.url.endswith(route) and r.request.method=='POST') as r:action()
    assert r.value.status==expected,r.value.status
    p.wait_for_timeout(220)
def expires(origin,link):
    u=urlsplit(link)
    assert origin==f'{u.scheme}://{u.netloc}'
    c=HTTPConnection('127.0.0.1',u.port,timeout=5)
    try:
        c.request('GET',u.path)
        r=c.getresponse()
        assert r.status in (302,303,307,308)
        loc=urlsplit(r.getheader('Location'))
        assert not loc.netloc
        return parse_qs(loc.query).get('invite', [''])[0]=='expired'
    finally:c.close()

def run(f,b,where):
    pics=artwork(b)
    out={'clients':4,'layout':[]}
    a,x,c,d=[artist(b,pics,i,prefs={'voxora-room-view':'grid'} if i==0 else None) for i in range(4)]
    c.add_init_script(script="""window.qaStreams=[];window.EventSource=class extends EventSource{
        constructor(...args){super(...args);qaStreams.push(this);}
    };""")
    server=Client(f.origin,'Проверка')
    secret=secrets.token_urlsafe(14)
    open_lobby(a,f.origin)
    a.click('#newRoomRail')
    a.fill('#newRoomTitle','Музыкальная студия')
    a.fill('#name','Алина')
    if not a.is_visible('#password'):a.click('details.advanced summary')
    a.fill('#password',secret)
    if not a.is_checked('#newRoomListed'):a.check('#newRoomListed')
    a.click('#join')
    a.wait_for_selector('#leave')
    target=urlsplit(a.url).path.rsplit('/',1)[-1]
    lookup=lambda key:next(r for r in server.get('/api/rooms')['rooms'] if r['id']==key)
    assert lookup(target)['protected']
    pref(a)
    inject_single_fault(a,'**/api/room/options',acknowledged=False)
    a.select_option('#roomLimitSelect','6')
    until(a,"()=> document.querySelector('#roomLimitSelect').value==='12'&&!document.querySelector('#roomLimitSelect').disabled")
    assert lookup(target)['maxParticipants']==12
    submit(a,lambda:a.select_option('#roomLimitSelect','8'))
    submit(a,lambda:a.locator('#roomListenOnly').locator('xpath=..').click())
    a.fill('#roomTopicInput','Репетиция в 20:00')
    submit(a,lambda:a.click('#saveRoomTopic'))
    submit(a,lambda:a.select_option('#roomSoundboardPolicy','owner'))
    submit(a,lambda:a.locator('#roomListed').locator('xpath=..').click())
    assert not any(it['id']==target for it in server.get('/api/rooms')['rooms'])
    submit(a,lambda:a.locator('#roomListed').locator('xpath=..').click())
    confirmed=lookup(target)
    assert confirmed['listenOnly'] and confirmed['maxParticipants']==8 and confirmed['topic']=='Репетиция в 20:00'
    out['roomSettings']=['rollbackOnRequestLoss','limit','topic','listenOnly','soundboardPolicy','listed']
    a.click('#closeModal')
    submit(a,lambda:a.click('#roomAccess'))
    assert lookup(target)['closed']
    submit(a,lambda:a.click('#roomAccess'))
    assert not lookup(target)['closed']
    out['lock']=True
    a.click('#copy')
    normal=a.input_value('#inviteUrl')
    assert normal==a.url and not urlsplit(normal).query
    a.click('.vn-expiring summary')
    a.click('[data-inv-hours="1"]')
    a.click('[data-inv-uses="1"]')
    save(a,where,'35-invitation')
    layouts(a,'.invite-modal',out)
    submit(a,lambda:a.click('#makeExpiringInvite'),'/api/invite/create')
    link=a.input_value('#expiringInviteUrl')
    assert link.startswith(f.origin+'/i/')
    assert not expires(f.origin,link)
    assert 'один вход' in a.locator('[data-expiry]').inner_text()
    a.click('#doneInvite')
    join(x,link,'Марк')
    assert not urlsplit(x.url).query
    assert expires(f.origin,link)
    out['limitedInvite']={'outsidePassword':True,'maxUses':1,'expiredAfterJoin':True,'canonicalOrigin':True}
    print('invite consumed',flush=True)
    assert not x.locator('#roomAccess').count()
    x.click('#copy')
    assert not x.locator('[data-inv-hours]').count()
    x.click('#doneInvite')
    x.wait_for_selector('#mute[aria-pressed=true]')
    a.locator('[data-peer-inspect]:visible').first.click()
    a.wait_for_selector('[data-inspector-grant]')
    assert a.locator('[data-inspector-grant]').inner_text()=='Дать слово'
    save(a,where,'36-permissions')
    submit(a,lambda:a.click('[data-inspector-grant]'),'/api/room/speak')
    a.locator('[data-inspector-grant]').filter(has_text='Вернуть в слушатели').wait_for()
    assert x.get_attribute('#mute','aria-pressed')=='true'
    x.click('#mute')
    x.wait_for_selector('#mute[aria-pressed=false]')
    wait_audio(a);wait_audio(x)
    submit(a,lambda:a.click('[data-inspector-grant]'),'/api/room/speak')
    x.wait_for_selector('#mute[aria-pressed=true]')
    if x.is_enabled('#mute'):x.click('#mute')
    x.wait_for_timeout(450)
    assert x.get_attribute('#mute','aria-pressed')=='true'
    out['permission']=['noOwnerControls','grantNeedsUserUnmute','duplexOpus','revokedMicLocked']
    submit(a,lambda:a.click('[data-inspector-grant]'),'/api/room/speak')
    x.click('#mute')
    a.keyboard.press('Escape')
    wait_audio(a)
    print('permissions',flush=True)

    open_lobby(c,f.origin)
    create(c,'Посиделки','Дима')
    origin_url=c.url
    source=urlsplit(origin_url).path.split('/')[-1]
    join(d,origin_url,'Ника')
    wait_audio(d);wait_audio(c)
    c.evaluate('window.oldStream=qaStreams.at(-1)')
    c.click('#roomDirectory')
    room_button=f'.vn-catalogue [data-directory-room="{target}"]'
    c.wait_for_selector(room_button)
    c.fill('[data-directory-search]','репетиция')
    assert c.locator('.vn-catalogue-row').count()==1
    c.keyboard.press('ArrowDown')
    assert c.evaluate("document.activeElement?.dataset.directoryRoom") ==target
    c.fill('[data-directory-search]','Марк')
    assert not c.locator('.vn-catalogue-row').count()
    c.keyboard.press('Escape')
    c.wait_for_selector(room_button)
    c.click(f'.vn-catalogue [data-directory-fav="{target}"]')
    c.click('[data-directory-filter=saved]')
    assert c.locator('.vn-catalogue-row').count()==1
    c.click('[data-directory-filter=all]')
    c.locator('[data-directory-search]').focus()
    save(c,where,'37-directory')
    layouts(c,'.room-directory-modal',out)
    c.click(room_button)
    c.wait_for_selector('[data-switch-password]')
    save(c,where,'38-switch')
    layouts(c,'.room-switch-modal',out)
    c.fill('[data-switch-password]','')
    c.click('[data-switch-cancel]')
    assert c.url==origin_url
    c.wait_for_selector(room_button)
    assert c.evaluate("document.activeElement?.dataset.directoryRoom")==target
    c.click(room_button)
    c.fill('[data-switch-password]',secrets.token_hex(12))
    submit(c,lambda:c.click('[data-switch-confirm]'),'/api/join',403)
    c.wait_for_selector('[data-switch-password][aria-invalid=true]')
    assert c.url==origin_url and lookup(source)['participants']==2
    wait_audio(c);wait_audio(d)
    out['directory']=['searchTopic','privateRosterHidden','keyboardCancel','saved','wrongPasswordOriginalCallContinues']
    c.fill('[data-switch-password]',secret)
    submit(c,lambda:c.click('[data-switch-confirm]'),'/api/join')
    c.wait_for_selector('#leave')
    until(c,"id=>location.pathname.endsWith(id)",arg=target)
    c.evaluate("""()=>oldStream.dispatchEvent(new MessageEvent('kicked',{data:'{}'}))""")
    c.wait_for_timeout(500)
    assert c.url==normal and c.is_visible('#leave')
    assert lookup(source)['participants']==1 and lookup(target)['participants']==3
    out['switch']={'sourcePeers':1,'destinationPeers':3,'staleDisconnectIgnored':True}
    print('switch',flush=True)
    opponent=a.locator('.person-card').filter(has_text='Дима')
    opponent.locator('[data-peer-inspect]:visible').first.click()
    a.click('[data-inspector-kick]')
    layouts(a,'.kick-modal',out)
    submit(a,lambda:a.click('#confirmKick'),'/api/admin/kick')
    until(c,"()=>location.pathname==='/'&&!document.querySelector('#leave')&&!!document.querySelector('.classic-lobby')")
    assert not c.evaluate("document.querySelector('#password')?.value")
    assert lookup(target)['participants']==2
    out['kick']=True
    wait_audio(x)
    a.click('#roomDirectory')
    a.click('[data-delete-current-room]')
    a.fill('[data-delete-confirm]','other-room')
    assert not a.is_enabled('[data-delete-submit]')
    a.fill('[data-delete-confirm]',target)
    assert a.is_enabled('[data-delete-submit]')
    a.click('[data-delete-cancel]')
    assert lookup(target)['participants']==2
    a.click('#roomDirectory')
    a.click('[data-delete-current-room]')
    layouts(a,'.room-delete-modal',out)
    a.fill('[data-delete-confirm]',target)
    submit(a,lambda:a.click('[data-delete-submit]'),'/api/room/delete')
    for page in (a,x):until(page,"()=>location.pathname==='/'&&!document.querySelector('#leave')&&!!document.querySelector('.classic-lobby')")
    assert not any(it['id']==target for it in server.get('/api/rooms')['rooms'])
    out['delete']=['exactRoomCode','cancel','confirmed','bothDisconnected']
    out['errors']=sum((p.faults for p in (a,x,c,d)),[])
    assert not out['errors'],out['errors']
    assert not any(r[-1] for r in out['layout'])
    return out

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('output',type=Path);parser.add_argument('--shots',type=Path)
    args=parser.parse_args()
    with Fixture() as f,browser() as b:
        result=run(f,b,args.shots)
        args.output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')

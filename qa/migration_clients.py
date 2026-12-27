"""Real .41 static assets, account endpoints, and isolated browser origins.

All Playwright requests are answered by a disposable Rust process on loopback,
including requests shown to Chromium as coming from the old IP and the domain.
A closed loopback proxy blocks any unhandled browser request. No TLS overrides.
This checks application behaviour, not the remote TLS chain. No profile content is written to disk.
"""
import argparse,json,socket
from pathlib import Path
from http.client import HTTPConnection
from urllib.parse import urlsplit,quote
from fixture import Fixture
from local import browser,client,STORE,until
from contacts_clients import register
from chat_clients import record
from stage_clients import save

NEW='https://veynelo.ru'
IP='5.16.20.122'
OLD='https://'+IP
HTTP='http://'+IP
PRIVATE='https://room.example'
PORT=OLD+':8787'
ALLOWED=(OLD,HTTP,NEW,PRIVATE,PORT)

def store(origin,values):
    return dict(origin=origin,localStorage=[dict(name=k,value=v) for k,v in {**STORE,**values}.items()])

class Origins:
    def __init__(self,f,b,seeds):
        self.f=f
        # Playwright does not intercept the second request of an HTTP redirect.
        # Block that and other unhandled network requests in the context.
        self.closed_port=socket.socket()
        self.closed_port.bind(('127.0.0.1',0))
        local_only={'server':'http://127.0.0.1:'+str(self.closed_port.getsockname()[1])}
        self.p=client(b,proxy=local_only,storage_state=dict(cookies=[],origins=[store(k,v) for k,v in seeds.items()]))
        self.p.set_default_timeout(18000)
        self.requests=[]
        self.blocked=0
        self.ctx=self.p.context
        self.ctx.route('**/*',self.answer)
        self.ctx.route_web_socket('**/*',lambda ws:ws.close(code=1000,reason='offline'))
    def answer(self,route):
        req=route.request
        u=urlsplit(req.url)
        origin=u.scheme+'://'+u.netloc
        if origin not in ALLOWED or req.method not in ('GET','HEAD','POST','OPTIONS') or u.path.startswith('//'):
            self.blocked+=1
            return route.abort()
        self.requests.append((origin,u.path))
        if req.resource_type=='eventsource' or u.path.endswith('/stream'):
            return route.fulfill(status=204)
        path=u.path or '/'
        if u.query:path+='?'+u.query
        headers={'Origin':self.f.origin}
        for n,v in req.headers.items():
            if n.startswith('x-') or n in ('content-type','range','accept'):
                headers[n]=v
        con=HTTPConnection('127.0.0.1',self.f.port,timeout=10)
        try:
            con.request(req.method,path,req.post_data_buffer,headers)
            res=con.getresponse()
            body=res.read()
            tx={k:v for k,v in res.getheaders() if k.lower() not in
                ('content-length','connection','date','set-cookie','transfer-encoding')}
            if 300<=res.status<400 and res.status!=304:raise AssertionError('Resolve redirects on loopback first')
            route.fulfill(status=res.status,headers=tx,body=body)
        finally:con.close()
    def visit(self,url):
        self.p.goto(url,wait_until='commit')
    def memory(self,origin):
        for entry in self.ctx.storage_state()['origins']:
            if entry['origin']==origin:
                return {row['name']:row['value'] for row in entry['localStorage']}
        return {}
    def check(self):
        assert not self.p.faults and not self.blocked,(len(self.p.faults),self.blocked)
        self.ctx.close()
        self.closed_port.close()


def bridge_page(f,b,suffix=''):
    from desktop_bridge import adapter
    p=client(b)
    p.set_default_timeout(15000)
    p.add_init_script(script='('+adapter+')();'+"""
      qaBridge.connection={mode:'local',error:'offline',preferredUrl:'https://5.16.20.122'};
      voxoraDesktop.getConnection=async()=>({...qaBridge.connection});
      voxoraDesktop.connectToServer=async addr=>{
        qaBridge.changes.push(addr);
        if(qaBridge.pending)await new Promise(ok=>qaBridge.resolve=ok);
        return {ok:!!qaBridge.confirm};
      };
    """+suffix)
    p.goto(f.origin+'/')
    return p

def desktop_cases(f,b,where,report):
    from local import create
    p=bridge_page(f,b)
    panel='.vn-address-retry'
    button='[data-retry-address]'
    changes=lambda:p.evaluate('qaBridge.changes.length')
    fire=lambda:p.evaluate("window.dispatchEvent(new Event('online'))")
    p.wait_for_selector(button)
    assert changes()==1
    p.click('#lobbySettings')
    p.wait_for_selector('.vn-preferences')
    fire()
    p.wait_for_timeout(150)
    assert changes()==1
    p.keyboard.press('Escape')
    p.wait_for_selector('.vn-preferences',state='hidden')
    save(p,where,'address-retry')
    for w,h in [(320,550),(390,800),(980,560),(1440,860),(2560,1440)]:
        p.set_viewport_size(dict(width=w,height=h))
        p.wait_for_timeout(120)
        assert p.locator(panel).evaluate("""el=>{
          const r=el.getBoundingClientRect();
          return r.x>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight&&
            [...el.querySelectorAll('button,div')].every(e=>e.scrollWidth<=e.clientWidth+1);
        }"""),(w,h)
        if w==390:save(p,where,'address-retry-narrow')
    p.set_viewport_size(dict(width=1440,height=900))
    p.evaluate('qaBridge.pending=true')
    fire()
    p.wait_for_selector(button+':disabled')
    assert changes()==2
    fire()
    p.evaluate('qaBridge.resolve()')
    p.wait_for_selector(button+':enabled')
    assert changes()==2
    p.evaluate('qaBridge.pending=false')
    p.click('[data-retry-later]')
    fire()
    p.wait_for_timeout(180)
    assert changes()==2
    p.click(button)
    p.wait_for_selector(button+':enabled')
    assert changes()==3 and p.evaluate("qaBridge.changes.every(v=>v==='https://veynelo.ru')")
    p.evaluate("qaBridge.connection.preferredUrl='https://room.example'")
    p.click(button)
    p.wait_for_selector(panel,state='detached')
    assert changes()==3
    assert not p.faults
    p.context.close()
    record(report,'bridgeOfflineRetryAndDismissal',dict(attempts=3,sizes=5,staleTargetSkipped=True))
    p=bridge_page(f,b)
    p.wait_for_selector(button)
    until(p,"()=>qaBridge.changes.length===2",timeout=14000)
    p.wait_for_selector(button+':enabled')
    record(report,'automaticRetryOnIdleDesktop')
    create(p,'Комната','Лев')
    fire()
    p.wait_for_timeout(200)
    assert changes()==2
    assert p.evaluate("!!localStorage.getItem('veynelo-desktop-session')")
    p.reload()
    p.wait_for_selector('#leave')
    assert changes()==0
    fire()
    p.wait_for_timeout(180)
    assert changes()==0
    p.click('#leave')
    if p.locator('.modal-bg:visible').count():
        exit_button=p.locator('.modal-bg:visible button').filter(has_text='Выйти')
        if exit_button.count():exit_button.last.click()
    p.wait_for_selector('#newRoomRail')
    until(p,"()=>qaBridge.changes.length===1")
    p.wait_for_selector(button)
    assert not p.faults
    p.context.close()
    record(report,'resumeLiveSessionBeforeAddressAndRetryAfterExit')

    p=bridge_page(f,b,'qaBridge.confirm=true;')
    until(p,"()=>document.querySelector('#vnBootState')?.textContent.includes('veynelo.ru')")
    assert changes()==1 and not p.locator('#newRoomRail').count()
    p.context.close()
    record(report,'desktopSwitchHandedOffBeforeAppImport')
def cases(f,b,where):
    report={'method':'Chromium intercepted HTTP(S) origins, every request served by disposable 17.0.41 on loopback. Service workers disabled. Native calls are adapters. No DNS or TLS test here.'}
    src=register(f.origin,'Алина')
    dest=register(f.origin,'Марк')
    old_values={'voxora-member-key':src.key,'voxora-name':src.name,'voxora-ptt':'1','voxora-room-view':'field'}
    domain={'voxora-member-key':dest.key,'voxora-name':dest.name,'voxora-room-view':'grid','voxora-ptt':'0'}
    env=Origins(f,b,{OLD:old_values,NEW:domain})
    p=env.p
    env.visit(OLD+'/?secret=must-not-travel#ignore')
    p.wait_for_url(NEW+'/')
    p.wait_for_selector('[data-profile-edit]')
    assert p.locator('[data-profile-edit] span').first.inner_text()==dest.name
    assert all(env.memory(NEW).get(k)==v for k,v in domain.items())
    assert all(env.memory(OLD).get(k)==v for k,v in old_values.items())
    assert not any(path.startswith('/api/') for site,path in env.requests if site==OLD)
    assert any(path.startswith('/api/') for site,path in env.requests if site==NEW)
    p.reload()
    p.wait_for_selector('[data-profile-edit]')
    assert env.memory(NEW)['voxora-member-key']==dest.key
    env.check()
    record(report,'savedAccountsIsolatedAfterNavigationAndRestart')

    env=Origins(f,b,{HTTP:old_values,NEW:{}})
    p=env.p
    env.visit(HTTP+'/')
    p.wait_for_url(NEW+'/')
    p.wait_for_selector('[data-account-open]')
    assert env.memory(NEW).get('voxora-member-key')!=src.key
    assert env.memory(HTTP)['voxora-member-key']==src.key
    code=src.post('/api/account/link-code',{})['code']
    p.click('[data-account-open]')
    p.click('#vnSignMode [data-mode=code]')
    p.fill('#vnCode',str(code))
    p.click('.account-form [type=submit]')
    p.wait_for_selector('[data-profile-edit]')
    assert p.locator('[data-profile-edit] span').first.inner_text()==src.name
    assert env.memory(NEW)['voxora-member-key']!=src.key
    p.reload()
    p.wait_for_selector('[data-profile-edit]')
    env.check()
    record(report,'emptyDomainCanLinkUsingOneTimeCodeWithoutSharingStorageKey')

    slug=quote('Клуб')
    src.join('invited')
    path=src.room('/api/invite/create',dict(hours=1,uses=3))['path']
    invite=path.rsplit('/',1)[1]
    con=HTTPConnection('127.0.0.1',f.port,timeout=5)
    try:
        con.request('GET',path)
        res=con.getresponse()
        assert res.status==307
        resolved=res.getheader('Location')
        assert resolved=='/room/invited?invite='+invite
    finally:con.close()
    record(report,'resolvedShortLinkViaLoopback')
    paths=[
        ('/room/'+slug+'?auth=discard&invite='+invite+'#private','/room/'+slug+'?invite='+invite),
        (resolved+'&api=discard',resolved),
        ('/room/ordinary?invite=invalid','/room/ordinary')]
    for source,expected in paths:
        env=Origins(f,b,{OLD:{},NEW:{}})
        env.visit(OLD+source)
        env.p.wait_for_url(NEW+expected,wait_until='commit')
        env.check()
    record(report,'strippedInviteRoutes',len(paths))
    for site in [PRIVATE,PORT]:
        env=Origins(f,b,{site:{}})
        env.visit(site+'/')
        env.p.wait_for_selector('#newRoomRail')
        assert env.p.url==site+'/' and not any(o==NEW for o,path in env.requests)
        env.check()
    record(report,'thirdPartyAndCustomPortUnchanged')
    desktop_cases(f,b,where,report)
    return report

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('output',type=Path)
    parser.add_argument('--shots',type=Path)
    opt=parser.parse_args()
    with Fixture(turn=False) as f,browser() as b:report=cases(f,b,opt.shots)
    opt.output.write_text(json.dumps(report,ensure_ascii=False,indent=1)+'\n')

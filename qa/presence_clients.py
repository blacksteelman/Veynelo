"""Use the original Rust presence endpoint. Never record its ids, keys or session bodies."""
from pathlib import Path
import argparse,json,time
from fixture import Fixture
from local import browser,open_lobby,create,join,wait_audio,until
from stage_clients import artist,artwork,save

async_key='voxora-presence-visible'
PRIV='[data-presence-visible]'
HEAD='.presence-heading [data-presence-refresh]'
SEARCH='.vn-people-search input'
ONLINE='[data-presence-filter=online]'
CALL='[data-presence-filter=call]'
PEERS='[data-presence-peer]'
ROW='.presence-person'
QRY="""async()=>{const response=await fetch('/api/presence');return (await response.json()).people?.map(e=>e.name);}"""

def roster(p):
    return p.locator(PEERS).filter(has_text='Марк').first
def consent(p,value):
    until(p,"want=>document.querySelector('[data-presence-visible]').getAttribute('aria-checked')===want",12000,value)
def run(f,b,where):
    art=artwork(b)
    p=artist(b,art,0,prefs={'voxora-room-view':'field'})
    q=artist(b,art,1,1100,752,prefs={'voxora-room-view':'compact'})
    z=artist(b,art,2,1068,690,prefs={'voxora-name':'Марк'})
    result={'origin':'Local original Rust .41 and isolated coturn. Two Chromium callers and a distinct lobby visitor sharing the same display name.'}
    requests=[]
    def inspect(req):
        if req.url.endswith('/api/presence'):
            requests.append(req.method if req.method=='GET' else str(req.post_data_json.get('action','heartbeat')))
    p.on('request',inspect)
    for page in (p,q,z):page.set_default_timeout(18000)
    open_lobby(p,f.origin);create(p,'Клуб настольных игр')
    join(q,p.url,'Марк')
    open_lobby(z,f.origin)
    for page in (p,q):wait_audio(page,30000)
    before=len(requests)
    since=time.monotonic()
    z.click('#lobbyPresenceToggle')
    z.click(PRIV)
    consent(z,'true')
    z.wait_for_selector(ROW)
    assert z.evaluate(QRY)==['Марк']
    while time.monotonic()-since<15.3:p.wait_for_timeout(400)
    result['requestsForClosedOptedOutPanel15s']=requests[before:]
    assert not requests[before:],requests
    p.click('#roomPresenceToggle')
    roster(p).wait_for()
    p.wait_for_selector(PEERS+' .vn-portrait-image.is-ready')
    assert p.locator(PEERS+' .vn-portrait-image').count()==2
    assert not p.is_checked(PRIV)
    p.fill(SEARCH,'маРК')
    assert p.locator(PEERS).count()==1
    p.press(SEARCH,'Escape')
    assert p.locator(PEERS).count()==2
    q.click('#mute')
    p.wait_for_selector(PEERS+' small:text-is("Микрофон выключен")')
    save(p,where,'people-in-call')
    roster(p).click()
    p.wait_for_selector('.participant-inspector-bg')
    assert 'Марк' in p.inner_text('#participantInspectorName')
    p.click('.participant-inspector-bg .inspector-close')
    q.click('#mute')
    p.press(CALL,'ArrowRight')
    p.wait_for_selector(ROW)
    assert p.locator(ROW).count()==1
    assert not p.locator(ROW+' img').count()
    assert not p.locator(PEERS).count()
    result['identicalNameNoAssociation']=True
    p.click(PRIV)
    consent(p,'true')
    until(p,'()=>document.querySelectorAll(".presence-person").length===2')
    assert p.locator(ROW+' img').count()==1
    save(p,where,'people-server')
    p.fill(SEARCH,'настольных')
    assert p.locator(ROW).count()==1
    p.fill(SEARCH,'')
    attempt=[]
    def deny(route):
        req=route.request
        if req.method=='POST' and req.post_data_json.get('action')=='hide':
            attempt.append('failed hide');route.abort('connectionfailed')
        else:route.continue_()
    p.route('**/api/presence',deny)
    p.click(PRIV)
    p.wait_for_selector('[data-hide-again]:visible')
    assert attempt
    consent(p,'mixed')
    assert p.evaluate("localStorage.getItem('voxora-presence-visible')")=='0'
    assert 'Алина' in z.evaluate(QRY)
    position=len(requests)
    save(p,where,'people-hide-uncertain')
    p.unroute('**/api/presence',deny)
    p.click('[data-hide-again]')
    consent(p,'false')
    until(z,'async()=>!(await ('+QRY+')()).includes("Алина")')
    assert 'heartbeat' not in requests[position:],requests
    result['failedHide']={'notice':True,'hiddenAfterRetry':True,'noUnintendedPublication':True}
    z.click(PRIV)
    consent(z,'false')
    assert not z.evaluate(QRY)
    p.click(CALL)
    roster(p).wait_for()
    p.click('[data-presence-close]')
    assert not p.is_visible('#serverMembers')
    p.set_viewport_size({'width':380,'height':630})
    p.click('#mobileMembersToggle')
    roster(p).wait_for()
    save(p,where,'people-mobile')
    p.click('#closeMobileMembers')
    assert not p.is_visible('#serverMembers')
    result['queries']=['call peer','room name']
    result['mobileClose']=True
    result['callerProfileAndMute']=True
    result['requests']=requests
    result['errors']=p.faults+q.faults+z.faults
    assert not result['errors'],result['errors']
    return result

if __name__=='__main__':
    args=argparse.ArgumentParser()
    args.add_argument('output',type=Path);args.add_argument('--shots',type=Path)
    opts=args.parse_args()
    with Fixture() as f,browser() as b:
        r=run(f,b,opts.shots)
        opts.output.write_text(json.dumps(r,ensure_ascii=False,indent=2)+'\n')
        print(r)

"""Test the two opt-in bridges with metadata-only events and the real 17.0.41 server."""
import argparse,json
from pathlib import Path
from fixture import Fixture
from local import browser,create,join,open_lobby,wait_audio,until
from stage_clients import artwork,artist,save
from chat_clients import inject_single_fault

NATIVE="""(()=>{
 let listener;
 window.changes=0;
 const snapshot=(fields={})=>({available:true,sources:[{id:'player1',name:'Проигрыватель'}],
   track:{title:'Тест сеанса',artist:'Стенд 1',sourceId:'player1',source:'Проигрыватель',durationMs:90000,positionMs:32000,sampledAt:Date.now(),status:'playing',...fields}});
 window.voxoraDesktop={configureMusic:async opts=>{changes++;return snapshot()},
 onMusicChanged:fn=>listener=fn};
 window.setPlayer=fields=>listener(snapshot(fields));
})()"""
EXTENSION="""(()=>{
 window.reads=0;
 window.addEventListener('message',e=>{
    if(e.source!==window||e.data?.type!=='veynelo-read-browser-music')return;
    window.reads++;
    const track={service:'zvuk',artist:'Стенд 2',title:'Тест расширения',unknown:'must be dropped'};
    window.postMessage({type:'veynelo-browser-music',id:'invalid',track:{...track,title:'wrong id'}},location.origin);
    if(window.noRelay)return;
    window.postMessage({type:'veynelo-browser-music',id:e.data.id,track},location.origin);
 });
})()"""
CARD='.person-card veynelo-music-card [slot=title]'
def flip(p):
    p.locator('[data-music-pref=enabled]').locator('xpath=..').click()
def show(p):
    if not p.is_visible('#roomMusic'):p.click('#vnRoomMore')
    p.click('#roomMusic')
    p.wait_for_selector('.music-activity-modal')
def close(p):
    p.click('.music-activity-modal [data-feature-close]')
    p.wait_for_selector('.music-activity-modal',state='detached')
def run(f,b,where):
    art=artwork(b)
    a=artist(b,art,prefs={'voxora-room-view':'grid'})
    z=artist(b,art,1,prefs={'voxora-room-view':'grid','veynelo-music-preferences-v2':'{"enabled":true}'})
    a.add_init_script(script=NATIVE)
    z.add_init_script(script=EXTENSION)
    native,extension=[],[]
    def track_event(request,dest):
        if request.url.endswith('/api/music/local') and request.method=='POST':
            dest.append(request.post_data_json.get('track'))
    a.on('request',lambda req:track_event(req,native))
    z.on('request',lambda req:track_event(req,extension))
    open_lobby(a,f.origin)
    create(a)
    join(z,a.url)
    wait_audio(z)
    assert not a.evaluate('changes') and not z.evaluate('reads')
    assert not native and not extension
    report={'platform':'17.0.41 Rust + 2 Chromium clients, simulated local metadata IPC and extension',
        'independentConsent':True}
    show(a)
    flip(a)
    z.locator(CARD).filter(has_text='Тест сеанса').first.wait_for()
    save(a,where,'34-activity')
    close(a)
    z.locator('[data-peer-inspect]:visible').first.click()
    detail=z.locator('.participant-inspector')
    detail.locator('veynelo-music-card [slot=title]').wait_for()
    volume=detail.locator('#participantVolume')
    volume.focus()
    z.evaluate("window.remember=document.querySelector('.person-card[data-local=false]')")
    a.evaluate("setPlayer({title:'Новый сеанс'})")
    detail.locator('veynelo-music-card [slot=title]').filter(has_text='Новый сеанс').wait_for()
    assert volume.evaluate('v=>v===document.activeElement')
    assert z.evaluate("remember.isConnected")
    z.keyboard.press('Escape')
    report['changeInPlace']=True
    a.evaluate("setPlayer({status:'paused'})")
    z.locator(CARD).first.wait_for(state='detached')
    report['pausedHidden']=True
    inject_single_fault(a,'**/api/music/local',acknowledged=True)
    a.evaluate("setPlayer({title:'Сеанс без подтверждения'})")
    z.locator(CARD).filter(has_text='Сеанс без подтверждения').first.wait_for()
    show(a)
    flip(a)
    z.locator(CARD).first.wait_for(state='detached')
    close(a)
    assert native[-1] is None
    report['clearAfterAckLoss']=True
    show(z)
    assert not z.is_checked('[data-music-pref=enabled]')
    flip(z)
    a.locator(CARD).filter(has_text='Тест расширения').first.wait_for()
    assert z.evaluate('reads')==1
    assert len(extension)==1 and 'unknown' not in extension[0] and extension[0]['title']=='Тест расширения'
    report['extensionOnce']=True
    for w,h in [(1440,900),(740,490),(390,844),(320,535)]:
        z.set_viewport_size(dict(width=w,height=h))
        z.wait_for_timeout(210)
        modal=z.locator('.music-activity-modal')
        assert modal.evaluate('e=>e.clientWidth+2>=e.scrollWidth')
    z.set_viewport_size(dict(width=1440,height=900))
    inject_single_fault(z,'**/api/music/local',acknowledged=False)
    flip(z)
    a.locator(CARD).first.wait_for(state='detached',timeout=8500)
    assert len(extension)>=3 and extension[-2:]==[None,None]
    report['retryOnLostClear']=True
    z.evaluate('window.noRelay=true')
    flip(z)
    z.locator('[data-music-capability]').filter(has_text='Расширение не отвечает').wait_for()
    flip(z)
    close(z)
    n=z.evaluate('reads')
    z.wait_for_timeout(5400)
    assert z.evaluate('reads')==n and not a.locator(CARD).count()
    report['probesAfterOptOut']=0
    report['missingRelayReported']=True
    wait_audio(a)
    report['errors']=a.faults+z.faults
    assert not report['errors'],report['errors']
    return report

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('output',type=Path);parser.add_argument('--shots',type=Path)
    o=parser.parse_args()
    with Fixture() as f,browser() as b:
        result=run(f,b,o.shots)
        print(result)
        o.output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')

"""Real disk profiles. Launch a fresh Chromium process per phase against a
loopback .41 service. No update(), no operator reload and no account reseeding.
Only the disposable first 17.0.41 launch has a profile fixture.
"""
from argparse import ArgumentParser
from pathlib import Path
from tempfile import TemporaryDirectory
import time,json,hashlib,shutil
from playwright.sync_api import sync_playwright,Error
from against_joint import expand
from fixture import Fixture
from local import CHROMIUM,STORE,until,validate
from contacts_clients import register,connect
from chat_clients import live,textrow
from update_clients import inventory
from stage_clients import save

original='voxora-v17.0.41-1'
roots=['assets-v17.json','index.html','sw.js']
skin=dict(surface='midnight',mode='dark',accent='#dc964f',textSize=15,density='balanced')
values={
    'voxora-voice-input':'61','voxora-voice-output':'87','voxora-gain':'0',
    'voxora-noise':'1','voxora-latency-mode':'balanced','voxora-ptt':'1',
    'voxora-ui-sound-volume':'33','voxora-notify-sound-volume':'23',
    'voxora-room-view':'field','voxora-level-peers':'0'
}
word='Сохранилась ли переписка после обновления?'

def checksum(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def copy_heads(source,target):
    for name in roots:
        incoming=target/('tmp-'+name)
        shutil.copyfile(source/name,incoming)
        incoming.replace(target/name)

def run(pw,profile,origin,info,phase,next_ui,user,dest=None,*,worker=True,offline=False,start=False):
    validate(origin)
    ctx=pw.chromium.launch_persistent_context(str(profile),executable_path=CHROMIUM,
        viewport={'width':1366,'height':820},locale='ru-RU',headless=True,
        permissions=['notifications','microphone','camera'],service_workers='allow' if worker else 'block',
        args=['--disable-background-networking','--disable-component-update','--no-first-run',
              '--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',
              '--autoplay-policy=no-user-gesture-required','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'])
    try:
        p=ctx.pages[0] if ctx.pages else ctx.new_page()
        p.set_default_timeout(24000)
        if start:
            prefs={**STORE,**values,'voxora-name':user.name,'voxora-member-key':user.key,
                   'voxora-design-v1':json.dumps(skin),'voxora-seen-release':'17.0',
                   'voxora-seen-ui':'17.0.41-next.1'}
            p.add_init_script(script="""if(location.hostname==='127.0.0.1'&&!localStorage.getItem('voxora-member-key'))
                for(const [key,value] of Object.entries(%s))localStorage.setItem(key,value);"""%json.dumps(prefs))
        if offline:ctx.set_offline(True)
        begin=time.monotonic()
        ms=lambda:round((time.monotonic()-begin)*1000)
        faults=[]
        p.on('pageerror',lambda err:faults.append(type(err).__name__))
        loads=[]
        def navigated(frame):
            if frame==p.main_frame and frame.url.startswith(origin+'/'):loads.append(ms())
        p.on('framenavigated',navigated)
        p.goto(origin+'/',wait_until='commit')
        p.wait_for_selector('#newRoomRail')
        first=ms()
        initialUI=p.evaluate('()=>document.documentElement.dataset.nextRelease') or '17.0.41'
        target=info['cache'] if next_ui else original
        expected=info['slot'] if next_ui else ''
        control=info['version'] if next_ui else ''
        state="""async ([want,key,managed])=>{
          const marker=document.documentElement.dataset.nextSlot||'';
          const reg=managed?await navigator.serviceWorker.getRegistration():null;
          const keys=await caches.keys();
          return !!document.querySelector('#newRoomRail')&&marker===want&&(!managed||
            navigator.serviceWorker?.controller?.state==='activated'&&reg?.active?.state==='activated'&&
            !reg?.waiting&&!reg?.installing&&keys.length===1&&keys[0]===key);
        }"""
        deadline=time.monotonic()+45
        while True:
            try:
                if p.evaluate(state,[expected,target,worker]):break
            except Error as error:
                if 'context was destroyed' not in str(error) and 'navigation' not in str(error):raise
            if time.monotonic()>deadline:
                raise AssertionError((phase,loads,p.evaluate(inventory),faults))
            p.wait_for_timeout(110)
        visible=ms()
        print("Visible",phase,initialUI,first,visible,loads,flush=True)
        # Observe a potential second reload without asking the page to refresh.
        p.wait_for_timeout(1750)
        cache=p.evaluate(inventory)
        if worker:
            assert len(cache)==1 and cache[0]['key']==target and not cache[0]['privateData'],cache
        else:assert not cache
        assert p.evaluate('()=>document.documentElement.dataset.nextRelease||""')==control
        assert p.evaluate('()=>document.documentElement.dataset.nextSlot||""')==expected
        assert p.evaluate('key=>key===localStorage.getItem("voxora-member-key")',user.key)
        kept=p.evaluate("items=>Object.keys(items).filter(k=>localStorage.getItem(k)===items[k])",values)
        assert set(kept)==set(values),set(values)-set(kept)
        retained=p.evaluate('''skin=>{
            const config=JSON.parse(localStorage.getItem('voxora-design-v1'));
            return Object.keys(skin).filter(k=>skin[k]===config[k]);
        }''',skin)
        assert set(retained)==set(skin),retained
        assert p.evaluate('()=>document.documentElement.dataset.design')==skin['surface']
        dm=None
        if not offline:
            assert user.post('/api/account/me')['account']['id']==user.id
            if next_ui:
                p.wait_for_selector('[data-friend]')
                p.click('[data-friend]')
                live(p)
                textrow(p,word).wait_for()
                dm=True
                p.click('.channel-top [data-close]')
        save(p,dest,'relaunch-'+phase)
        assert len(loads) in (1,2) and not faults,(loads,faults)
        return dict(phase=phase,chromium=ctx.browser.version,serviceWorker=worker,offline=offline,cache=cache,
            firstUI=initialUI,firstLobbyMs=first,readyMs=visible,navigationsMs=loads,ui=control or '17.0.41',
            localFields=kept,themeFields=retained,memberKeyMatches=True,
            authenticated=None if offline else True,dmReadInClient=dm,noScriptFaults=True)
    finally:ctx.close()

def main():
    a=ArgumentParser()
    a.add_argument('file',type=Path)
    a.add_argument('digest')
    a.add_argument('out',type=Path)
    a.add_argument('--baseline',required=True,type=Path)
    a.add_argument('--shots',type=Path)
    a.add_argument('--mode',choices=['all','cached','direct'],default='all')
    a.add_argument('--allow-extra-reload',action='store_true',help='observe a previous release')
    a=a.parse_args()
    assert not a.out.exists()
    with TemporaryDirectory() as folder,sync_playwright() as pw:
        directory=Path(folder)
        package=expand(a.file,a.digest,directory)
        source=directory/'public'
        active=directory/'server'
        shutil.copytree(a.baseline,active)
        assert all(checksum(source/name)==checksum(active/name) for name in (p.relative_to(active)
            for p in active.rglob('*') if p.is_file()) if str(name) not in roots)
        shutil.copytree(source/package['slot'],active/package['slot'])
        results=dict(package=package,phases=[],operatorUpdateCalls=0,operatorReloads=0)
        with Fixture(active,turn=False) as host:
            one=register(host.origin,'Роман')
            two=register(host.origin,'Инга')
            connect(one,two)
            def step(phase,updated,profile='saved',**kwargs):
                print('Launch',phase,flush=True)
                result=run(pw,directory/profile,host.origin,package,phase,updated,one,a.shots,**kwargs)
                results['phases'].append(result)
                print('OK',phase,result['ui'],result['navigationsMs'],result['readyMs'],flush=True)
            if a.mode!='direct':step('original',False,start=True)
            if a.mode!='cached':step('original-direct',False,'direct',worker=False,start=True)
            two.post('/api/dm/'+one.id+'/send',{'text':word})
            copy_heads(source,active)
            if a.mode!='direct':
                step('updated',True)
                step('retained',True)
                step('offline',True,offline=True)
            if a.mode!='cached':step('direct',True,'direct',worker=False)
            copy_heads(a.baseline,active)
            if a.mode!='direct':step('rollback',False)
            if a.mode!='cached':step('rollback-direct',False,'direct',worker=False)
            copy_heads(source,active)
            if a.mode!='direct':step('reapplied',True)
        with a.out.open('x') as f:json.dump(results,f,indent=2,ensure_ascii=False)
        if not a.allow_extra_reload:
            for row in results['phases']:
                if row['ui']==row['firstUI'] and row['ui']==package['version']:
                    assert len(row['navigationsMs'])==1,row['phase']
if __name__=='__main__':main()

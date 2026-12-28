"""Browser-side promotion from stock and between two *different* slot paths.
Use approved local files. Observe actual SW network requests and verify every
stored public response. No external network destinations or OTA endpoints.
"""
import argparse,hashlib,json,shutil,tempfile
from pathlib import Path
from urllib.parse import urlsplit
from against_joint import expand
from fixture import Fixture
from local import browser,client,open_lobby,until
from preferences_clients import pref
from cache_reuse import STAGE,inventory
from stage_clients import save

VERIFY=r"""async key=>{
 const cache=await caches.open(key);
 const checked={};
 for(const request of await cache.keys()){
   const url=new URL(request.url);
   if(url.origin!==location.origin||url.username||url.password)throw Error('origin');
   const response=await cache.match(request);
   const bytes=await response.arrayBuffer();
   const d=await crypto.subtle.digest('SHA-256',bytes);
   checked[url.pathname+url.search]=Array.from(new Uint8Array(d),x=>x.toString(16).padStart(2,'0')).join('');
 }
 return checked;
}"""
def checksum(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def package(path,digest,stage):
    stage.mkdir()
    return expand(path,digest,stage)
def panel(p,expected):
    p.click('#vnCheck')
    p.wait_for_selector('#vnCheck:enabled')
    result=p.locator('[data-build-status]').get_attribute('data-tone')
    if result!=expected:raise AssertionError([expected,result,p.locator('[data-build-status]').inner_text()])
    assert p.locator('#vnRefresh').is_visible()==(result=='available')
    return result
def run(opts,app,case,folder,next_public,info):
    stage=folder/case
    active=stage/'public'
    if case=='stock':
        shutil.copytree(opts.baseline,active)
        assert checksum(active/'assets-v17.json')=='c8e5fa5e6a37fe51cc3242dd826a5f31f5d242f563be9b627fe15f805ffa0417'
        prefix='/'
    else:
        prior=package(opts.previous,opts.previousSHA256,stage)
        assert prior['slot']!=info['slot']
        prefix='/'+prior['slot']+'/'
    start_paths=json.loads((active/'assets-v17.json').read_bytes())
    slot='/'+info['slot']+'/'
    current=json.loads((next_public/'assets-v17.json').read_bytes())
    expected={url:checksum(next_public/url[1:].split('?')[0]) for url in current}
    media={u:(next_public/u[1:]).stat().st_size for u in current if
       u.startswith(slot) and u.endswith(('.webp','.ogg','.oga','.woff2','.png'))}
    shared={u for u in media if prefix+u[len(slot):] in start_paths and
            checksum(active/(prefix+u[len(slot):])[1:])==expected[u]}
    result=dict(case=case,initialAssets=len(start_paths),newAssets=len(current),identicalMedia=len(shared),checks=[])
    assert len(shared)>=10
    with Fixture(active,turn=False) as host:
        p=client(app,worker=True)
        p.set_default_timeout(22000)
        hits=[]
        def observe(req):
            if req.service_worker:
                uri=urlsplit(req.url)
                if uri.hostname=='127.0.0.1':hits.append(uri.path)
        p.context.on('request',observe)
        try:
            open_lobby(p,host.origin)
            until(p,'()=>!!navigator.serviceWorker.controller',timeout=30000)
            p.reload(wait_until='domcontentloaded')
            p.wait_for_selector('#newRoomRail')
            old=p.evaluate(inventory)
            assert len(old)==1 and old[0]['count']==len(start_paths) and not old[0]['privateData']
            affected=set()
            if case!='stock':
                p.click('#lobbySettings')
                pref(p,'updates')
                result['checks'].append(panel(p,'good'))
                if case=='missing':
                    # Model a storage eviction and an invalid cache entry.
                    victim=prefix+'next/orbit-night.webp'
                    replacement=prefix+'next/orbit-day.webp'
                    dropped=prefix+'sounds/dog-bark.ogg'
                    p.evaluate("""async ([key,v,r,d])=>{
                     const cache=await caches.open(key);
                     await cache.put(v,await cache.match(r));
                     if(!await cache.delete(d))throw Error('Missing eviction target');
                    }""",[old[0]['key'],victim,replacement,dropped])
                    affected={slot+'next/orbit-night.webp',slot+'sounds/dog-bark.ogg'}
                if case=='previous':
                    # A damaged inventory must not advertise an install.
                    (active/'assets-v17.json').write_text('["/index.html","/api/session"]')
                    result['checks'].append(panel(p,'error'))
                    shutil.copyfile(opts.baseline/'assets-v17.json',active/'assets-v17.json')
                    result['checks'].append(panel(p,'available'))
                    assert 'восстановлен' in p.locator('[data-build-status]').inner_text()
                    save(p,opts.shots,'version-restored')
            hits.clear()
            shutil.copytree(next_public/info['slot'],active/info['slot'])
            for control in ['assets-v17.json','index.html','sw.js']:
                shutil.copyfile(next_public/control,active/control)
            if case!='stock':
                result['checks'].append(panel(p,'available'))
                save(p,opts.shots,'version-changed')
            p.evaluate('window.__stillOpen=true')
            # Leave settings open to force the real NEXT idle vote.
            waiting=p.evaluate('async()=>Boolean((await navigator.serviceWorker.getRegistration()).waiting)')
            state='installed' if waiting else p.evaluate(STAGE.replace('try{await reg.update();','try{if(reg.installing){watch(reg.installing);return;}await reg.update();'))
            assert state in ('installed','activated'),state
            if case!='stock':
                until(p,'async()=>Boolean((await navigator.serviceWorker.getRegistration()).waiting)')
                assert p.evaluate('window.__stillOpen===true')
            else:
                until(p,'async()=>!((await navigator.serviceWorker.getRegistration()).installing)')
            now=p.evaluate(inventory)
            assert not any(x['privateData'] for x in now)
            assert any(item['key']==info['cache'] and item['count']==len(current) for item in now),now
            assert p.evaluate(VERIFY,info['cache'])==expected
            seen=set(hits)&set(media)
            reused=set(media)-seen
            code={'app.js','layout.js','next/voice-link.js','next/render.css','release.json',
                  'vendor/emoji/ru.json','vendor/noise/dist/rnnoise.wasm'}
            missing=sorted(x for x in code if slot+x not in hits)
            print('Requests',case,len(hits),'missing code',missing,flush=True)
            assert not missing,missing
            print(case,len(shared),len(reused),'missing',sorted(shared-reused),'extra',sorted(reused-shared),flush=True)
            assert reused==shared-affected,(sorted(shared-affected-reused),sorted(reused-shared))
            result.update(state=state,checkedResponses=len(expected),scriptAndWasmFetched=True,
               redownloadedUntrusted=len(affected),avoidedFiles=len(reused),
               avoidedContentBytes=sum(media[u] for u in reused),noUserDataInCache=True,
               activeSettingsBlocked=case!='stock')
            if case=='previous':
                p.keyboard.press('Escape')
                p.wait_for_selector('html[data-next-slot="'+info['slot']+'"] #newRoomRail',timeout=26000)
                p.click('#lobbySettings')
                pref(p,'updates')
                result['checks'].append(panel(p,'good'))
                assert p.locator('[data-online-version]').inner_text()==info['version']
                save(p,opts.shots,'version-installed')
                p.set_viewport_size(dict(width=360,height=680))
                save(p,opts.shots,'version-compact')
            assert not p.faults,p.faults
            return result
        finally:p.context.close()

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('package',type=Path)
    ap.add_argument('digest')
    ap.add_argument('previous',type=Path)
    ap.add_argument('previousSHA256')
    ap.add_argument('baseline',type=Path)
    ap.add_argument('report',type=Path)
    ap.add_argument('--shots',type=Path)
    opts=ap.parse_args()
    if opts.report.exists() or not __debug__:ap.error('Need a new report and active assertions')
    with tempfile.TemporaryDirectory() as temporary,browser(False) as app:
        root=Path(temporary)
        info=package(opts.package,opts.digest,root/'next')
        report=dict(browser=app.version,package=info,previous=opts.previousSHA256,cases=[])
        for case in ['stock','previous','missing']:
            report['cases'].append(run(opts,app,case,root,root/'next/public',info))
            opts.report.write_text(json.dumps(report,indent=2)+'\n')
    print('PASS slot media',flush=True)
if __name__=='__main__':main()

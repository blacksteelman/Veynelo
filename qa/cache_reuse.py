"""Real .41 origin and browser cache upgrades. No traffic outside the fixture.

Cases are independent. Modify the disposable file tree only. Partial
installation must never take control in a call or delete the active generation.
"""
from pathlib import Path
from urllib.parse import urlsplit
import argparse,hashlib,json,shutil,tempfile
from fixture import Fixture,HERE
from local import browser,client,open_lobby,create,until
from update_clients import inventory,update
from update_work import revision,PENDING,RESOURCE

STAGE=update.replace("'activated','redundant'","'installed','activated','redundant'")
PORTRAIT='/next/orbit-day.webp'
WAVES='/next/grooves-day.webp'
DIGEST=r"""async({key,url})=>{
    const response=await caches.match(url,{cacheName:key});
    if(!response)return null;
    const hash=await crypto.subtle.digest('SHA-256',await response.arrayBuffer());
    return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
}"""
def checksum(file):return hashlib.sha256(file.read_bytes()).hexdigest()

def exercise(build,app,case):
    with tempfile.TemporaryDirectory() as tmp:
        tree=Path(tmp)/'public'
        shutil.copytree(build,tree)
        paths=json.loads((tree/'assets-v17.json').read_text())
        media={file:(tree/file[1:]).stat().st_size for file in paths if
               file.startswith('/next/') and file.endswith('.webp') or
               file.startswith('/vendor/fonts/') and file.endswith('.woff2')}
        victim=tree/PORTRAIT[1:]
        assert PORTRAIT in paths and WAVES in paths and len(media)>5
        original=checksum(victim)
        with Fixture(tree,turn=False) as f:
            p=client(app,worker=True,prefs={'voxora-room-view':'field'})
            p.set_default_timeout(25_000)
            hits=[]
            def seen(req):
                if req.service_worker:
                    parsed=urlsplit(req.url)
                    if parsed.path in media or parsed.path in ('/app.js','/next/stereo.js','/index.html'):
                        hits.append(parsed.path)
            p.context.on('request',seen)
            try:
                open_lobby(p,f.origin)
                until(p,'()=>!!navigator.serviceWorker.controller',timeout=35_000)
                p.reload(wait_until='domcontentloaded')
                p.wait_for_selector('#newRoomRail')
                assert not p.evaluate(RESOURCE)
                create(p,'Новые ресурсы','Лев')
                p.evaluate('window.__qaLive=true')
                active=p.evaluate(inventory)
                assert len(active)==1 and not active[0]['privateData']
                assert active[0]['count']==len(paths)
                old=active[0]['key']
                assert p.evaluate(DIGEST,dict(key=old,url=PORTRAIT))==original
                first=set(hits)&set(media)
                assert first==media.keys(),sorted(set(media)-first)
                hits.clear()
                if case in ('changed','incomplete'):
                    # Intentionally substitute another existing local test
                    # plate in this revision. Leave the actual application alone.
                    shutil.copyfile(tree/WAVES[1:],victim)
                    assert checksum(victim)!=original
                target=checksum(victim)
                revision(tree.parent)
                if case in ('previous','incomplete'):
                    victim.unlink()
                if case=='evicted':
                    assert p.evaluate("async key=>(await caches.open(key)).delete('/next/orbit-day.webp')",old)
                outcome=p.evaluate(STAGE)
                after=p.evaluate(inventory)
                actual=sorted(set(hits)&set(media))
                assert p.evaluate('window.__qaLive===true') and p.is_visible('#leave')
                assert not p.evaluate(RESOURCE),case
                assert not any(r['privateData'] for r in after)
                report=dict(case=case,initialFiles=len(first),initialBytes=sum(media.values()),
                    requests=actual,codeRequest='/next/stereo.js' in hits,active=old,outcome=outcome,
                    avoidedMediaBytes=sum(n for key,n in media.items() if key not in actual),roomUnchanged=True)
                print(case,outcome,actual,report['codeRequest'],report['avoidedMediaBytes'],flush=True)
                if case=='incomplete':
                    assert outcome=='redundant' and after==active
                    assert p.evaluate(DIGEST,dict(key=old,url=PORTRAIT))==original
                    assert actual==[PORTRAIT]
                    report['activeRetained']=True
                else:
                    assert outcome=='installed' and p.evaluate(PENDING)
                    assert report['codeRequest'] and len(after)==2
                    assert actual==([] if case=='previous' else [PORTRAIT])
                    new=next(row for row in after if row['key']!=old)
                    assert new['count']==len(paths)
                    assert p.evaluate(DIGEST,dict(key=new['key'],url=PORTRAIT))==target
                    report.update(verifiedBody=True,staged=new['key'])
                assert not p.faults,p.faults
                return report
            finally:p.context.close()

if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('out',type=Path)
    ap.add_argument('--public',type=Path,default=HERE/'public')
    opts=ap.parse_args()
    with browser(False) as engine:
        data=dict(shell=checksum(opts.public/'sw.js'),browser=engine.version,cases=[])
        for which in ('previous','changed','evicted','incomplete'):
            data['cases'].append(exercise(opts.public,engine,which))
            opts.out.write_text(json.dumps(data,indent=2)+'\n')

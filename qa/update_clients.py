"""Update a real offline-capable 17.0.41 web client during a two-way call.
No updates to Windows or production. File replacement confined to a temp dir.
"""
import json,sys,shutil,tempfile,subprocess,io,tarfile
from pathlib import Path
from local import browser,open_lobby,join,create,wait_audio,until
from fixture import Fixture,HERE
from video_clients import instrumented
from voice_checks import observe,audible
from voice_clients import capture,listen

inventory=r"""async()=>{
  const keys=await caches.keys();
  const rows=[];
  for(const key of keys){
    const cache=await caches.open(key);
    const paths=(await cache.keys()).map(r=>new URL(r.url).pathname);
    rows.push({key,count:paths.length,privateData:paths.some(p=>/^\/(api|updates|i)\//.test(p))});
  }
  return rows
}"""
update="""async()=>{
  const reg=await navigator.serviceWorker.getRegistration();
  const state=await new Promise(async(resolve)=>{
    const timeout=setTimeout(()=>resolve('timeout'),20000);
    const finish=s=>{clearTimeout(timeout);resolve(s)};
    const watch=worker=>{
      if(!worker)return;
      const read=()=>{if(['activated','redundant'].includes(worker.state))finish(worker.state)};
      worker.addEventListener('statechange',read);read();
    };
    reg.addEventListener('updatefound',()=>watch(reg.installing),{once:true});
    try{await reg.update();watch(reg.installing)}catch(e){finish('error')}
  });
  return state;
}"""
def execute(path,baseline=None):
    with tempfile.TemporaryDirectory() as tmp:
        folder=Path(tmp)/'public'
        if baseline:shutil.copytree(baseline,folder)
        else:
            data=subprocess.check_output(['git','archive','baseline-17.0.41','public'],cwd=HERE)
            with tarfile.open(fileobj=io.BytesIO(data)) as f:f.extractall(tmp,filter='data')
        with Fixture(public=folder) as f,browser() as app:
            a=instrumented(app,worker=True,prefs={'voxora-level-peers':'0'})
            b=instrumented(app,prefs={'voxora-level-peers':'0'})
            for page in (a,b):page.add_init_script(script=observe)
            a.on('console',lambda c:print('console',c.text[:160],flush=True) if c.type=='error' and ('integrity' in c.text or 'cache' in c.text.lower()) else None)
            open_lobby(a,f.origin)
            until(a,'()=>Boolean(navigator.serviceWorker.controller)',timeout=23000)
            assert not a.evaluate("document.documentElement.dataset.nextRelease")
            report={'before':a.evaluate(inventory)}
            print('prev',report,flush=True)
            assert report['before'][0]['count']>70
            # A returning 17.0.41 client already has a controlling worker at bootstrap.
            # On first ever visit the baseline intentionally ignores controllerchange.
            a.reload(wait_until='domcontentloaded')
            a.wait_for_selector('#newRoomRail')
            a.evaluate("localStorage.setItem('qa-preserve','yes')")
            create(a,'Обновление','Алексей')
            join(b,a.url,'Юлия')
            for p in [a,b]:
                wait_audio(p)
                listen(p)
            key=a.evaluate("localStorage.getItem('voxora-member-key')")
            assert key
            a.evaluate("window.__sameWindow=true")
            # Replace the files underneath the local test process, then corrupt
            # ONE local JavaScript resource. The original worker must keep control.
            shutil.copytree(HERE/'public',folder,dirs_exist_ok=True)
            victim=folder/'next'/'voice-link.js'
            data=victim.read_bytes()
            victim.write_bytes(data+b'\n// intentional incomplete QA copy\n')
            result=a.evaluate(update)
            report['incomplete']=result
            print('broken',result,a.evaluate(inventory),flush=True)
            assert result=='redundant' and a.evaluate(inventory)==report['before']
            victim.write_bytes(data)
            # The browser can throttle rechecking identical SW scripts. Changing
            # only the worker comment starts an independent, complete attempt.
            with (folder/'sw.js').open('a') as worker:worker.write('\n// complete local QA update\n')
            result=a.evaluate(update)
            print('complete',result,a.evaluate(inventory),flush=True)
            assert result=='activated'
            report['complete']=result
            report['after']=a.evaluate(inventory)
            assert len(report['after'])==1 and not report['after'][0]['privateData']
            assert report['after'][0]['count']==len(json.loads((folder/'assets-v17.json').read_text()))
            flow=capture([a,b],6)
            assert all(audible(x) for x in flow)
            report['duringCall']={'receivedPackets':[x['packetsReceived'] for x in flow],
                'manualPeerGain':True,'playback':[x['playback'] for x in flow],
                'receivedEnergy':[x['energy'] for x in flow]}
            assert a.evaluate("window.__sameWindow===true") and a.locator('#leave').is_visible()
            a.click('#leave')
            if a.locator('.modal-bg:visible').count():
                button=a.locator('.modal-bg:visible button').filter(has_text='Выйти')
                if button.count():button.last.click()
            a.wait_for_timeout(5200)
            print('after exit',a.evaluate("()=>[window.__sameWindow,document.documentElement.dataset.nextRelease,!!document.querySelector('#newRoomRail'),!!document.querySelector('#leave')]"),a.faults,flush=True)
            a.wait_for_selector('html[data-next-release="17.0.41-next.1"] #newRoomRail',timeout=19000)
            assert a.evaluate("localStorage.getItem('voxora-member-key')")==key
            assert a.evaluate("localStorage.getItem('qa-preserve')")=='yes'
            report['reloadedOnlyAfterExit']=True
            report['sameOriginIdentityRetained']=True
            a.wait_for_timeout(1300)
            a.on('requestfailed',lambda r:print('offline cache miss',r.url.split('?')[0].split('/')[-1],flush=True)
                    if r.resource_type in ['script','stylesheet','font'] else None)
            a.context.set_offline(True)
            a.reload(wait_until='domcontentloaded')
            a.wait_for_selector('#newRoomRail')
            report['offlineBoot']=True
            a.context.set_offline(False)
            report['errors']=[a.faults,b.faults]
            assert not any(report['errors']),report['errors']
            Path(path).write_text(json.dumps(report,indent=2)+'\n')
            print('pass',flush=True)
if __name__=='__main__':execute(*sys.argv[1:])

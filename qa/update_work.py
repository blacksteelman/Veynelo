"""Run a staged service worker upgrade against two windows on a real Rust host."""
from pathlib import Path
import argparse,shutil,tempfile,json,subprocess,time
from fixture import Fixture,HERE
from local import browser,client,open_lobby,until
from chat_clients import topic,enter,sent,toolbar,textrow
from update_clients import inventory
from races_clients import held

FORM='.channel-composer textarea'
MUTATION='QA next generation'
TITLE='Встреча в студии'
DRAFT='Заходите вечером, я буду в студии с семи'
APPROVAL="""async()=>{
  const reg=await navigator.serviceWorker.getRegistration();
  await reg.update();
}"""
PENDING="""async()=>Boolean((await navigator.serviceWorker.getRegistration())?.waiting)"""
RESOURCE="""async()=> (await (await fetch('/next/stereo.js')).text()).includes('QA next generation')"""

def revision(target,marker=MUTATION):
    # Rebuild the manifest and all SHA-256 integrity entries for that private
    # copy only. Change an actual lazy module without changing its semantics.
    assets=target/'public'
    with (assets/'next/stereo.js').open('a') as file:file.write('\n// '+marker+'\n')
    for name in ('media','node_modules'):
        if not (target/name).is_symlink():(target/name).symlink_to(HERE/name,target_is_directory=True)
    if not (target/'tools').exists():shutil.copytree(HERE/'tools',target/'tools')
    shutil.copy2(HERE/'package.json',target/'package.json')
    subprocess.run(['node','tools/assets.mjs'],cwd=target,stdout=subprocess.DEVNULL,check=True)

def scenario(f,app,folder,case,before):
    p=client(app,worker=True,prefs={'voxora-name':'Татьяна'})
    p.set_default_timeout(16000)
    open_lobby(p,f.origin)
    until(p,"()=>Boolean(navigator.serviceWorker.controller)",timeout=27000)
    p.reload()
    p.wait_for_selector('#newRoomRail')
    q=p.context.new_page()
    errors=[]
    q.on('pageerror',lambda error:errors.append(str(error)[:159]))
    if case=='manual':
        def newer(route):
            response=route.fetch()
            route.fulfill(response=response,json={**response.json(),'version':'17.0.42'})
        q.route('**/api/health',newer)
    open_lobby(q,f.origin)
    for page in (p,q):
        assert page.evaluate("()=>Boolean(navigator.serviceWorker.controller)")
        page.evaluate("window.qaSame=true")
    old=p.evaluate(inventory)
    assert len(old)==1 and not old[0]['privateData']
    assert not p.evaluate(RESOURCE)
    print(case,'old',old,flush=True)
    release=None
    result={'case':case,'before':before}
    if case in ('edit','file','pending','draft','manual','latest'):
        p.bring_to_front()
        topic(p)
        if case=='edit':
            enter(p,TITLE);sent(p)
            row=textrow(p,TITLE);row.wait_for()
            toolbar(p,row,'edit')
            p.fill(FORM,DRAFT)
        elif case in ('draft','manual','latest'):
            p.fill(FORM,DRAFT)
        elif case=='file':
            attachment={'name':'notes.txt','mimeType':'text/plain','buffer':b'Local test attachment.'}
            p.set_input_files('.channel-composer input[type=file]',attachment)
            p.wait_for_selector('.channel-attachments .is-ready')
        elif case=='pending':
            captured,release=held(p,'**/api/channels/general/send')
            enter(p,DRAFT)
            textrow(p,DRAFT).wait_for()
            until(p,"()=>document.querySelector('.channel-composer textarea').disabled")
            p.click('.channel-top [data-close]')
            assert captured
    elif case=='join':
        p.click('#newRoomRail')
        p.fill('#newRoomTitle',TITLE)
    revision(folder)
    q.bring_to_front()
    changes=[]
    p.on('framenavigated',lambda frame:changes.append('editor') if frame==p.main_frame else None)
    q.on('framenavigated',lambda frame:changes.append('idle') if frame==q.main_frame else None)
    if case=='manual':
        q.wait_for_selector('#refreshClientBuild')
        q.click('#refreshClientBuild')
    else:q.evaluate(APPROVAL)
    if before:
        for _ in range(110):
            if changes:break
            q.wait_for_timeout(100)
        q.wait_for_timeout(1300)
    else:
        until(q,PENDING,timeout=24000)
        q.wait_for_timeout(2820)
    if case=='latest':
        first=q.evaluate(inventory)
        revision(folder,'QA next generation II')
        q.evaluate(APPROVAL)
        until(q,'''async()=>{const reg=await navigator.serviceWorker.getRegistration();return !!reg.waiting&&!reg.installing}''',timeout=24000)
        q.wait_for_timeout(1900)
        result['twoUpdatesStaged']=len(first)==2 and len(q.evaluate(inventory))>=2
    result['windowsKept']=p.evaluate('window.qaSame===true') and q.evaluate('window.qaSame===true')
    result['staged']=q.evaluate(PENDING)
    result['oldLazyCodeDuringWork']=not p.evaluate(RESOURCE)
    if case in ('edit','draft','manual','latest'):result['draftRetained']=p.is_visible(FORM) and p.input_value(FORM)==DRAFT
    if case=='file':result['fileRetained']=p.is_visible('.channel-attachments .is-ready')
    if case=='join':result['titleRetained']=p.is_visible('#newRoomTitle') and p.input_value('#newRoomTitle')==TITLE
    print('held?',result,flush=True)
    if not before:
        assert all(v for k,v in result.items() if isinstance(v,bool) and k!='before'),result
        p.bring_to_front()
        if case in ('edit','draft','manual','latest'):
            p.press(FORM,'Enter')
            sent(p)
            textrow(p,DRAFT).wait_for()
        if case=='file':
            p.click('.channel-send')
            p.wait_for_selector('.channel-attachments .is-ready',state='hidden')
        if case in ('edit','draft','manual','latest','file'):p.click('.channel-top [data-close]')
        if case=='join':p.keyboard.press('Escape')
        if release:release()
        for _ in range(145):
            if len(changes)>=2:break
            q.wait_for_timeout(100)
        if len(changes)<2:
            print('pending',q.evaluate(PENDING),p.evaluate('()=>[!!document.querySelector(".modal-bg"),!!document.querySelector("#lobbyConnectCard"),document.title]'))
        for page in (p,q):page.wait_for_selector('#newRoomRail')
        q.wait_for_timeout(400)
        result['changes']=changes
        result['oneReloadEach']=sorted(changes)==['editor','idle']
        result['newLazyCode']=p.evaluate(RESOURCE) and q.evaluate(RESOURCE)
        if case=='latest':
            result['latestLoaded']=p.evaluate(RESOURCE.replace(MUTATION,MUTATION+' II'))
        result['newInventory']=p.evaluate(inventory)
        result['cacheSwapped']=len(result['newInventory'])==1 and old[0]['key']!=result['newInventory'][0]['key'] and not result['newInventory'][0]['privateData']
        if case in ('edit','draft','manual','latest','pending'):
            p.bring_to_front();topic(p)
            textrow(p,DRAFT).wait_for()
            result['committedOnce']=p.locator('.channel-list article .chat-rich').filter(has_text=DRAFT).count()==1
        if case=='file':
            p.bring_to_front();topic(p)
            p.get_by_text('notes.txt',exact=True).first.wait_for()
            result['attachmentSent']=True
    result['errors']=p.faults+errors
    print(case,result,flush=True)
    p.context.close()
    return result

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('out',type=Path)
    parser.add_argument('--public',type=Path,default=HERE/'public')
    parser.add_argument('--before',action='store_true')
    parser.add_argument('--case',choices=['edit','file','draft','pending','join','manual','latest'],default='edit')
    o=parser.parse_args()
    with tempfile.TemporaryDirectory() as temporary,browser(speech=False) as app:
        d=Path(temporary)
        shutil.copytree(o.public,d/'public')
        with Fixture(d/'public',turn=False) as f:result=scenario(f,app,d,o.case,o.before)
        o.out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
        if not o.before:assert all(v for k,v in result.items() if k!='before' and isinstance(v,bool)) and not result['errors']

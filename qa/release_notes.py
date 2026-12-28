"""Verify the delivered release notes and credits in the browser (loopback .41 only)."""
from pathlib import Path
from argparse import ArgumentParser
import tempfile,json
from against_joint import expand
from fixture import Fixture
from local import client,browser,open_lobby,until
from stage_clients import save
from preferences_clients import pref

def dimensions(p):
    return p.evaluate('''()=>{
      const modal=document.querySelector('.vn-release-notes')||document.querySelector('.settings-modal-v55');
      const rect=modal.getBoundingClientRect();
      const body=modal.querySelector('.vn-release-body,.settings-content');
      return {fits:rect.left>=-1&&rect.right<=innerWidth+1&&rect.top>=-1&&rect.bottom<=innerHeight+1,
          extra:body.scrollWidth-body.clientWidth,
          clip:[...modal.querySelectorAll('button,summary,pre')].filter(n=>
              n.getClientRects().length&&n.scrollWidth>n.clientWidth+2&&!n.closest('[hidden]')).map(n=>n.id||n.className)};
    }''')

def snapshot(p,out,name,results):
    save(p,out,name)
    d=dimensions(p)
    results[name]=d
    print(name,d,flush=True)

def dismiss(p,id):
    p.keyboard.press('Escape')
    p.wait_for_selector('.vn-release-bg',state='detached')
    until(p,'v=>document.activeElement.id===v',arg=id)
    assert p.locator('.vn-preferences').is_visible()

def examine(app,host,info,notices,out):
    p=client(app,worker=True)
    p.set_default_timeout(14500)
    screenshots={}
    results=dict(dimensions=screenshots)
    try:
        open_lobby(p,host.origin)
        until(p,'()=>!!navigator.serviceWorker.controller',timeout=30000)
        p.reload(wait_until='domcontentloaded')
        p.click('#lobbySettings')
        pref(p,'updates')
        p.click('#vnReleaseNotes')
        snapshot(p,out,'release-notes',screenshots)
        p.keyboard.press('Tab')
        assert p.locator('[data-notes-dismiss]').evaluate('e=>document.activeElement===e')
        p.keyboard.press('Shift+Tab')
        assert p.locator('[data-whats-new-ok]').evaluate('e=>document.activeElement===e')
        p.click('.vn-release-body summary')
        p.select_option('.vn-release-body select','8.0')
        p.wait_for_selector('.vn-release-body details li')
        assert p.locator('.vn-release-body details li').count()==4
        p.locator('.vn-release-body details li').last.scroll_into_view_if_needed()
        snapshot(p,out,'release-history',screenshots)
        dismiss(p,'vnReleaseNotes')
        results['history']=p.locator('.vn-release-notes').count()==0
        pref(p,'about')
        snapshot(p,out,'about',screenshots)
        assert info['version'] in p.locator('.about-facts').inner_text()
        assert not p.locator('[data-legal-select] option').count()
        p.context.set_offline(True)
        p.click('[data-vn-licenses]>summary')
        p.wait_for_selector('#vnNoticeText')
        assert p.locator('[data-legal-select] option').count()==len(notices)
        results['checkedOffline']=[]
        for i,row in enumerate(notices):
            p.select_option('[data-legal-select]',str(i))
            assert p.locator('#vnNoticeText').text_content()==row['text']
            assert p.locator('#vnNoticeText *').count()==0
            assert row['name'] in p.locator('#vnNoticeLabel').inner_text()
            results['checkedOffline'].append(row['name'])
        p.select_option('[data-legal-select]','3')
        p.locator('#vnNoticeText').scroll_into_view_if_needed()
        snapshot(p,out,'licenses',screenshots)
        p.click('#aboutWhatsNew')
        dismiss(p,'aboutWhatsNew')
        p.context.set_offline(False)
        pref(p,'themes')
        p.click('#vnScheme [data-option=light]')
        p.wait_for_selector('html[data-color-scheme=light]')
        pref(p,'about')
        p.click('#aboutWhatsNew')
        snapshot(p,out,'release-day',screenshots)
        dismiss(p,'aboutWhatsNew')
        for width,height,scale in [(320,568,'1'),(360,640,'1.3'),(780,364,'1.3'),(980,660,'1.3')]:
            p.set_viewport_size(dict(width=width,height=height))
            pref(p,'look')
            p.select_option('#textScale',scale)
            pref(p,'about')
            p.locator('#vnNoticeText').scroll_into_view_if_needed()
            snapshot(p,out,'licenses-'+str(width),screenshots)
            p.click('#aboutWhatsNew')
            snapshot(p,out,'release-'+str(width),screenshots)
            dismiss(p,'aboutWhatsNew')
        results['focusRestore']=True
        assert not p.faults,p.faults
        return results
    finally:p.context.close()

def failed_download(app,host):
    p=client(app)
    try:
        open_lobby(p,host.origin)
        p.click('#lobbySettings')
        pref(p,'about')
        p.route('**/credits.json',lambda route:route.fulfill(status=503,body='unavailable'),times=1)
        p.click('[data-vn-licenses]>summary')
        p.wait_for_selector('[data-legal-retry]')
        assert 'Не удалось' in p.locator('[data-legal-status]').inner_text()
        p.click('[data-legal-retry]')
        p.wait_for_selector('#vnNoticeText')
        assert not p.faults,p.faults
        return p.locator('[data-legal-select] option').count()
    finally:p.context.close()

def main():
    command=ArgumentParser()
    command.add_argument('file',type=Path)
    command.add_argument('sha256')
    command.add_argument('result',type=Path)
    command.add_argument('shots',type=Path)
    a=command.parse_args()
    with tempfile.TemporaryDirectory() as folder,browser(False) as app:
        here=Path(folder)
        info=expand(a.file,a.sha256,here)
        root=here/'public'
        rows=json.loads((root/info['slot']/'next/credits.json').read_text())
        with Fixture(root,turn=False) as host:
            result=dict(browser=app.version,package=info)
            result.update(examine(app,host,info,rows,a.shots))
            result['retried']=failed_download(app,host)
            assert result['retried']==len(rows)
            with a.result.open('x') as f:json.dump(result,f,ensure_ascii=False,indent=2)
            assert all(d['fits'] and d['extra']<=2 and not d['clip'] for d in result['dimensions'].values())
if __name__=='__main__':main()

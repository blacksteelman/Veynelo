"""Paginate an isolated 17.0.41 containing the 5,000 message seed, then jump via search."""
from local import browser,client,until,open_lobby
from pathlib import Path
from time import monotonic
from statistics import median
import json,sys

def run(origin,destination):
    with browser(speech=False) as app:
        p=client(app)
        open_lobby(p,origin)
        p.click('[data-channel-open=general]')
        p.wait_for_selector('.channel-list[data-virtual=true]')
        end="""()=>{const b=document.querySelector('.channel-list');return !!b&&b.scrollHeight-b.scrollTop-b.clientHeight<3}"""
        until(p,end)
        p.wait_for_timeout(150)
        assert p.locator('.channel-list .chat-rich').last.inner_text().startswith('История 05000')
        metrics=[]
        for page in range(1,100):
            box=p.locator('.channel-list')
            start=monotonic()
            # The actual scroll listener asks for the next older page.
            box.evaluate('el=>el.scrollTop=0')
            try:
                until(p,"count=>Number(document.querySelector('.channel-list').dataset.rows)>=count",arg=(page+1)*50,timeout=5500)
            except AssertionError:
                print('Page',page,'rows',box.get_attribute('data-rows'),'errors',p.faults,flush=True)
                raise
            p.wait_for_timeout(110)
            measurement=box.evaluate("""el=>({
              dom:el.querySelectorAll('article').length, height:el.scrollHeight,
              offset:el.scrollTop, loaded:Number(el.dataset.rows),
              anchor:[...el.querySelectorAll('article')].find(e=>e.getBoundingClientRect().top>=el.getBoundingClientRect().top-5)?.querySelector('.chat-rich')?.innerText.slice(8,13)
            })""")
            measurement['page']=page+1
            measurement['wallMsIncludingSettle']=round(1000*(monotonic()-start),1)
            metrics.append(measurement)
            assert measurement['dom']<65 and measurement['offset']>0,measurement
            if page%20==0: print('loaded',page+1,flush=True)
        assert not p.locator('[data-more]').count()
        # No post here; a fresh seed can be reused for future runs.
        p.click('.channel-top [data-search]')
        p.fill('.channel-search input','История 02505')
        p.click('.channel-results [data-hit]')
        p.wait_for_selector('.channel-list article.is-found')
        assert '02505' in p.locator('article.is-found .chat-rich').inner_text()
        if p.is_visible('.channel-search input'):p.click('.channel-top [data-search]')
        p.click('[data-latest]')
        p.wait_for_timeout(480)
        print('end:',p.locator('.channel-list').evaluate('b=>[b.scrollHeight,b.scrollTop,b.clientHeight,b.lastElementChild.style.height]'),p.faults,flush=True)
        until(p,end)
        p.wait_for_timeout(200)
        assert '05000' in p.locator('.channel-list .chat-rich').last.inner_text()
        assert not p.faults, p.faults
        result={'server':'17.0.41 raw local Rust binary','dataset':'qa/seed_chat.py, 5000 messages, 100 pages',
                'maxDomArticles':max(m['dom'] for m in metrics),
                'medianMsWithSettle':median(m['wallMsIncludingSettle'] for m in metrics),
                'jumpSearchAndReturn':True,'exceptions':p.faults,'pages':metrics}
        Path(destination).write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
        print('ok',result['maxDomArticles'],result['medianMsWithSettle'])
if __name__=='__main__':run(*sys.argv[1:])

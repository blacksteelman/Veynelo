"""A deep channel anchor, millisecond boundaries and a broken history GET."""
import argparse, json
from pathlib import Path
from time import monotonic
from urllib.parse import urlsplit,parse_qs
from fixture import Fixture
from local import browser,until
from chat_clients import accounts, identity_page, topic, textrow
from races_clients import held,seed,visible,CHANNEL,EDIT,VOTE,GONE,BOX,REVISED
from stage_clients import save

def attach(f,app,n=5000):
    a,b,c=accounts(f.origin)
    edit,gone,vote=seed(f,a,n)
    p=identity_page(app,b)
    p.set_default_timeout(20000)
    return a,b,p,edit,gone,vote

def jump(p,txt):
    p.click('.channel-top [data-search]')
    p.fill('.channel-search input',txt)
    row=p.locator('.channel-results [data-hit]').first
    row.wait_for()
    start=monotonic()
    row.click()
    p.locator('.channel-list article.is-found').filter(has_text=txt).first.wait_for(timeout=100000)
    p.wait_for_selector('.channel-search',state='hidden')
    ms=round((monotonic()-start)*1000,1)
    p.wait_for_timeout(400)
    return ms

def observe(p):
    requests=[]
    def entry(r):
        parsed=urlsplit(r.url)
        if parsed.path==CHANNEL+'/messages':
            fields=parse_qs(parsed.query)
            requests.append([r.status,int(fields.get('limit',[50])[0]),'before' in fields])
    p.on('response',entry)
    return requests

def deep(f,app,shots):
    a,b,p,edit,gone,vote=attach(f,app)
    out={}
    topic(p)
    box=p.locator(BOX)
    until(p,"()=>!!document.querySelector('.channel-list[data-virtual]')")
    requests=observe(p)
    p.evaluate("""()=>{
      const el=document.querySelector('.channel-list');
      window.maxVisible=0; window.longHistoryTasks=[];
      window.domObserver=new MutationObserver(()=>{
         window.maxVisible=Math.max(window.maxVisible,el.querySelectorAll('article').length);
      });
      window.domObserver.observe(el,{childList:true});
      window.timings=new PerformanceObserver(list=>{
        for(const t of list.getEntries())window.longHistoryTasks.push(Math.round(t.duration));
      });
      window.timings.observe({type:'longtask'});
    }""")
    t=monotonic()
    out['clickToHighlightMs']=jump(p,EDIT)
    out.update(jumpTimeWithSettleMs=round(1000*(monotonic()-t)),jumpRequests=len(requests),
        loadedRows=int(box.get_attribute('data-rows')),jumpLongTasks=p.evaluate('longHistoryTasks.slice()'))
    print('jump',out,flush=True)
    before=visible(p)
    assert before['key'] and textrow(p,EDIT).count()==1
    out['splitAfterJump']=box.evaluate("el=>el.hasAttribute('data-split')")
    out['targetInView']=textrow(p,EDIT).evaluate("e=>e.getBoundingClientRect().bottom<innerHeight&&e.getBoundingClientRect().top>=0")
    p.fill('.channel-composer textarea','На какой дорожке пишем вокал?')
    p.wait_for_timeout(450)
    p.context.set_offline(True)
    p.wait_for_selector('.channel-sheet[data-stream=offline]')
    a.post(CHANNEL+'/edit',{'messageId':edit,'text':REVISED})
    a.post(CHANNEL+'/delete',{'messageId':gone})
    a.post(CHANNEL+'/react',{'messageId':vote,'emoji':'👍'})
    requests.clear()
    p.evaluate("longHistoryTasks.length=0")
    t=monotonic()
    p.context.set_offline(False)
    p.wait_for_selector('.channel-sheet[data-stream=live]')
    textrow(p,REVISED).wait_for(timeout=60000)
    out['onlineToEditVisibleMs']=round(1000*(monotonic()-t),1)
    p.wait_for_timeout(350)
    after=visible(p)
    out.update(recoveredMs=round(1000*(monotonic()-t)),historyRequests=len(requests),statusCodes=sorted(set(x[0] for x in requests)),
        loadedRowsAfter=int(box.get_attribute('data-rows')),anchorDelta=round(after['delta']-before['delta'],2) if after['key']==before['key'] else None,
        maxDOM=p.evaluate('maxVisible'),syncLongTasks=p.evaluate('longHistoryTasks.slice()'),
        deleted=textrow(p,GONE).count()==0,reaction=textrow(p,VOTE).locator('.chat-reaction').count()==1,
        draft=p.input_value('.channel-composer textarea')=='На какой дорожке пишем вокал?',errors=p.faults)
    save(p,shots,'channel-recovered')
    p.context.close()
    print('deep',out,flush=True)
    return out

def failures(f,app,shots):
    a,b,p,edit,gone,vote=attach(f,app,315)
    topic(p)
    jump(p,EDIT)
    box=p.locator(BOX)
    out={}
    draft='Проверим запись сразу после обеда'
    p.fill('.channel-composer textarea',draft)
    p.wait_for_timeout(390)
    p.context.set_offline(True)
    p.wait_for_selector('.channel-sheet[data-stream=offline]')
    a.post(CHANNEL+'/edit',{'messageId':edit,'text':REVISED})
    a.post(CHANNEL+'/delete',{'messageId':gone})
    failed=[]
    def abort(route):
        failed.append(1)
        route.abort('connectionreset')
    p.route('**'+CHANNEL+'/messages?before=*',abort,times=2)
    p.context.set_offline(False)
    p.wait_for_selector('.channel-sheet[data-stream=live]')
    retry=p.locator('[data-history-retry]')
    retry.wait_for()
    assert textrow(p,EDIT).count()==1
    out['lostHistoryResponses']=len(failed)
    out['keptOldWindowAndLabel']=bool(p.inner_text('[data-history-state]') and p.input_value('.channel-composer textarea')==draft)
    save(p,shots,'channel-sync-warning')
    for width,height in [(412,716),(320,522),(1024,718)]:
        p.set_viewport_size(dict(width=width,height=height))
        p.wait_for_timeout(320)
        assert retry.evaluate("e=>e.getBoundingClientRect().right<innerWidth+1 && e.getBoundingClientRect().left>=0&&e.scrollWidth<=e.clientWidth+1")
        if width==320:save(p,shots,'channel-sync-warning-320')
    p.set_viewport_size(dict(width=1440,height=900))
    p.wait_for_timeout(470)
    # A missing page followed by a late response racing another real event.
    captured,release=held(p,'**'+CHANNEL+'/messages?before=*')
    retry.click()
    for _ in range(140):
        if captured:break
        p.wait_for_timeout(35)
    assert captured
    p.wait_for_selector('[data-history-state] button',state='hidden')
    tail='Одновременно с восстановлением'
    a.post(CHANNEL+'/send',{'text':tail})
    a.post(CHANNEL+'/react',{'messageId':vote,'emoji':'👍'})
    p.wait_for_timeout(230)
    release()
    p.wait_for_selector('[data-history-state]',state='hidden')
    textrow(p,REVISED).wait_for()
    assert not textrow(p,GONE).count()
    out['verifiedAfterRetry']=textrow(p,VOTE).locator('.chat-reaction').count()==1
    if p.is_visible('[data-latest]'):p.click('[data-latest]')
    textrow(p,tail).wait_for()
    out['liveDuringHistory']=textrow(p,tail).count()==1
    # A response from the old conversation cannot populate the next one.
    p.context.set_offline(True)
    p.wait_for_selector('.channel-sheet[data-stream=offline]')
    held_get,release_get=held(p,'**'+CHANNEL+'/messages?limit=100')
    p.context.set_offline(False)
    for _ in range(200):
        if held_get:break
        p.wait_for_timeout(35)
    assert held_get
    p.click('.channel-top [data-close]')
    p.click('[data-friend]')
    p.wait_for_selector('.channel-sheet[data-kind=dm]')
    release_get()
    p.wait_for_timeout(450)
    out.update(changedDestination=not textrow(p,tail).count() and p.input_value('.channel-composer textarea')=='',
               noObsoleteWarning=not p.is_visible('[data-history-state]'),errors=p.faults)
    p.context.close()
    print('retry',out,flush=True)
    return out

def tied(f,app):
    a,b,p,edit,gone,vote=attach(f,app,251)
    p.context.close()
    f.stop_host()
    path=f.home/'data/channels/general.json'
    data=json.loads(path.read_text())
    for i in (51,101,151,201):
        for j in range(i-2,i+3):data[j]['at']=data[i]['at']
    path.write_text(json.dumps(data,ensure_ascii=False))
    f.start_host()
    p=identity_page(app,b)
    topic(p)
    box=p.locator(BOX)
    until(p,"()=>!!document.querySelector('.channel-list[data-virtual]')")
    for _ in range(7):
        p.wait_for_timeout(280)
        size=int(box.get_attribute('data-rows'))
        if size>=251:break
        box.evaluate('e=>e.scrollTop=0')
        until(p,"n=>document.querySelector('.channel-list').dataset.rows!==n",arg=str(size))
    result={'messages':251,'loadedRowsIncludingDayDividers':int(box.get_attribute('data-rows')),'errors':p.faults}
    for number in [50,100,150,200]:
        jump(p,'История '+str(number).zfill(5))
    result['searchForSharedBoundary']=True
    print('tied',result,flush=True)
    p.context.close()
    return result

if __name__=='__main__':
    args=argparse.ArgumentParser()
    args.add_argument('out',type=Path)
    args.add_argument('--shots',type=Path)
    args.add_argument('--public',type=Path)
    args.add_argument('--cases',nargs='+',choices=['fail','tied','deep'],default=['fail','tied','deep'])
    opt=args.parse_args()
    out={}
    with browser(speech=False) as app:
        for case in opt.cases:
            with Fixture(opt.public,turn=False) as f:
                out[case]=tied(f,app) if case=='tied' else (failures if case=='fail' else deep)(f,app,opt.shots)
            opt.out.write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
            r=out[case]
            assert not r['errors']
            if case=='deep':
                assert r['maxDOM']<65 and r['anchorDelta'] is not None and abs(r['anchorDelta'])<6 and r['deleted'] and r['reaction'] and r['draft'],r
            if case=='fail':
                assert r['lostHistoryResponses']==2 and all(v for v in r.values() if isinstance(v,bool)),r

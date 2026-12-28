"""Measure a real channel from Enter to SSE dispatch, DOM and two frames.

Each participant has a separate Chromium profile, login and EventSource.
All clients are visible in headless Chromium. Server data is recreated at each
run. The tab clock uses performance.timeOrigin + now(), no network clock or
estimate based on half of an RTT. A frame callback is not a monitor timestamp.
"""
from pathlib import Path
import argparse,json,time,tempfile
from fixture import Fixture,HERE
from local import browser,client,until,open_lobby
from check_suite import digest,baseline
from benchmark import dist
from chat_clients import accounts,sent
from seed_chat import populate

SCRIPT=r"""(()=>{
 const read=text=>/^Точка (\d{3}) · /.exec(text||'')?.[1];
 const now=()=>performance.timeOrigin+performance.now();
 const records=window.__sequence={};
 performance.setResourceTimingBufferSize(1500);
 window.__deliveryPath=()=>performance.getEntriesByType('resource')
  .filter(r=>r.initiatorType==='fetch'&&new URL(r.name).pathname==='/api/channels/general/send')
  .map(r=>Object.fromEntries(['startTime','requestStart','responseStart','responseEnd']
    .map(key=>[key,performance.timeOrigin+r[key]])));
 const entry=i=>records[i]??=(Object.create(null));
 window.__ready=false;
 const Native=window.EventSource;
 window.EventSource=class extends Native{
   constructor(...args){
     super(...args);
     if(new URL(this.url).pathname!=='/api/channels/stream')return;
     this.addEventListener('ready',()=>{window.__ready=true;});
     this.addEventListener('channel-message',ev=>{
       const time=now();
       const i=read(JSON.parse(ev.data)?.message?.text);
       if(i){
         const item=entry(i);
         item.sse??=time;item.received=(item.received||0)+1;
       }
     });
   }
 };
 document.addEventListener('keydown',event=>{
   if(event.key!=='Enter'||!event.target.closest?.('.channel-composer textarea'))return;
   const i=read(event.target.value);
   if(i)entry(i).key=now();
 },true);
 addEventListener('submit',event=>{
   if(!event.target.matches('.channel-composer'))return;
   const i=read(event.target.querySelector('textarea').value);
   if(i)entry(i).submit=now();
 },true);
 window.watchSequence=()=>{
   const box=document.querySelector('.channel-list');
   const known=new Map([...box.querySelectorAll('article[data-mid]')].map(el=>[el.dataset.mid,el]));
   const status=document.querySelector('[data-send-state]');
   if(status)new MutationObserver(()=>{
     const i=read(status.querySelector('[data-send-preview]')?.textContent);
     if(i&&!status.hidden)entry(i).pending??=now();
   }).observe(status,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
   const edits=window.__edits={added:0,removed:0,reinserted:0,identityLost:0};
   const observer=new MutationObserver(records=>{
     const time=now();
     const mark=el=>{
       edits.added++;
       const mid=el.dataset.mid;
       if(known.get(mid)===el)edits.reinserted++;
       else if(known.has(mid))edits.identityLost++;
       known.set(mid,el);
       const n=read(el.querySelector('.chat-rich')?.textContent);
       if(!n)return;
       const rec=entry(n);
       if(rec.dom)return;
       rec.dom=time;
       requestAnimationFrame(()=>requestAnimationFrame(()=>{rec.frames=now()}));
     };
     for(const rec of records) for(const el of rec.removedNodes){
       if(el.nodeType!==1)continue;
       edits.removed+=el.matches('article[data-mid]')?1:el.querySelectorAll('article[data-mid]').length;
     }
     for(const rec of records) for(const el of rec.addedNodes){
       if(el.nodeType!==1)continue;
       if(el.matches('article[data-mid]'))mark(el);
       else for(const row of el.querySelectorAll('article[data-mid]'))mark(row);
     }
   });
   observer.observe(box,{childList:true,subtree:true});
 };
})()"""

class History(Fixture):
    def start_host(self):
        populate(self.home/'data',5000)
        super().start_host()

def expand_history(p):
    # Only on NEXT. Stock .41 does not expose a window size or this control.
    p.wait_for_selector('.channel-list[data-virtual=true]')
    box=p.locator('.channel-list')
    sizes=[]
    start=time.monotonic()
    for page in range(2,101):
        box.evaluate('b=>b.scrollTop=0')
        until(p,"n=>Number(document.querySelector('.channel-list').dataset.rows)>=n",arg=50*page,timeout=8000)
        until(p,"()=>document.querySelector('.channel-list').scrollTop>0")
        p.wait_for_timeout(110)
        sizes.append(box.locator('article').count())
    assert max(sizes)<65 and not box.locator('[data-more]').count()
    p.click('[data-latest]')
    # scrollToEnd updates the spacer immediately. The virtual window settles
    # on a later frame. Both geometry and the actual final message are needed.
    try:
        until(p,'''()=>{const b=document.querySelector('.channel-list');
          return b.scrollHeight-b.scrollTop-b.clientHeight<4 &&
                 [...b.querySelectorAll('article .chat-rich')].at(-1)?.textContent.startsWith('История 05000')
        }''',timeout=8500)
    except AssertionError:
        print('Tail',box.evaluate('''b=>[b.dataset.rows,b.scrollHeight,b.scrollTop,b.clientHeight,
           [...b.querySelectorAll('article .chat-rich')].at(-1)?.textContent.slice(0,16)]'''),flush=True)
        raise
    return dict(rows=int(box.get_attribute('data-rows')),peakDOM=max(sizes),pages=len(sizes)+1,
                msIncludingSettle=round((time.monotonic()-start)*1000))

def run(root,size,handsets,delay,seeded,expanded=False):
    with (History if seeded else Fixture)(root,turn=False) as fx,browser(False) as b:
        devices=accounts(fx.origin)
        pages=[client(b,prefs={'voxora-member-key':device.key,'voxora-name':device.name})
               for device in devices[:handsets]]
        for p in pages:
            p.add_init_script(script=SCRIPT)
            p.set_default_timeout(25000)
            open_lobby(p,fx.origin)
            until(p,'()=>window.__ready',timeout=20000)
            p.click('[data-channel-open=general]')
            p.wait_for_selector('.channel-composer textarea')
            if seeded:p.wait_for_selector('.channel-list article[data-mid]')
            until(p,"()=>!document.querySelector('.channel-list').innerText.includes('Загружаем историю')")
        # The primary recipient has paged to the start and returned. The
        # other participants have the same history on the server and a short local tail.
        long=expand_history(pages[1]) if expanded else None
        a=pages[0]
        a.wait_for_timeout(800)
        assert all(p.evaluate("!document.hidden") for p in pages)
        for p in pages:p.evaluate('watchSequence()')
        counts=[]
        field='.channel-composer textarea'
        for i in range(1,size+1):
            tag=f'{i:03}'
            author=a if i%2 else pages[1]
            author.fill(field,'Точка '+tag+' · '+('Следующий эфир будет вечером, проверяю доставку.' if i%4 else 'Обсудим через пять минут.'))
            author.focus(field)
            started=time.monotonic()
            author.keyboard.press('Enter')
            for p in pages:
                try:
                    until(p,'tag=>__sequence[tag]?.frames&&__sequence[tag]?.sse',arg=tag,timeout=9000)
                except AssertionError:
                    print('No arrival',tag,pages.index(p),p.evaluate('tag=>__sequence[tag]',tag),flush=True)
                    raise
            sent(author)
            a.wait_for_timeout(max(0,delay-(time.monotonic()-started)*1000))
            counts.append([p.locator('.channel-list article[data-mid]').count() for p in pages])
        series=[p.evaluate('()=>__sequence') for p in pages]
        keys=set(f'{i:03}' for i in range(1,size+1))
        assert all(set(v)==keys for v in series)
        evidence=[]
        for i in range(1,size+1):
            author=0 if i%2 else 1
            tag=f'{i:03}'
            origin=series[author][tag]
            for k,seq in enumerate(series):
                row=seq[tag]
                assert row['received']==1 and 'frames' in row and row['frames']>=row['dom']
                role='author' if k==author else 'companion' if k==2 and not author else 'recipient'
                evidence.append(dict(i=i,device=k,role=role,**{name:round(ms,2) for name,ms in {
                    'keyToSubmit':origin['submit']-origin['key'],'keyToSSE':row['sse']-origin['key'],
                    'keyToDOM':row['dom']-origin['key'],'keyToFrames':row['frames']-origin['key'],
                    'sseToDOM':row['dom']-row['sse']}.items()}))
        requests=[]
        for k,p in enumerate(pages[:2]):
            items=p.evaluate('__deliveryPath()')
            own=[e for e in evidence if e['device']==k and e['role']=='author']
            assert len(own)==len(items),(len(own),len(items))
            for item,entry in zip(items,own):
                first=series[k][f"{entry['i']:03}"]
                at=first['key']
                assert at<=item['startTime'] and item['requestStart']<=item['responseStart']<=item['responseEnd']
                row=dict(i=entry['i'],author=k)
                row.update({label:round(item[name]-at,2) for label,name in [
                    ('keyToFetch','startTime'),('keyToWire','requestStart'),('keyToResponse','responseStart'),
                    ('keyToBody','responseEnd')]})
                row['requestToResponse']=round(item['responseStart']-item['requestStart'],2)
                if 'pending' in first:row['keyToPending']=round(first['pending']-at,2)
                requests.append(row)
        last=[]
        for p in pages:
            assert not p.faults,p.faults
            ids=p.locator('.channel-list article[data-mid]').evaluate_all('nodes=>nodes.map(n=>n.dataset.mid)')
            assert len(ids)==len(set(ids))
            tail=p.locator('.channel-list article .chat-rich').all_text_contents()[-1]
            assert tail.startswith(f'Точка {size:03}'),tail[:12]
            last.append(ids[-1])
        assert len(set(last))==1
        stats={role:{name:dist([v[name] for v in evidence if v['role']==role]) for name in
            ('keyToSubmit','keyToSSE','sseToDOM','keyToDOM','keyToFrames')} for role in sorted(set(v['role'] for v in evidence))}
        return dict(requests=sorted(requests,key=lambda x:x['i']),expanded=long,browser=b.version,server=digest(fx.server),domMessages=counts,timings=evidence,byRole=stats,
                    edits=[p.evaluate('()=>__edits') for p in pages],sameTail=True,jsErrors=0,oneEventPerDevice=True)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('--tree',type=Path,default=HERE/'public')
    parser.add_argument('--baseline',type=Path)
    parser.add_argument('--rounds',type=int,choices=range(1,11),default=2)
    parser.add_argument('--devices',type=int,choices=[2,3],default=3)
    parser.add_argument('--messages',type=int,choices=range(2,41),default=14)
    parser.add_argument('--interval',type=int,choices=range(700,5001),default=1100,metavar='MSEC')
    parser.add_argument('--empty',action='store_true')
    parser.add_argument('--expanded',action='store_true',help='Load all 100 pages on device 1 before timing (NEXT only)')
    args=parser.parse_args()
    if args.expanded and (args.empty or args.baseline):parser.error('Expanded trials require seeded NEXT')
    if not __debug__ or args.out.exists():parser.error('Check flags or choose a new directory')
    with tempfile.TemporaryDirectory() as scratch:
        roots={'next':args.tree.resolve()}
        if args.baseline:roots={'old':baseline(args.baseline,scratch),**roots}
        results=dict(source={k:digest(r/'sw.js') for k,r in roots.items()},messages=args.messages,seed=0 if args.empty else 5000,
                     devices=args.devices,intervalMs=args.interval,samples=[])
        for i in range(1,args.rounds+1):
            names=list(roots)
            if not i%2:names.reverse()
            for tag in names:
                print('BEGIN',i,tag,flush=True)
                sample=run(roots[tag],args.messages,args.devices,args.interval,not args.empty,args.expanded)
                results['samples'].append(dict(run=i,variant=tag,**sample))
                args.out.write_text(json.dumps(results,indent=2)+'\n')
                print('END',i,tag,sample['byRole']['recipient'],flush=True)

if __name__=='__main__':main()

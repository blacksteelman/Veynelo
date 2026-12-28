"""Confirm keyboard and selection stability on a live, moving virtual list.

Use --record to measure a build without applying the retention assertions.
All events come from a disposable .41 host over its normal EventSource.
"""
import argparse,json
from pathlib import Path
from local import browser,client,open_lobby,until
from fixture import Fixture,HERE
from seed_chat import populate
from chat_clients import accounts,topic,textrow
from check_suite import digest

class Seed(Fixture):
    def start_host(self):
        populate(self.home/'data',140)
        super().start_host()

WATCH=r"""()=>{
 const root=document.querySelector('.channel-list');
 const rows=root.querySelectorAll('article[data-mid]');
 const item=rows[rows.length-2];
 const button=item.querySelector('[data-vn-message-actions]');
 const content=item.querySelector('.chat-rich');
 const pick=()=>{
   const chosen=document.createRange();
   chosen.selectNodeContents(content);
   getSelection().removeAllRanges();
   getSelection().addRange(chosen);
   return getSelection().toString();
 };
 button.focus({preventScroll:true});
 if(button!==document.activeElement)throw Error('Missing keyboard precondition');
 let blurred=0,moved=0,changed=0;
 button.addEventListener('blur',()=>blurred++);
 const observed=new MutationObserver(batch=>{
   for(const op of batch)for(const el of op.removedNodes){
     if(el===item)moved++;
     if(el.nodeType===1&&el.matches('article[data-mid]'))changed++;
   }
 });
 observed.observe(root,{childList:true});
 let saved='';
 window.__select=()=>{saved=pick();if(!saved)throw Error('Missing selection precondition')};
 window.__check=()=>({same:root.contains(item)&&item.contains(button),focused:document.activeElement===button,
   blurred,detached:moved,retired:changed,selected:!!saved&&getSelection().toString()===saved,
   count:root.querySelectorAll('article[data-mid]').length,last:root.scrollHeight-root.scrollTop-root.clientHeight});
}"""
def run(tree,record):
    with Seed(tree,turn=False) as f,browser(False) as app:
        a,b,c=accounts(f.origin)
        p=client(app,prefs={'voxora-member-key':a.key,'voxora-name':a.name})
        open_lobby(p,f.origin)
        topic(p)
        p.wait_for_selector('.channel-list[data-virtual=true]')
        until(p,"()=>{const b=document.querySelector('.channel-list');return b.scrollHeight-b.scrollTop-b.clientHeight<4}")
        p.wait_for_timeout(430)
        p.evaluate(WATCH)
        def add(index):
            content=f'Встречаемся в студии · дубль {index}'
            published=b.post('/api/channels/general/send',dict(text=content,files=[],replyToId=''))['message']
            assert published['id']
            textrow(p,content).wait_for()
            p.wait_for_timeout(360)
            return p.evaluate('__check()')
        focus=[add(i) for i in (1,2)]
        p.evaluate('__select()')
        selected=[add(i) for i in (3,4)]
        print('focus',focus,'selection',selected,flush=True)
        assert not p.faults,p.faults
        assert all(state['same'] and state['count']<50 for state in focus+selected)
        if not record:
            assert all(s['focused'] and not s['blurred'] for s in focus)
            assert all(s['selected'] and not s['detached'] for s in selected)
            assert selected[-1]['retired']>0
        return dict(server=digest(f.server),worker=digest(tree/'sw.js'),browser=app.version,
            focus=focus,selection=selected,liveEvents=4,jsErrors=0)

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('--public',type=Path,default=HERE/'public')
    parser.add_argument('--record',action='store_true')
    args=parser.parse_args()
    if args.out.exists() or not __debug__:parser.error('New path and checks are required')
    data=run(args.public.resolve(strict=True),args.record)
    args.out.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')

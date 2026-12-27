"""Exercise both directions through a search gap, using full local .41 pages."""
from pathlib import Path
from argparse import ArgumentParser
import json
from fixture import Fixture
from local import browser,until
from chat_clients import topic,textrow
from history_clients import attach, jump, observe
from races_clients import CHANNEL,EDIT,BOX
from stage_clients import save

SCROLL="""async mode=>{
 const box=document.querySelector('.channel-list');
 const tick=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())));
 const visible=e=>e&&e.getBoundingClientRect().top>=box.getBoundingClientRect().top+6&&
         e.getBoundingClientRect().bottom<=box.getBoundingClientRect().bottom-5;
 const rows=new Map();
 let max=0;
 const remember=()=>{
   const items=box.querySelectorAll('article');
   max=Math.max(max,items.length);
   for(const row of items)rows.set(row.dataset.mid,row.querySelector('.chat-rich')?.textContent);
 };
 box.scrollTop=0;
 await tick();
 let endChecks=0;
 for(let n=0;n<170;n++){
   await tick();
   remember();
   const divider=box.querySelector('.vn-history-range');
   if(mode==='gap'&&divider){
     divider.scrollIntoView({block:'center',behavior:'instant'});
     await tick();await tick();
     if(visible(divider))return {gap:true,width:divider.clientWidth,overflow:divider.scrollWidth-divider.clientWidth};
   }
   if(box.scrollHeight-box.scrollTop-box.clientHeight<=3){
     if(++endChecks>4)break;
   }else endChecks=0;
   box.scrollTop+=Math.floor(box.clientHeight*.71);
 }
 return {gap:false,keys:Array.from(rows.keys()),max};
}"""

def run(f,app,shots):
    total=251
    a,b,p,edit,gone,vote=attach(f,app,total)
    topic(p)
    trace=observe(p)
    jump(p,EDIT)
    box=p.locator(BOX)
    assert box.evaluate("b=>b.hasAttribute('data-split')")
    out={'jumpRequests':len(trace),'steps':[]}
    assert not p.is_visible('.channel-search')
    p.fill('.channel-composer textarea','Вернёмся к этому отрывку')
    live='Сообщение из сегодняшнего эфира'
    a.post(CHANNEL+'/send',dict(text=live))
    p.wait_for_timeout(490)
    for i in range(9):
        if not box.evaluate("b=>b.hasAttribute('data-split')"):break
        result=p.evaluate(SCROLL,'gap')
        assert result['gap'] and result['overflow']<=1,str(result)[:140]
        if i==0:save(p,shots,'channel-range')
        if i==1:
            p.set_viewport_size(dict(width=390,height=724))
            p.wait_for_timeout(450)
            position=p.evaluate(SCROLL,'gap')
            assert position['gap'] and position['overflow']<=1
            save(p,shots,'channel-range-390')
            p.set_viewport_size(dict(width=1440,height=900))
            p.wait_for_timeout(450)
        direction='previous' if i%2 else 'next'
        n=int(box.get_attribute('data-rows'))
        sent=len(trace)
        p.locator('[data-fill='+direction+']').click()
        until(p,"n=>!document.querySelector('.channel-list').hasAttribute('data-split')||Number(document.querySelector('.channel-list').dataset.rows)>n",arg=n)
        p.wait_for_timeout(275)
        out['steps'].append({'direction':direction,'from':n,'to':int(box.get_attribute('data-rows')),'requests':len(trace)-sent})
    assert not box.evaluate("b=>b.hasAttribute('data-split')")
    assert {s['direction'] for s in out['steps']}=={'next','previous'}
    items=p.evaluate(SCROLL,'all')
    textrow(p,live).wait_for()
    with (f.home/'data/channels/general.json').open() as fp:ordered=[m['id'] for m in json.load(fp)]
    out.update(expected=len(ordered),rendered=len(items['keys']),sameIdsInOrder=items['keys']==ordered,
        maxElements=items['max'],streamMessageCount=textrow(p,live).count(),
        draft=p.input_value('.channel-composer textarea')=='Вернёмся к этому отрывку',errors=p.faults)
    print(out,flush=True)
    return out

if __name__=='__main__':
    parser=ArgumentParser()
    parser.add_argument('out',type=Path);parser.add_argument('--shots',type=Path)
    args=parser.parse_args()
    with Fixture(turn=False) as f,browser(speech=False) as app:result=run(f,app,args.shots)
    args.out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    assert result['sameIdsInOrder'] and result['rendered']==252 and result['maxElements']<60
    assert result['draft'] and result['streamMessageCount']==1 and not result['errors']

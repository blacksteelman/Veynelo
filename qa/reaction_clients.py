"""Check one-shot effects on confirmed real .41 messages and verify their lifecycle."""
import argparse,json
from pathlib import Path
from fixture import Fixture
from local import browser,open_lobby,create,join,until
from stage_clients import artist,artwork,save
from chat_clients import topic,enter,sent,toolbar,textrow
from composer_clients import msg,more,read

OBSERVE="""()=>{
 const started=window.takes=[];
 const seen=new WeakSet();
 const watch=new MutationObserver(()=>{
   for(const film of document.querySelectorAll('.vn-film img')){
     if(seen.has(film))continue;
     seen.add(film);
     const take={sheet:film.src.split('/').at(-1),height:film.naturalHeight,
       rendered:film.offsetHeight,cell:film.parentNode.clientHeight,frames:[],ended:false};
     started.push(take);
     const animation=film.getAnimations().find(a=>a.id==='vn-reaction');
     if(animation){
       take.easing=animation.effect.getTiming().easing;
       take.iterations=animation.effect.getTiming().iterations;
     }
     const frame=()=>{
       if(!film.isConnected){take.ended=true;return}
       const matrix=new DOMMatrix(getComputedStyle(film).transform);
       if(take.frames.at(-1)!==matrix.m42)take.frames.push(matrix.m42);
       requestAnimationFrame(frame)
     };
     frame();
   }
 });
 watch.observe(document.body,{childList:true,subtree:true});
}"""

def count(p):
    return p.evaluate('takes.length')
def finish(p):
    until(p,"()=>takes.every(t=>t.ended)&&!document.querySelector('.vn-film')",4500)
def run(f,b,shots):
    art=artwork(b)
    p=artist(b,art,0)
    q=artist(b,art,1)
    out={}
    for page in (p,q):page.set_default_timeout(15500)
    open_lobby(p,f.origin)
    create(p,'Стол для двоих')
    join(q,p.url)
    for page in (p,q):
        page.click('#chatToggle')
        page.evaluate(OBSERVE)
    msg(q,'В эту субботу играем в восемь.')
    more(read(p,'субботу'),'smile',p)
    chip='#voxChatList .chat-reaction[data-emoji="🔥"]'
    p.click('#voxChatList .chat-reaction-picker [data-emoji="🔥"]')
    for page in (p,q):
        page.wait_for_selector(chip)
        until(page,'()=>takes.length>0')
    save(p,shots,'reaction-fire',70)
    for page in (p,q):
        finish(page)
        assert count(page)==1,page.evaluate('takes')
        first=page.evaluate('takes[0]')
        assert first['iterations']==1 and first['easing'].startswith('steps(20')
        assert first['rendered']==20*first['cell']==560 and first['height']==1120,first
        assert len(first['frames'])>=3,first
    out['first']= [page.evaluate('takes[0]') for page in (p,q)]
    q.click(chip)
    for page in (p,q):
        until(page,"()=>takes.length===2")
    q.emulate_media(reduced_motion='reduce')
    until(q,"()=>document.documentElement.dataset.motionEffective==='disabled'&&!document.querySelector('.vn-film')",2500)
    finish(p)
    out['interruptedByReducedMotion']=True
    q.click(chip)
    until(p,"()=>document.querySelector('#voxChatList .chat-reaction b').textContent==='1'")
    p.click(chip)
    for page in (p,q):
        page.wait_for_selector(chip,state='detached')
        assert count(page)==2
    out['noPlaybackOnRemoval']=True
    for page in (p,q):topic(page)
    text='Кому принести фишки?'
    enter(q,text)
    sent(q)
    row=textrow(p,text)
    row.wait_for()
    p.evaluate("localStorage.setItem('voxora-emoji-recent',JSON.stringify(['👏']))")
    toolbar(p,row,'react')
    p.click('.emoji-picker-grid [data-emoji="👏"]')
    for page in (p,q):page.wait_for_selector('.channel-list .chat-reaction[data-emoji="👏"]')
    until(p,'()=>takes.length===3')
    finish(p)
    out['channel']=p.evaluate('takes.at(-1)')
    assert out['channel']['sheet']=='clapping_hands.webp'
    assert count(q)==2
    out['reducedReceiverStatic']=True
    p.click('.channel-sheet [data-close]')
    topic(p)
    p.wait_for_selector('.channel-list .chat-reaction[data-emoji="👏"]')
    p.wait_for_timeout(300)
    out['noPlaybackOnHistory']=count(p)==3
    assert out['noPlaybackOnHistory']
    out['unexpectedErrors']=p.faults+q.faults
    assert not out['unexpectedErrors']
    return out

if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('out',type=Path)
    cli.add_argument('--shots',type=Path)
    opts=cli.parse_args()
    with Fixture() as f,browser() as b:
        result=run(f,b,opts.shots)
        opts.out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
        print([len(v['frames']) for v in result['first']],result['channel']['sheet'])

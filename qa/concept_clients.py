"""Side-by-side design test using a private copy of 424b396 and the .41 server."""
import argparse
import json
import math
from pathlib import Path
import tempfile
import sys
from fixture import Fixture
from stage_clients import artist, artwork, save, ROOT
from local import browser, open_lobby, create, join, until, wait_audio, send
sys.path.insert(0,str(ROOT/'design'/'prototypes'))
from prepare import prepare,BASE

# Anonymous device, time and geometry results. No server state or credentials.
GEOMETRY="""()=>{
 const box=e=>e.getBoundingClientRect();
 const visible=e=>e && e.offsetWidth>0 && e.offsetHeight>0;
 const container=box(document.querySelector('.room-content'));
 const mix=document.documentElement.dataset.concept==='mixer';
 const all=[...document.querySelectorAll('.person-card')];
 const issues=[];
 const measure=(b,c)=>Math.min(b.right,c.right)-Math.max(b.left,c.left)>1&&
   Math.min(b.bottom,c.bottom)-Math.max(b.top,c.top)>1;
 for(const [i,c] of all.entries()){
   const r=box(c);
   if(r.top<container.top-1||r.left<container.left-1||r.bottom>container.bottom+1||r.right>container.right+1)issues.push(i+' outside stage');
   const selectors=['.vn-user-hit','.vn-user-title','.person-state','.vn-seat-more','[data-peer-mute]',mix?'.test-throw input':'input[data-volume]'];
   const list=selectors.map(s=>c.querySelector(s)).filter(visible);
   if(c.dataset.local==='false'&&!visible(c.querySelector(selectors.at(-1))))issues.push(i+' no volume');
   for(const [j,item] of list.entries()){
     const z=box(item);
     if(z.left<r.left-1||z.right>r.right+1||z.top<r.top-1||z.bottom>r.bottom+1)issues.push(i+' clipped '+item.className);
     for(const n of list.slice(0,j))if(measure(box(n),z))issues.push(i+' conflict '+n.className+' '+item.className);
   }
 }
 const dock=document.querySelector('footer.control-dock');
 const controls=[...dock.querySelectorAll('button')].filter(visible);
 const rows=[];
 for(const key of ['mute','deafen','shareScreen','leave']){
   const e=document.getElementById(key);
   if(!visible(e)){issues.push('missing '+key);continue;}
   const r=box(e);
   if(!e.contains(document.elementFromPoint(r.x+r.width*.5,r.y+r.height*.5)))issues.push('covered '+key);
   if(r.x<0||r.y<0||r.bottom>innerHeight||r.right>innerWidth)issues.push('offscreen '+key);
   rows.push(Math.round(Math.min(r.width,r.height)));
 }
 if(measure(container,box(dock)))issues.push('dock overlap');
 const chat=document.getElementById('voxChatList');
 const title=document.querySelector('.room-heading-line h2');
 return {concept:document.documentElement.dataset.concept,width:innerWidth,height:innerHeight,
   users:all.length,buttons:controls.length,minCallControl:Math.min(...rows),issues,
   headerClipped:title.scrollWidth>title.clientWidth+1,chat:visible(chat)?chat.clientHeight:null,
   nameFont:all.map(c=>parseFloat(getComputedStyle(c.querySelector('.vn-user-title')).fontSize)),
   avatar:all.map(c=>Math.round(box(c.querySelector('.avatar-media')).width))};
}"""

SAMPLE="""async ms=>{
 const first=performance.now(),frames=[];
 let now=first,previous=0;
 while(now<first+ms){
   now=await new Promise(resolve=>requestAnimationFrame(resolve));
   if(previous)frames.push((now-previous).toFixed(2)*1);
   previous=now;
 }
 return {elapsedMs:Math.round(now-first),frames};
}"""

def pct(seq,q):
    return sorted(seq)[max(0, math.ceil(q*len(seq))-1)] if seq else None

def select(p,index):
    p.keyboard.press('Alt+'+str(index+1))
    until(p,"v=>document.documentElement.dataset.concept===v",arg=['mixer','panorama','focus'][index])
    until(p,"v=>document.documentElement.dataset.roomView===v",arg=['compact','grid','stage'][index])
    p.wait_for_timeout(530)

def operate(p,index):
    p.mouse.move(0,0)
    p.click('#mute')
    until(p,"()=>document.querySelector('#mute').dataset.state==='off'")
    p.click('#mute')
    until(p,"()=>document.querySelector('#mute').dataset.state==='on'")
    target=p.locator('.person-card[data-local=false]').first
    current=target.locator('input[data-volume]')
    slider=target.locator('.test-throw input') if index==0 else current
    before=int(current.input_value())
    slider.press('ArrowRight' if index==0 else 'ArrowLeft')
    after=int(current.input_value())
    assert before!=after,(before,after)
    slider.press('ArrowLeft' if index==0 else 'ArrowRight')
    assert int(current.input_value())==before
    if index==1:
        p.click('#chatToggle')
    p.wait_for_selector('#chatComposer:visible')
    p.fill('#chatComposer','Черновик для проверки')
    p.click('#chatToggle')
    p.wait_for_selector('#chatComposer',state='hidden')
    p.click('#chatToggle')
    p.wait_for_selector('#chatComposer:visible')
    assert p.input_value('#chatComposer')=='Черновик для проверки'
    p.fill('#chatComposer','')
    if index==1:p.click('#vnMixButton')
    p.mouse.move(0,0)
    return {'mute':True,'draft':True,'gain':[before,after,before]}

def metric(session):
    return {s['name']:s['value'] for s in session.send('Performance.getMetrics')['metrics']}

def compare(p,shots,passes):
    session=p.context.new_cdp_session(p)
    session.send('Performance.enable')
    results={'base':BASE,'users':3,'messages':7,'geometry':[],'actions':{},'metrics':{},'sharedHost':True}
    names=['mixer','panorama','focus']
    for idx,n in enumerate(names):
        select(p,idx)
        results['actions'][n]=operate(p,idx)
        p.evaluate("document.activeElement?.blur()")
        p.wait_for_timeout(340)
        save(p,shots,n)
        for w,h in [(1440,900),(1920,1080),(1280,720)]:
            p.set_viewport_size({'width':w,'height':h})
            p.wait_for_timeout(450)
            results['geometry'].append(p.evaluate(GEOMETRY))
        p.set_viewport_size({'width':1440,'height':900})
        p.wait_for_timeout(350)
    # Rotate the order. Do not include camera captures or hotkey events in the frame samples.
    for run in range(passes):
        for i in range(3):
            idx=(i+run)%3
            name=names[idx]
            select(p,idx)
            p.evaluate("document.activeElement?.blur()")
            p.mouse.move(10,10)
            p.wait_for_timeout(310)
            a=metric(session)
            sample=p.evaluate(SAMPLE,3250)
            b=metric(session)
            steps=sample.pop('frames')
            sample.update(intervalsMs=steps,medianMs=pct(steps,.5),p95Ms=pct(steps,.95),
                fps=round((len(steps)+1)*1000/sample['elapsedMs'],1),layoutCount=int(b['LayoutCount']-a['LayoutCount']),
                styleCount=int(b['RecalcStyleCount']-a['RecalcStyleCount']),
                mainThreadMs=round(1000*(b['TaskDuration']-a['TaskDuration']),1),
                heapMiB=round(b['JSHeapUsedSize']/1048576,2),domNodes=p.evaluate("document.querySelectorAll('*').length"))
            results['metrics'].setdefault(name,[]).append(sample)
    session.detach()
    return results

def run(path,shots,passes=3):
    with tempfile.TemporaryDirectory() as temp:
        public=prepare(temp)
        with Fixture(public=public) as fixture,browser() as b:
            pics=artwork(b)
            p=artist(b,pics,0,prefs={'voxora-voice-input':'83','voxora-voice-output':'68'})
            q,r=artist(b,pics,1),artist(b,pics,2)
            open_lobby(p,fixture.origin)
            create(p)
            join(q,p.url,'Марк')
            join(r,p.url,'Кирилл')
            for tab in [p,q,r]:
                wait_audio(tab)
            until(p,"async()=> (await window.__voxoraDebug.voiceStats()).filter(t=>t.state==='connected' && t.received>10).length===2",timeout=20000)
            for who,s in [(q,"Я в комнате. Как слышно клавиатуру?"),(r,"Тихо, голос хорошо слышно."),
                          (p,"Отлично! Марк, покажешь карту?"),(q,"Да, сейчас запущу трансляцию."),
                          (q,"Оставляем 1080p?"),(r,"Давай. Я посмотрю, читаются ли подписи."),
                          (p,"А я проверю, как звучит микрофон вместе с игрой.")]:
                send(who,s)
            until(p,"()=>document.querySelectorAll('#voxChatList .vox-chat-message').length===7")
            results=compare(p,shots,passes)
            results['pageErrors']=p.faults+q.faults+r.faults
            results['engine']=b.version
            results['connectedPeers']=[tab.evaluate("async()=> (await window.__voxoraDebug.voiceStats()).filter(t=>t.state==='connected'&&t.received>10).length") for tab in (p,q,r)]
            path.write_text(json.dumps(results,indent=2,ensure_ascii=False)+'\n')
            if results['pageErrors'] or results['connectedPeers']!=[2,2,2]:
                raise AssertionError('fault or connection failure')
            for entry in results['geometry']:print(entry['concept'],entry['width'],entry['issues'])
            for name,rows in results['metrics'].items():
                print(name,[(row['medianMs'],row['p95Ms'],row['mainThreadMs']) for row in rows])
        return results

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('out',type=Path)
    parser.add_argument('--passes',type=int,default=3)
    parser.add_argument('--shots',type=Path)
    args=parser.parse_args()
    run(args.out,args.shots,args.passes)

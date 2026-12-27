"""Circular gain UI on the supplied loopback host. No injected participants or audio in the client."""
from pathlib import Path
import argparse,json,math
from fixture import Fixture
from stage_clients import artist,artwork,save
from local import browser,open_lobby,create,join,until,wait_audio,switch
from http_api import Client

BOUNDS="""()=> {
  const field=document.querySelector('.live-field');
  const root=field.getBoundingClientRect();
  const nodes=[...field.querySelectorAll('.field-person:not(.is-leaving)')];
  const seen=[],issues=[],overflow=[];
  const rect=(e)=>e.getBoundingClientRect();
  const label=e=>e.querySelector('.field-name').innerText;
  const check=(b,id)=>{
    if(b.left<root.left-.5||b.right>root.right+.5||b.top<root.top-.5||b.bottom>root.bottom+.5)issues.push(id+' outside');
    for(const [prev,key] of seen){
      if(Math.min(prev.right,b.right)-Math.max(prev.left,b.left)>1&&Math.min(prev.bottom,b.bottom)-Math.max(prev.top,b.top)>1)
        issues.push(key+' overlaps '+id);
    }
    seen.push([b,id]);
  };
  let shortest=Infinity,hidden=0;
  for(const [i,e] of nodes.entries()){
    const name=label(e),button=e.querySelector('.field-avatar');
    const b=rect(button);
    if(!button.getAttribute('aria-label')?.includes(name))issues.push('accessible name '+name);
    shortest=Math.min(shortest,b.width,b.height);
    if(b.width<24||b.height<24)issues.push(name+' hit area');
    check(b,'seat '+i);
    const caption=e.querySelector('.field-caption');
    if(getComputedStyle(caption).visibility==='hidden'){hidden++;continue;}
    if(!rect(caption).height)issues.push(name+' height');
    check(rect(caption),'label '+i);
    const text=e.querySelector('.field-name>span');
    if(text.scrollWidth>text.clientWidth+1)overflow.push(i);
  }
  const invitation=field.querySelector('.field-invite');
  if(invitation)check(rect(invitation),'invite');
  return {width:innerWidth,height:innerHeight,field:[root.width,root.height],count:nodes.length,shortest,hidden,ellipsis:overflow,issues};
}"""

TRACK="""async ms=>{
  const peers=[...document.querySelectorAll('.field-person')].map(e=>({e,ring:e.querySelector('.vn-orbit-level'),
     self:e.classList.contains('is-self'),values:new Set(),lit:0,max:0}));
  const start=performance.now();
  while(performance.now()-start<ms){
    for(const p of peers){
      const v=Number(p.ring.style.getPropertyValue('--lv'));
      if(Number.isFinite(v)&&v>0){p.values.add(v);p.max=Math.max(p.max,v);}
      if(p.e.classList.contains('is-talking')&&v>.06&&getComputedStyle(p.ring).opacity==='1')p.lit++;
    }
    await new Promise(r=>setTimeout(r,39));
  }
  return peers.map(p=>({self:p.self,samples:p.values.size,visible:p.lit,peak:p.max}));
}"""
MARK='.field-person:has(.field-name>span:text-is("Марк"))'
def mark(p):return p.locator(MARK+' .field-avatar')
def gain(p):
    text=p.locator(MARK+' .field-volume').inner_text()
    return int(text.rstrip('%')) if text!='тишина' else 0
def center(el):
    b=el.bounding_box()
    return b['x']+b['width']*.5,b['y']+b['height']*.5
def vector(p):
    (x,y),(cx,cy)=center(mark(p)),center(p.locator('.field-self'))
    return math.atan2(y-cy,x-cx),math.hypot(x-cx,y-cy)
def place(p,h,w):
    p.set_viewport_size({'width':w,'height':h})
    p.wait_for_timeout(450)
    return p.evaluate(BOUNDS)

def run(f,b,where):
    results={'source':'3 separate Chromium contexts with virtual WAV microphone, RTP over coturn TCP on 127.0.0.1. 9 extra REST participants for density only.','layouts':[]}
    pictures=artwork(b)
    p,q,r=clients=[artist(b,pictures,i,prefs={'voxora-room-view':'field' if i==0 else 'compact'}) for i in range(3)]
    for page in clients:page.set_default_timeout(18000)
    open_lobby(p,f.origin)
    create(p)
    p.wait_for_selector('.live-field .field-avatar')
    for w,h in [(1440,900),(1024,660),(1190,530),(375,720)]:
        results['layouts'].append(place(p,h,w))
    place(p,900,1440)
    save(p,where,'orbit-invitation')
    join(q,p.url)
    join(r,p.url,'Кирилл')
    for page in clients:
        until(page,"""async()=>(await __voxoraDebug.voiceStats()).filter(c=>c.state==='connected'&&c.sent>0&&c.received>10).length===2""",36000)
    p.bring_to_front()
    p.wait_for_selector('.field-person:not(.is-self).is-talking',timeout=18000)
    until(p,"()=>[...document.querySelectorAll('.vn-line-levels')].some(e=>e.getAttribute('d')?.length>134)",15000)
    save(p,where,'orbit-voice',0)
    results['envelopes']=p.evaluate(TRACK,5200)
    assert len(results['envelopes'])==3 and all(v['samples']>5 and v['visible']>0 for v in results['envelopes']),results
    results['speechContours']=p.evaluate('''async()=>{
      const roots=[...document.querySelectorAll('.vn-beams path:not(.vn-line-levels)')];
      const seen=roots.map(()=>({dims:new Set(),paths:new Set(),bars:0}));
      const start=performance.now();
      const stats=async()=> (await __voxoraDebug.voiceStats()).map(m=>m.received);
      const pre=await stats(),modes=new Set();
      let reads=0;
      do {
        reads++;
        const dataset=document.documentElement.dataset;
        modes.add([dataset.motionMode,dataset.motionEffective,dataset.background,dataset.fx,document.hidden].join('/'));
        for(const [i,path] of roots.entries()){
          const r=seen[i],trace=path.nextElementSibling,d=trace.getAttribute('d');
          r.dims.add(Number(getComputedStyle(path).opacity).toFixed(1));
          if(!d)continue;
          r.paths.add(d);
          r.bars=Math.max(r.bars,d.split('M').length-1);
        }
        await new Promise(done=>setTimeout(done,33));
      }while(performance.now()-start<6000);
      const post=await stats();
      return seen.map((r,i)=>({levels:r.dims.size,patterns:r.paths.size,longest:r.bars,
        connected:roots[i].isConnected,received:post[i]-pre[i],reads,modes:[...modes]}));
    }''')
    print('Contour counts',results['speechContours'],flush=True)
    assert len(results['speechContours'])==2 and all(r['connected'] and r['received']>50 and r['reads']>20 and r['levels']>1 and r['patterns']>2 and 1<r['longest']<=16 for r in results['speechContours'])
    results['background']=p.evaluate("""async()=>{
      const stats=async()=> (await __voxoraDebug.voiceStats()).reduce((total,m)=>total+m.received,0);
      const raw=await stats();
      window.dispatchEvent(new PageTransitionEvent('pagehide'));
      const hidden=document.documentElement.dataset.background;
      const watch=new MutationObserver(records=>changes+=records.length);
      let changes=0;
      for(const el of document.querySelectorAll('.vn-orbit-level,.vn-orbit-halo,.vn-beams path,#vnDockMeter i'))
        watch.observe(el,{attributes:true,attributeFilter:['style','d']});
      await new Promise(r=>setTimeout(r,2200));
      const canvas=document.querySelector('.vn-dial-fx');
      const pixels=canvas.width*canvas.height;
      const diff=await stats()-raw;
      const remaining=document.querySelectorAll('.vn-line-levels[d]').length;
      watch.disconnect();
      window.dispatchEvent(new PageTransitionEvent('pageshow'));
      return {changes,hidden,pixels,diff,remaining};
    }""")
    hidden=results['background']
    assert hidden['hidden']=='1' and hidden['changes']==0 and hidden['pixels']==1 and hidden['remaining']==0 and hidden['diff']>0,hidden
    results['afterWake']=p.evaluate(TRACK,4400)
    assert all(v['samples']>5 and v['visible']>0 for v in results['afterWake']),results['afterWake']
    q.click('#mute')
    p.wait_for_selector(MARK+' .field-audio-state.is-muted')
    p.wait_for_timeout(300)
    assert p.locator(MARK+'.is-talking').count()==0
    results['mutedStopsTalking']=True
    assert p.locator('.vn-line-levels[d]').count()<2
    q.click('#mute')
    p.wait_for_selector(MARK+' .field-audio-state.is-muted',state='detached')
    mark(p).press('Home')
    p.wait_for_timeout(280)
    before=vector(p)
    mark(p).press('Control+ArrowRight')
    p.wait_for_timeout(390)
    after=vector(p)
    moved=math.degrees((after[0]-before[0])%(math.pi*2))
    assert gain(p)==100 and abs(before[1]-after[1])<1 and abs(moved-15)<.8,(before,after,moved)
    mark(p).press('ArrowUp')
    mark(p).press('Shift+ArrowDown')
    assert gain(p)==109
    mark(p).press('Enter')
    p.wait_for_selector('.field-pop:visible')
    save(p,where,'orbit-person')
    p.keyboard.press('Escape')
    p.wait_for_selector('.field-pop',state='hidden')
    p.wait_for_timeout(240)
    x,y=center(mark(p))
    cx,cy=center(p.locator('.field-self'))
    p.mouse.move(x,y);p.mouse.down()
    try:
        p.mouse.move(cx+(x-cx)*1.29,cy+(y-cy)*1.29,steps=11)
        p.wait_for_selector('.field-person.is-dragging')
        save(p,where,'orbit-drag',120)
    finally:p.mouse.up()
    p.mouse.move(10,10)
    p.wait_for_timeout(380)
    assert not p.locator('.field-pop').is_visible()
    saved=gain(p)
    assert 0<saved<95,saved
    at=vector(p)
    switch(p,'Плитки')
    assert p.locator('.live-field').count()==0
    switch(p,'Круг')
    p.wait_for_timeout(280)
    vec=vector(p)
    assert gain(p)==saved and math.cos(at[0]-vec[0])>.998,(vec,saved,gain(p))
    p.reload()
    p.wait_for_selector('.live-field')
    mark(p).wait_for()
    wait_audio(p,30000)
    p.wait_for_timeout(450)
    assert gain(p)==saved and math.cos(at[0]-vector(p)[0])>.998
    results['gestures']={'rotatedDegrees':round(moved,2),'keyboardGain':109,'pointerGain':saved,'gainAndAngleSurviveReload':True}
    mark(p).press('Home')
    p.mouse.move(10,10)
    p.emulate_media(reduced_motion='reduce')
    mark(p).press('Control+ArrowLeft')
    p.wait_for_timeout(310)
    results['reducedMotion']=p.evaluate("""()=>({animating:document.querySelector('.live-field').getAnimations({subtree:true}).filter(a=>a.playState==='running').length,
                                                   contours:document.querySelectorAll('.vn-line-levels[d]').length,canvas:!document.querySelector('.vn-dial-fx').hidden})""")
    assert not any(results['reducedMotion'].values()),results['reducedMotion']
    p.emulate_media(reduced_motion='no-preference')
    for w,h in [(1440,900),(1280,720),(1024,660),(992,560),(390,740)]:
        results['layouts'].append(place(p,h,w))
    extras=[]
    try:
        for name in ['Рита','Александр Соловьёв','Инна','Мирон','Алексей','Катерина','Даниэль','Ирина','Оля']:
            c=Client(f.origin,name)
            c.join(p.url.split('/room/')[-1])
            extras.append(c)
        until(p,"()=>document.querySelectorAll('.field-person').length===12",24000)
        p.wait_for_timeout(350)
        results['crowdedContours']=p.locator('.vn-line-levels[d]').count()
        assert not results['crowdedContours']
        for w,h in [(1440,900),(1366,768),(1024,660),(1920,1080),(2560,1440),(390,740),(320,620),
                    (1920,1080),(1024,660),(1920,1080),(3840,2160),(320,620),(1920,1080)]:
            results['layouts'].append(place(p,h,w))
            if w in [1440,1024,390,1920]:save(p,where,'orbit-twelve-'+str(w))
    finally:
        for c in extras:
            try:c.leave()
            except Exception:pass
    results['faults']=[e for page in clients for e in page.faults]
    return results

if __name__=='__main__':
    a=argparse.ArgumentParser()
    a.add_argument('output',type=Path);a.add_argument('--shots',type=Path)
    opt=a.parse_args()
    with Fixture() as f,browser() as b:
        r=run(f,b,opt.shots)
        opt.output.write_text(json.dumps(r,ensure_ascii=False,indent=2)+'\n')
        assert not r['faults'],r['faults']
        errors=[s for s in r['layouts'] if s['issues']]
        for e in errors:print(e,flush=True)
        assert not errors
        print(len(r['layouts']),r['envelopes'],r['gestures'])

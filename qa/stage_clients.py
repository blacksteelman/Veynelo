"""Three real web clients and a loopback server. Extra REST participants in
the density checks are muted listings only, never counted as media clients."""
import sys, json, argparse, time
from pathlib import Path
from fixture import Fixture
from local import browser,client,open_lobby,create,join,until,wait_audio,switch
from http_api import Client

ROOT=Path(__file__).resolve().parents[1]
STILL=ROOT.parent/'artifacts/after'
def artwork(b):
    src=Path(__file__).with_name('artwork.js').read_text()
    ctx=b.new_context()
    try:
        page=ctx.new_page()
        return [page.evaluate(src,i) for i in range(4)]
    finally:ctx.close()

def artist(b,pictures,index=0,width=1440,height=900,prefs=None,**options):
    return client(b,width,height,prefs={'voxora-avatar-data':pictures[index],
        'voxora-field-hint':'1',**(prefs or {})},**options)

def save(p,where,name,delay=245):
    if where:
        where.mkdir(exist_ok=True,parents=True)
        p.wait_for_timeout(delay)
        p.screenshot(path=where/(name+'.png'))

LEVELS="""async(seconds)=>{
 const frame=performance.now();
 const peaks=[],voices=new Set(),leads=new Set();
 for(const el of document.querySelectorAll('.person-card')){
   peaks.push({self:el.dataset.local==='true',frames:0,peak:0,values:new Set()});
 }
 while(performance.now()-frame<seconds*1000){
   document.querySelectorAll('.person-card').forEach((el,i)=>{
     const level=+el.querySelector('.vn-seated .vn-vu-level').style.getPropertyValue('--voice-level');
     const r=peaks[i];
     if(el.classList.contains('speaking'))voices.add(i);
     if(el.classList.contains('stage-lead'))leads.add(i);
     if(level){r.peak=Math.max(r.peak,level);r.values.add(level);r.frames++;}
   });
   await new Promise(r=>setTimeout(r,37));
 }
 return {peaks:peaks.map(r=>({...r,values:r.values.size})),voices:voices.size,leads:leads.size};
}"""

GEOMETRY="""()=> {
 const cards=Array.from(document.querySelectorAll('.people-grid>.person-card'));
 const issues=[];
 const check=(cond,msg)=>{if(!cond)issues.push(msg)};
 const rect=el=>el.getBoundingClientRect();
 const where=(el)=>rect(el).width&&rect(el).height;
 const overlap=(a,b)=>{
   let s=rect(a),t=rect(b);
   return Math.min(s.right,t.right)-Math.max(s.left,t.left)>1 && Math.min(s.bottom,t.bottom)-Math.max(s.top,t.top)>1;
 };
 if(!cards.length)issues.push('no cards');
 let centers=0;
 for (const [index,card] of cards.entries()){
   const base=rect(card),get=q=>card.querySelector(q);
  if(cards.length<=6&&innerWidth>=975&&innerHeight>=670&&document.documentElement.dataset.roomView!=='compact'){
     const area=rect(card.parentElement);
     check(base.bottom<=area.bottom+2&&base.top>=area.top-1,'below viewport '+index);
  }
   const ring=rect(get('.avatar-wrap')),avatar=rect(get('.vn-seated'));
   check(base.width>0&&base.height>0,'hidden tile');
   const dx=ring.left+ring.width/2-avatar.left-avatar.width/2,dy=ring.top+ring.height/2-avatar.top-avatar.height/2;
   centers=Math.max(centers,Math.hypot(dx,dy));
   const targets=['.vn-user-hit','.vn-pin-seat','.vn-seat-more','.volume-row input','.volume-row button','.vn-card-profile','.vn-user-title','.person-state'].map(get).filter(n=>n&&where(n));
   for(const [i,target] of targets.entries()){
     let r=rect(target);
     check(r.top>=base.top-1&&r.bottom<=base.bottom+1&&r.left>=base.left-1&&r.right<=base.right+1,index+' clipped '+target.className);
     for(const prev of targets.slice(0,i))check(!overlap(target,prev),index+' overlap '+target.className+' & '+prev.className);
   }
   if(card.dataset.local==='false')check(get('input[data-volume]').clientWidth>34,'inaccessible volume');
   check(get('img.vn-portrait-image')?.naturalWidth>0||get('.avatar-initials')?.textContent,'no avatar');
 }
 const msg=document.querySelector('.event-line.is-visible'),views=document.querySelector('#vnViews');
 if(msg&&where(views))check(!overlap(views,msg),'notification covers view switcher');
 check(centers<=1,'avatar not centered');
 return {count:cards.length,view:document.documentElement.dataset.roomView,width:innerWidth,height:innerHeight,
   centersPx:+centers.toFixed(2),issues:[...new Set(issues)]};
}"""
def stage(f,b,where=None):
    result={'source':'3 real Chromium contexts with virtual WAV microphones and loopback TURN','layouts':[]}
    images=artwork(b)
    p,q,r=pages=[artist(b,images,i) for i in range(3)]
    open_lobby(p,f.origin)
    create(p)
    join(q,p.url)
    wait_audio(p)
    switch(p,'Плитки')
    save(p,where,'02-grid')
    join(r,p.url,'Лев')
    for page in pages:
        until(page,"""async()=>(await __voxoraDebug.voiceStats()).filter(v=>v.state==='connected'&&v.sent>0&&v.received>5).length===2""",26000)
    until(p,"()=>document.querySelectorAll('.vn-seated img.is-ready').length===3")
    result['receivedPortraits']=3
    switch(p,'Сцена')
    p.wait_for_selector('.person-card.stage-lead')
    slider=p.locator('.person-card:not(.stage-lead) input[data-volume]').first
    box=slider.bounding_box()
    p.mouse.move(box['x']+box['width']*.37,box['y']+box['height']*.5)
    p.mouse.down()
    try:
        measure=p.evaluate(LEVELS,7)
    finally:p.mouse.up()
    result['activityHoldingSlider']=measure
    assert measure['leads']==1,measure
    assert all(s['peak']>0 and s['values']>4 for s in measure['peaks']),measure
    assert slider.input_value()!='100'
    slider.dblclick()
    p.mouse.move(10,10)
    p.wait_for_selector('.stage-lead.speaking',timeout=17000)
    save(p,where,'03-stage',65)
    result['layouts'].append(p.evaluate(GEOMETRY))
    alternate=p.locator('.person-card:not(.stage-lead)').first
    key=alternate.get_attribute('data-peer-card')
    target=p.locator('[data-peer-card="'+key+'"]')
    target.locator('.vn-pin-seat').click()
    p.mouse.move(5,5)
    p.wait_for_timeout(2850)
    assert target.locator('.vn-pin-seat').get_attribute('aria-pressed')=='true'
    assert 'stage-lead' in target.get_attribute('class')
    result['pinnedPersonPreserved']=True
    save(p,where,'stage-pinned')
    target.locator('.vn-pin-seat').press('Enter')
    assert target.locator('.vn-pin-seat').get_attribute('aria-pressed')=='false'
    result['keyboardUnpin']=True
    for label,title in [('Круг','04-field'),('Список','05-compact')]:
        switch(p,label)
        save(p,where,title)
        if label=='Список':result['layouts'].append(p.evaluate(GEOMETRY))
    p.set_viewport_size(dict(width=390,height=740))
    for v in ('Список','Плитки','Сцена'):
        switch(p,v)
        result['layouts'].append(p.evaluate(GEOMETRY))
    p.set_viewport_size(dict(width=1536,height=864))
    switch(p,'Плитки')
    save(p,where,'panorama-call')
    # Role and the latest participant count must remain accurate after churn.
    extras=[]
    try:
        for count,size in [(4,(1230,768)),(6,(975,676)),(8,(1366,768)),(12,(1920,1080))]:
            while len(extras)+3<count:
                c=Client(f.origin,['Рита','Александр Соловьёв','Инна','Мирон','Алексей','Маша','Данил','Ирина','Оля'][len(extras)])
                c.join(p.url.split('/room/')[-1])
                extras.append(c)
            p.set_viewport_size(dict(zip(('width','height'),size)))
            until(p,"n=>document.querySelectorAll('.person-card').length===n",arg=count)
            for v in ('Плитки','Сцена','Список'):
                switch(p,v)
                result['layouts'].append(p.evaluate(GEOMETRY))
                if count in [6,12] and v!='Список':
                    save(p,where,('mosaic' if v=='Плитки' else 'stage')+'-'+str(count))
    finally:
        for c in extras:
            try:c.leave()
            except Exception:pass
    result['faults']=[e for x in pages for e in x.faults]
    return result

if __name__=='__main__':
    a=argparse.ArgumentParser()
    a.add_argument('output',type=Path);a.add_argument('--shots',type=Path)
    opt=a.parse_args()
    with Fixture() as f,browser() as b:
        res=stage(f,b,opt.shots)
        opt.output.write_text(json.dumps(res,indent=2,ensure_ascii=False)+'\n')
        assert not res['faults'],res['faults']
        errors=[s for s in res['layouts'] if s['issues']]
        assert not errors,errors
        print(res['activityHoldingSlider'],len(res['layouts']))

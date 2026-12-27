"""Interactive in-call RTC history, real transport and controlled impairment.
Only aggregate labels, ranges and counts are saved; no ICE identifiers."""
import os,json,argparse
from pathlib import Path
from local import browser,open_lobby,create,join,wait_audio,until
from compat_clients import continuous_speech
from relay_conditions import Impaired,Conditions
from stage_clients import artwork,save
from video_clients import instrumented,watch,start
from chat_clients import record

PANEL='#vnVideoReport'
GRAPH=PANEL+' .vn-plot-strip'
METRICS='#vnMetricOptions'
SIZES=[(1920,1080),(1540,900),(1366,768),(1240,620),(980,588),(825,560),(765,500),
       (680,400),(590,680),(430,844),(390,750),(360,640),(320,550),(640,325),(430,343),(597,395),(855,465),(1366,795),(1920,1200)]
LAYOUT="""()=>{
  const root=document.querySelector('#vnVideoReport'),r=root.getBoundingClientRect();
  const errors=[];
  const add=v=>{if(!errors.includes(v))errors.push(v)};
  if(Math.min(r.x,r.y)<-1||r.right>innerWidth+1||r.bottom>innerHeight+1)add('viewport');
  if(root.scrollWidth>root.clientWidth+1)add('root overflow');
  if(root.clientHeight<108)add('short '+root.clientHeight);
  const items='header,dl,dt,dd,.vn-leg-picker,.vn-rate-plot,.vn-plot-strip,button,#vnMetricOptions,.vn-plot-value';
  for(const el of root.querySelectorAll(items)){
    if(!el.clientWidth)continue;
    const box=el.getBoundingClientRect();
    const title=el.id||el.dataset?.option||el.className||el.tagName;
    if(box.left<r.left-.5||box.right>r.right+.5)add('bounds '+title);
    if(el.scrollWidth>el.clientWidth+1)add('wide '+title);
    if(el.scrollHeight>el.clientHeight+1)add('tall '+title);
  }
  const close=root.querySelector('header button'),b=close.getBoundingClientRect();
  if(!close.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)))add('close covered');
  return [innerWidth,innerHeight,Math.round(r.width),Math.round(r.height),errors];
}"""

def history(p):
    return p.evaluate("""()=>{
      const panel=document.querySelector('#vnVideoReport'),q=s=>panel.querySelector(s);
      return {
        points:+q('.vn-plot-strip').getAttribute('aria-valuemax'),
        value:q('[data-metric-value]').textContent,
        min:q('[data-metric-min]').textContent,
        max:q('[data-metric-max]').textContent,
        pathSections:q('.vn-plot-wave').getAttribute('d')?.split('M').length-1,
        window:q('[data-metric-period]').textContent
      };
    }""")

def open_report(p):
    p.click('.vn-video-stats:visible')
    p.wait_for_selector(PANEL+' dl:visible')
    p.wait_for_selector(GRAPH+'[aria-disabled=false]')
def metric(p,name):
    p.click(METRICS+f' button[data-option={name}]')
    assert p.get_attribute(METRICS+f' button[data-option={name}]','aria-checked')=='true'

def run(f,b,where):
    pics=artwork(b)
    out={'scope':'Three Chromium contexts, WAV microphones, virtual screen, real loopback TURN, .41, local delivery conditions. No internet or simulated telemetry.','layouts':[]}
    a,v,x=[instrumented(b,prefs={'voxora-avatar-data':pics[i],'voxora-room-view':'field','voxora-name':name})
           for i,name in enumerate(['Алина','Марк','Валерия'])]
    for p in (a,v,x):p.set_default_timeout(18000)
    open_lobby(a,f.origin)
    create(a,'Монтаж и озвучка')
    join(v,a.url,'Марк')
    join(x,a.url,'Валерия')
    for p in (a,v,x):wait_audio(p,24000)
    start(a,720,30)
    for p in (a,v,x):watch(p)
    open_report(a)
    picker=PANEL+' select'
    until(a,"()=>document.querySelector('#vnVideoReport select')?.length===2")
    assert set(a.locator(picker+' option').all_text_contents())=={'Марк','Валерия'}
    assert a.locator(PANEL+' dl:visible').count()==1
    assert not a.locator(METRICS+' [data-option=latencyMs]').count()
    a.select_option(picker,label='Валерия')
    metric(a,'kbps')
    open_report(v)
    metric(v,'rttMs')
    until(v,"()=>+document.querySelector('.vn-plot-strip').getAttribute('aria-valuemax')>=3")
    normal=history(v)
    f.condition=Conditions(delay_ms=105,jitter_ms=32,drop_every=18,rate_kbps=840,queue_ms=120)
    until(v,"""()=>{
       const stats=window.__voxoraDebug.screenStats().find(t=>t.direction==='receive');
       return stats?.rttMs>100;
    }""",timeout=22000)
    v.wait_for_timeout(3400)
    impaired=history(v)
    assert normal['max']!=impaired['max'] and impaired['points']>=4,(normal,impaired)
    record(out,'networkChange',[normal,impaired])
    f.condition=Conditions()
    v.wait_for_timeout(3200)
    assert a.locator(picker+' option:checked').inner_text()=='Валерия'
    record(out,'retainedPeerAcrossSamples',history(a))
    a.mouse.move(8,8);v.mouse.move(12,12)
    save(a,where,'video-telemetry-source')
    save(v,where,'video-telemetry-rtt')
    v.focus(GRAPH)
    v.keyboard.press('Home')
    assert v.get_attribute(GRAPH,'aria-valuenow')=='1'
    assert 'назад' in v.get_attribute(GRAPH,'aria-valuetext')
    v.keyboard.press('ArrowRight')
    assert int(v.get_attribute(GRAPH,'aria-valuenow'))==2
    save(v,where,'video-telemetry-scan')
    v.keyboard.press('End')
    v.keyboard.press('Escape')
    assert v.is_visible(PANEL)
    assert v.inner_text('[data-metric-time]')=='Сейчас'
    record(out,'keyboardScrub')
    for name in ['fps','kbps','rttMs','lossPct','latencyMs']:
        metric(v,name)
        v.wait_for_selector(GRAPH+'[aria-disabled=false]')
        sample=history(v)
        assert sample['points']<=40 and sample['min'] and sample['max']
        assert 'NaN' not in str(sample)
        record(out,'graph_'+name,sample)
    area=v.locator(GRAPH)
    box=area.bounding_box()
    v.mouse.move(box['x']+box['width']*.92,box['y']+15)
    until(v,"()=>document.querySelector('.vn-plot-strip [data-pointer]').getAttribute('visibility')==='visible'")
    v.mouse.move(0,0)
    until(v,"()=>document.querySelector('.vn-plot-strip [data-pointer]').getAttribute('visibility')==='hidden'")
    record(out,'pointerAndRelease')
    v.keyboard.press('Escape')
    v.wait_for_selector(PANEL,state='hidden')
    assert v.locator(PANEL+' dl').count()==0
    v.click('[data-screen-fullscreen]')
    v.wait_for_selector('#screenStage.screen-expanded')
    open_report(v)
    metric(v,'latencyMs')
    save(v,where,'video-telemetry-full')
    v.keyboard.press('Escape')
    v.wait_for_selector(PANEL,state='hidden')
    assert v.locator('#screenStage.screen-expanded').is_visible()
    v.keyboard.press('Escape')
    v.wait_for_selector('#screenStage.screen-expanded',state='hidden')
    open_report(v)
    metric(v,'fps')
    for w,h in SIZES:
        v.set_viewport_size({'width':w,'height':h})
        v.wait_for_timeout(320)
        if not v.is_visible(PANEL):open_report(v)
        row=v.evaluate(LAYOUT)
        out['layouts'].append(row)
        if row[-1]:print('layout',row,flush=True)
        if w in (390,640):save(v,where,'video-telemetry-'+str(w))
        if h<=640:
            v.locator(PANEL+' > small').scroll_into_view_if_needed()
            v.wait_for_timeout(100)
            assert v.evaluate('''()=>{
              const panel=document.querySelector('#vnVideoReport'), close=panel.querySelector('header button');
              const b=close.getBoundingClientRect(),last=panel.querySelector(':scope > small').getBoundingClientRect();
              return close.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))&&last.bottom<=panel.getBoundingClientRect().bottom+1;
            }'''),(w,h)
            v.locator(PANEL).evaluate('el=>el.scrollTop=0')
    record(out,'resize',len(out['layouts']))
    v.set_viewport_size({'width':1366,'height':768})
    v.keyboard.press('Escape')
    a.click('#vnVideoReport header button')
    x.click('#leave')
    until(a,"()=>__voxoraDebug.screenStats().filter(t=>t.direction==='send').length===1",timeout=21000)
    open_report(a)
    assert not a.is_visible(picker)
    assert a.inner_text('[data-leg-face]')=='Марк'
    record(out,'removedPeer')
    a.click('#vnVideoReport header button')
    a.click('#shareScreen')
    v.wait_for_selector('#screenStage',state='hidden')
    until(a,"()=>__voxoraDebug.screenStats().length===0")
    until(v,"()=>__voxoraDebug.screenStats().length===0")
    wait_audio(v)
    record(out,'screenReleasedVoiceAlive')
    out['errors']=[*f.faults,*a.faults,*v.faults,*x.faults]
    return out

if __name__=='__main__':
    arg=argparse.ArgumentParser()
    arg.add_argument('output',type=Path)
    arg.add_argument('--shots',type=Path)
    opt=arg.parse_args()
    os.environ['QA_CHROMIUM_FPS']='30'
    with Impaired() as f,browser(continuous_speech) as b:
        result=run(f,b,opt.shots)
    opt.output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    assert not result['errors'],result['errors']
    assert all(not x[-1] for x in result['layouts'])

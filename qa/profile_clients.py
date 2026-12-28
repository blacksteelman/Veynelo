"""Real WebRTC inspector, avatar previews and propagation of every frame/style."""
import argparse,json
from pathlib import Path
from fixture import Fixture
from local import browser,create,join,open_lobby,wait_audio,until
from stage_clients import artwork,artist,save
from social_clients import sign
import secrets

BOUNDS="""root=>{
 const bad=[];
 const key=e=>e.id||e.className||e.tagName;
 const box=e=>e.getBoundingClientRect();
 const header=root.querySelector('.studio-head');
 const close=header.querySelector('button.studio-close');
 const nav=header.querySelector('nav');
 if(box(nav).right>box(close).left+1)bad.push('nav');
 const photo=box(root.querySelector('.studio-hero-avatar'));
 if(!photo.width||Math.abs(photo.width-photo.height)>1)bad.push('photo');
 const dial=box(root.querySelector('.vn-studio-dial'));
 const scene=box(root.querySelector('.studio-scene'));
 if(dial.width&&(dial.left<scene.left-1||dial.right>scene.right+1||dial.top<scene.top-1||dial.bottom>scene.bottom+1))bad.push('dial');
 const check='.studio-actions, .studio-tabs,.studio-head, .studio-hero-name,.studio-content,.studio-section,.studio-option,.studio-option b,.studio-fields,.studio-photo,.studio-inline,.studio-range, button:not([hidden])';
 for(const e of root.querySelectorAll(check)){
   if(!e.clientWidth)continue;
   if(e.scrollWidth>e.clientWidth+3&&!e.matches('.studio-hero-name,.studio-hero'))bad.push([key(e),e.scrollWidth-e.clientWidth]);
   if(e.matches('.studio-hero-name,.studio-option b')&&e.scrollHeight>e.clientHeight+4)bad.push(['height',key(e)]);
 }
 return bad;
}"""
RING="""async selector=>{
 const host=document.querySelector(selector),levels=new Set();
 let changing=0,t=performance.now(),last=-1;
 while(performance.now()-t<2800){
  if(!host?.isConnected)throw Error('avatar detached during observation');
  const level=+host.querySelector('.avatar-voice').style.getPropertyValue('--voice-level');
  if(last!==level)changing++;
  last=level;levels.add(level);
  await new Promise(ok=>requestAnimationFrame(ok));
 }
 return {changes:changing,values:levels.size,peak:Math.max(...levels)};
}"""
def check_ui(p,where,report):
    p.click('[data-edit-profile]:visible')
    p.wait_for_selector('#vn-tab-room')
    save(p,where,'21-studio')
    report['meter']=p.evaluate(RING,'.studio-hero-avatar')
    assert report['meter']['values']>5
    p.locator('.studio-switch').first.click()
    assert p.is_checked('[data-sample-voice]')
    assert 'Пример' in p.locator('.studio-hero-state').inner_text()
    p.locator('.studio-switch').first.click()
    layouts=[]
    for w,h in [(1440,900),(950,660),(765,520),(680,500),(390,844),(320,608),(690,375)]:
        p.set_viewport_size(dict(width=w,height=h))
        for tab in ('profile','interface','room'):
            p.click('#vn-tab-'+tab)
            if tab=='interface' and not p.locator('.studio-details').evaluate('x=>x.open'):
                p.click('.studio-details summary')
            p.wait_for_timeout(275)
            issues=p.locator('.profile-studio').evaluate(BOUNDS)
            if issues:print(w,h,tab,issues[:7],flush=True)
            layouts.append([w,h,tab,issues])
            if w==390 and tab=='profile':save(p,where,'22-studio-compact')
    report['layout']=layouts
    p.set_viewport_size(dict(width=1440,height=900))
    p.click('#vn-tab-interface')
    p.click('[data-design-preset=studio]')
    p.click('[data-design-mode=light]')
    p.wait_for_selector('html[data-color-scheme=light]')
    p.keyboard.press('Escape')
    p.wait_for_selector('html[data-color-scheme=dark]')
    p.wait_for_selector('.profile-studio',state='detached')
    report['cancelRestoresTheme']=True

def inspect(p,owner,where,report):
    p.locator('[data-peer-inspect]:visible').first.click()
    d=p.locator('.participant-inspector')
    d.wait_for()
    until(p,"()=>document.querySelector('.participant-inspector [data-rtt]')?.textContent.includes('мс')",timeout=15000)
    assert d.locator('[data-inspector-kick]').is_visible()==owner
    el=d.locator('#participantVolume')
    el.evaluate("""e=>{e.value='127';e.dispatchEvent(new Event('input',{bubbles:true}))}""")
    assert d.locator('output').inner_text()=='127%'
    d.locator('[data-inspector-mute]').click()
    assert el.input_value()=='0'
    d.locator('[data-inspector-mute]').click()
    assert el.input_value()=='127'
    d.locator('[data-inspector-solo]').click()
    assert d.locator('[data-inspector-solo]').get_attribute('aria-pressed')=='true'
    d.locator('[data-inspector-solo]').click()
    d.locator('[data-inspector-reset]').click()
    assert el.input_value()=='100'
    meter=p.evaluate(RING,'.vn-inspected')
    assert meter['values']>=4
    if owner:save(p,where,'23-participant')
    result=dict(owner=owner,correctPermissions=True,gainRestored=True,solo=True,route=d.locator('[data-route]').inner_text(),
        values=d.locator('.vn-participant-link dd').all_text_contents(),meter=meter)
    d.locator('[data-inspector-profile]').click()
    p.wait_for_selector('.vn-person-dialog [data-note]')
    p.keyboard.press('Escape')
    result['accountReached']=True
    report['inspection'].append(result)
    print(result,flush=True)

def run(f,b,where):
    pics=artwork(b)
    p=artist(b,pics,0,prefs={'voxora-room-view':'grid','voxora-name':'Алина'})
    q=artist(b,pics,1,prefs={'voxora-room-view':'grid','voxora-name':'Марк'})
    for page,name in ((p,'Алина'),(q,'Марк')):
        open_lobby(page,f.origin)
        sign(page,name,secrets.token_urlsafe(24))
    create(p,'Вечерний эфир','Алина')
    join(q,p.url,'Марк')
    for page in (p,q):wait_audio(page)
    report=dict(inspection=[],propagated=[])
    check_ui(p,where,report)
    inspect(p,True,where,report)
    inspect(q,False,where,report)
    frames=['crystal','soft','none','gold','cyber','royal','line']
    effects=['scan','wave','off','particles','reactive','quiet','reactive']
    for frame,fx in zip(frames,effects):
        p.locator('[data-edit-profile]:visible').first.click()
        p.click(f'[data-frame-pick={frame}]')
        p.click(f'[data-motion-pick={fx}]')
        p.click('#applyAppearanceButton')
        p.wait_for_selector('.profile-studio',state='detached')
        selector=f'.person-card[data-local=false] .vn-seated.frame-{frame}.motion-{fx}'
        q.wait_for_selector(selector,timeout=6000)
        if fx=='off':assert not q.locator(selector+' .vn-vu').is_visible()
        if frame=='none':assert q.locator(selector+' .avatar-ring').evaluate('el=>getComputedStyle(el).opacity')=='0'
        assert q.locator(selector+' img').first.evaluate('x=>x.naturalWidth>0')
        report['propagated'].append([frame,fx])
    wait_audio(q)
    print(report['propagated'],flush=True)
    p.reload()
    p.wait_for_selector('.person-card[data-local=true] img.vn-portrait-image.is-ready')
    wait_audio(p)
    report['reloadRetainsPortrait']=True
    report['errors']=p.faults+q.faults
    assert not report['errors']
    assert not any(d[-1] for d in report['layout'])
    return report

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('output',type=Path);parser.add_argument('--shots',type=Path)
    o=parser.parse_args()
    with Fixture() as f,browser() as b:
        result=run(f,b,o.shots)
        o.output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')

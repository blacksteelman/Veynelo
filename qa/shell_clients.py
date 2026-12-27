"""Exercise adaptive call tools, the independent channel splitter and the orbit together."""
from pathlib import Path
import argparse,json,math
from fixture import Fixture
from local import browser,open_lobby,create,join,until,wait_audio
from stage_clients import artist,artwork,save
from orbit_clients import mark,gain,vector
from preferences_clients import pref
from workspace_clients import widths,drag
from chat_clients import topic
from music_clients import show as show_music,close as close_music

PROBE="""()=>{
 const rail=document.querySelector('.vn-tool-bay'),call=document.querySelector('.room-app');
 const rect=e=>e.getBoundingClientRect(), R=rect(call),issues=[];
 const visible=e=>e&&rect(e).width>0&&getComputedStyle(e).visibility==='visible';
 const el=id=>document.getElementById(id),has=id=>visible(el(id));
 const docked=visible(rail);
 if(docked!==(innerWidth>=1340&&document.documentElement.dataset.density!=='dense'))issues.push('wrong rail mode');
 for(const id of ['vnMixButton','chatToggle','roomPresenceToggle','roomMusic','watchTogetherButton']){
   if(document.querySelectorAll('#'+id).length!==1 || !window.fixedTools.includes(el(id)))issues.push('duplicate or replaced '+id);
   if(docked && (!has(id)||!rail.contains(el(id))))issues.push('missing station '+id);
 }
 if(docked&&has('vnRoomMore'))issues.push('empty menu');
 if(!docked&&(!has('vnMixButton')||!has('chatToggle')||(!has('mobileMembersToggle')&&!has('roomPresenceToggle'))))issues.push('missing toggle');
 if(!has('vnRoomMore')&&(!has('roomMusic')||!has('watchTogetherButton')))issues.push('music/watch unreachable');
 const rows=[['header','.room-header button,.room-header h2'],['rail','.vn-tool-bay button'],['views','#vnViews button'],['footer','.control-dock button']];
 for(const [key,sel] of rows){
   const seen=[];
   for(const node of Array.from(document.querySelectorAll(sel)).filter(visible)){
     const id=node.id||node.getAttribute('aria-label')||node.tagName,b=rect(node);
     if(node.tagName==='BUTTON'&&Math.min(b.width,b.height)<23.5)issues.push('target '+id);
     if (b.left<-.5||b.right>innerWidth+.5||b.top<-.5||b.bottom>innerHeight+.5) issues.push('offscreen '+id);
     for(const [a,k] of seen)if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1.2&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1.2)issues.push(key+' overlap '+k+' / '+id);
     seen.push([b,id]);
   }
 }
 if(document.documentElement.scrollWidth>innerWidth+1)issues.push('root overflow');
 if(window.seat!==document.querySelector('.field-self'))issues.push('remounted seat');
 return {width:innerWidth,height:innerHeight,dpr:devicePixelRatio,call:Math.round(R.width),docked,more:has('vnRoomMore'),issues};
}"""
INIT="""()=>{window.fixedTools=Array.from(document.querySelectorAll('[data-station]'));window.seat=document.querySelector('.field-self');}"""
def resize(p,w,h):
    p.set_viewport_size({'width':w,'height':h});p.wait_for_timeout(395)
    return p.evaluate(PROBE)

def run(f,b,where):
    art=artwork(b)
    prefs={'voxora-room-view':'field'}
    p=artist(b,art,prefs=prefs)
    q=artist(b,art,1,1920,1080,device_scale_factor=2,prefs=prefs)
    for page in (p,q):page.set_default_timeout(18000)
    open_lobby(p,f.origin);create(p,'Клуб настольных игр')
    join(q,p.url)
    for page in (p,q):wait_audio(page,28000);page.evaluate(INIT)
    result={'source':'Isolated Rust 17.0.41, coturn TCP, two Playwright Chromium instances and virtual microphone, CSS px. DPR 2 is browser emulation.',
            'layouts':[p.evaluate(PROBE),q.evaluate(PROBE)]}
    save(q,where,'call-dpr2')
    q.set_viewport_size({'width':680,'height':500})
    for key,expected in [('ArrowDown','chatToggle'),('End','watchTogetherButton'),('ArrowDown','vnMixButton'),('ArrowUp','watchTogetherButton'),('Home','vnMixButton')]:
        if key=='ArrowDown' and expected=='chatToggle':p.focus('#vnMixButton')
        p.keyboard.press(key)
        assert p.locator('#'+expected+':focus').count(),expected
    p.click('[data-vn-fold-nav]')
    assert widths(p)['nav']==64 and p.is_visible('#mainVoiceChannel')
    p.click('[data-vn-unfold-nav]')
    p.keyboard.press('Control+Backslash');assert 'nav' not in widths(p)
    p.keyboard.press('Control+Backslash');assert widths(p)['nav']>64
    show_music(p);close_music(p)
    p.click('#watchTogetherButton');p.wait_for_selector('#vnWatchURL')
    p.keyboard.press('Escape');p.wait_for_selector('.watch-start',state='detached')
    result['keyboardAndTools']=True
    mark(p).press('Home');mark(p).press('Control+ArrowRight');mark(p).press('ArrowUp')
    p.wait_for_timeout(420)
    start=vector(p);assert gain(p)==110
    p.click('#chatToggle');p.wait_for_selector('#workspaceChat:visible')
    assert widths(p)['chat']==340
    topic(p)
    old=widths(p)['channel']
    p.fill('.channel-composer textarea','Дописать после звонка')
    new=drag(p,'channel',-68)['channel']
    assert new==old+68 and not p.is_visible('#chatResizeHandle'),new
    save(p,where,'call-thread-wide')
    p.click('#chatToggle')
    assert not p.is_visible('.channel-sheet') and p.is_visible('#workspaceChat')
    assert widths(p)['chat']==340
    topic(p)
    assert p.input_value('.channel-composer textarea')=='Дописать после звонка'
    assert widths(p)['channel']==new
    p.click('#roomPresenceToggle');assert p.is_visible('#serverMembers')
    p.click('#vnMixButton');assert p.is_visible('#vnMix')
    topic(p)
    p.click('#vnMixButton');assert p.is_visible('#vnMix')
    assert not p.locator('#channelResizeHandle').count()
    result['readingPane']={'initial':old,'after':new,'roomChat':340,'draftAndPanelsRestored':True}
    p.focus('#roomMusic')
    resize(p,1024,685)
    assert p.locator('#vnRoomMore:focus').count()==1
    p.keyboard.press('Enter')
    p.wait_for_selector('#vnActionMenu.vn-pop-visible')
    resize(p,1340,800)
    assert p.locator('#roomMusic:focus').count()==1
    for w,h in [(3840,2160),(2560,1440),(1920,1080),(1536,864),(1440,900),(1366,768),(1340,760),(1339,740),
                (1280,720),(1100,650),(1024,660),(975,640),(936,636),(900,640),(768,565),(600,670),(390,795),(320,623)]:
        result['layouts'].append(resize(p,w,h))
        if w in (1920,1366,1024,390):save(p,where,'shell-'+str(w))
    resize(p,1440,900)
    after=vector(p)
    drift=math.degrees(math.remainder(after[0]-start[0],math.tau))
    result['orbit']={'angularDrift':drift,'gain':gain(p)}
    assert abs(drift)<.8 and gain(p)==110,result['orbit']
    p.click('#settings');pref(p,'look');p.select_option('#vnDensity','dense')
    p.keyboard.press('Escape')
    p.wait_for_selector('.settings-modal-v55',state='hidden')
    p.wait_for_timeout(450)
    result['dense']=p.evaluate(PROBE)
    assert not result['dense']['docked']
    save(p,where,'call-dense')
    p.reload()
    p.wait_for_selector('#leave',timeout=25000)
    wait_audio(p,32000)
    assert p.evaluate("document.documentElement.dataset.density")== 'dense'
    topic(p)
    assert widths(p)['channel']==new
    assert p.input_value('.channel-composer textarea')=='Дописать после звонка'
    result['restart']=True
    result['errors']=p.faults+q.faults
    issues=[x for x in result['layouts']+[result['dense']] if x['issues']]
    assert not issues and not result['errors'],(issues,result['errors'])
    return result

if __name__=='__main__':
    args=argparse.ArgumentParser()
    args.add_argument('output',type=Path);args.add_argument('--shots',type=Path)
    opts=args.parse_args()
    with Fixture() as f,browser() as b:
        r=run(f,b,opts.shots)
        opts.output.write_text(json.dumps(r,ensure_ascii=False,indent=2)+'\n')
        print(len(r['layouts']),r['readingPane'],r['orbit'])

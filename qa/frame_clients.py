"""Own-frame WebView contract in actual Chromium.

The JS bridge is a recording adapter. No native OS window, shell or tray is
started here. The room and remote client use the original Rust host and RTP.
"""
import argparse,json
from pathlib import Path
from fixture import Fixture,HERE
from local import browser,client,open_lobby,create,join,wait_audio,until
from stage_clients import save

ADAPTER=r"""(()=>{
  if(location.hostname!=='127.0.0.1')return;
  const qa=window.frameQA={frames:0,overlays:[],room:null,scans:0,activity:0,intervals:new Map()};
  const select=Document.prototype.querySelectorAll;
  Document.prototype.querySelectorAll=function(selector) {
    if(selector.startsWith('button,a[href],input,select,textarea,summary,label'))qa.scans++;
    return select.call(this,selector);
  };
  const every=window.setInterval;
  const cancel=window.clearInterval;
  window.setInterval=function(fn,ms,...args){
    const id=every.call(window,fn,ms,...args);qa.intervals.set(id,ms);return id;
  };
  window.clearInterval=function(id){qa.intervals.delete(id);cancel.call(window,id);};
  window.voxoraDesktop={
    desktop:true,ownFrame:true,
    getConnection:async()=>({mode:'remote',url:location.origin}),
    getServers:async()=>({local:{active:false},servers:[{name:'QA',url:location.origin,active:true}]}),
    setFrame:async()=>{qa.frames++;},
    setOverlay:async x=>{qa.overlays.push({count:x.people.length,enabled:x.enabled});},
    setRoomState:async x=>{qa.room={muted:x.muted,deafened:x.deafened,joined:x.joined};},
    onTrayAction:fn=>{qa.tray=fn;},
    getAutomaticActivity:async()=>{qa.activity++;return {enabled:false};}
  };
})();"""
# Buttons must not get even a partial hit rectangle in the native frame box.
CHECK=r"""()=>{
  const f=window.frameQA,r=document.documentElement,strip=document.querySelector('#vxFrameDrag');
  const attr=(name,d)=>parseFloat(getComputedStyle(r).getPropertyValue(name))||d;
  const h=attr('--vn-caption-height',attr('--frame-h',34)),
    w=attr('--vn-caption-right',attr('--frame-w',140));
  const boxes=[...strip.querySelectorAll('.vx-drag-seg')].map(n=>n.getBoundingClientRect());
  const collisions=[],blocked=[],buttons=[];
  const active='button,a[href],input,select,textarea,summary,label,[role=button],[role=slider],[role=tab],[tabindex]:not([tabindex="-1"]),[contenteditable=true]';
  for(const el of document.body.querySelectorAll(active)) {
    const t=el.getBoundingClientRect();
    if(t.width<2||t.height<2||t.top>=h||t.bottom<=0||t.right<=0||t.left>=innerWidth)continue;
    const cs=getComputedStyle(el);
    if(cs.visibility==='hidden'||cs.pointerEvents==='none'||el.closest('[hidden],[inert]'))continue;
    const name=String(el.id||el.className||el.tagName).slice(0,48);
    const x=Math.min(innerWidth-1,Math.max(t.left,t.right-3)),y=Math.min(h-1,Math.max(t.top,t.bottom-3));
    if(!document.elementsFromPoint(x,y).includes(el))continue;
    buttons.push(name);
    if(t.right>innerWidth-w+.1)collisions.push(name);
    if(boxes.some(s=>s.left<t.right-.1&&s.right>t.left+.1))blocked.push(name);
  }
  const width=Math.round(boxes.reduce((n,b)=>n+b.width,0));
  return {width:innerWidth,height:innerHeight,dragWidth:width,screen:!!document.querySelector('#leave')?'room':'lobby',
    theme:r.dataset.design,scale:devicePixelRatio,buttonBand:buttons,collisions,blocked};
}"""
LIMITS=[(1440,900),(1100,690),(875,611),(710,500),(514,734),(365,710),(1920,1080)]

def observe(p):
    return p.evaluate("""()=>({
      fastIntervals:[...frameQA.intervals.values()].filter(x=>[250,350,400,1500].includes(x)).sort((a,b)=>a-b),
      activity:frameQA.activity,frameUpdates:frameQA.frames,lastOverlay:frameQA.overlays.at(-1),
      scans:frameQA.scans,joined:frameQA.room?.joined
    })""")

def steady(p,delay):
    start=observe(p)
    p.wait_for_timeout(delay)
    end=observe(p)
    return dict(ms=delay,documentScans=end['scans']-start['scans'],**end)

def sizes(p,shots,report,widths):
    for w,h in widths:
        p.set_viewport_size(dict(width=w,height=h))
        p.wait_for_timeout(520)
        metrics=p.evaluate(CHECK)
        report['geometry'].append(metrics)
        if shots and (w in (1440,875,365)):
            save(p,shots,'frame-%s-%s'%(metrics['screen'],w),120)

def screens(p,report):
    d=p.context.new_cdp_session(p)
    try:
        for w,h,scale in ((1024,654,1.25),(1280,720,1.5),(960,540,2),(1536,864,1.25),(1920,1080,2)):
            d.send('Emulation.setDeviceMetricsOverride',dict(width=w,height=h,deviceScaleFactor=scale,mobile=False))
            p.wait_for_timeout(410)
            result=p.evaluate(CHECK)
            assert (result['width'],result['scale'])==(w,scale)
            report['geometry'].append(result)
    finally:
        d.send('Emulation.clearDeviceMetricsOverride')
        d.detach()


def probe(p):
    # Create a floating WebView button at the very top of the window,
    # then move and remove it. A cached drag area must release both regions.
    p.evaluate("""()=>{
        const btn=document.createElement('button');
        btn.id='frameProbe';btn.textContent='QA';
        btn.style.cssText='position:fixed!important;top:1px!important;left:58px!important;z-index:2147483646!important;width:60px!important;height:28px!important';
        document.body.append(btn);
    }""")
    checks=[]
    for left in [58,410,160]:
        p.evaluate("x=>document.getElementById('frameProbe').style.setProperty('left',x+'px','important')",left)
        p.wait_for_timeout(360)
        measure=p.evaluate(CHECK)
        assert 'frameProbe' in measure['buttonBand'],measure
        assert 'frameProbe' not in measure['blocked'],measure
        checks.append(measure['dragWidth'])
    p.evaluate("document.getElementById('frameProbe').remove()")
    p.wait_for_timeout(390)
    restored=p.evaluate(CHECK)['dragWidth']
    assert restored>max(checks),[checks,restored]
    return dict(positions=3,fullWidth=restored,protectedWidth=checks)


def controls(p,report):
    for cmd,key in [('toggle-mute','muted'),('toggle-deafen','deafened')]:
        current=p.evaluate('k=>frameQA.room[k]',key)
        p.evaluate('s=>frameQA.tray(s)',cmd)
        until(p,'([k,v])=>frameQA.room[k]!==v',arg=[key,current])
        p.evaluate('s=>frameQA.tray(s)',cmd)
        until(p,'([k,v])=>frameQA.room[k]===v',arg=[key,current])
        report[cmd]=True
    p.evaluate("frameQA.tray('show-chat')")
    until(p,"()=>document.getElementById('chatComposer')?.offsetWidth>0")
    p.click('#chatToggle')
    report['showChat']=True

def run(f,b,shots,reference,quick):
    report=dict(reference=reference,chromium=b.version,adapter='WebView contract, no native frame',geometry=[])
    a=client(b,prefs={'voxora-overlay':'1','voxora-room-view':'field','voxora-first-run-v2':'1'})
    a.add_init_script(ADAPTER)
    open_lobby(a,f.origin)
    until(a,'()=>frameQA.frames>0&&frameQA.overlays.length>0&&!!frameQA.tray')
    widths=LIMITS[:2] if quick else LIMITS
    sizes(a,shots,report,widths)
    if not quick:screens(a,report)
    a.set_viewport_size({'width':1440,'height':900})
    a.wait_for_timeout(1200)
    if not reference:report['floating']=probe(a)
    report['lobby']=steady(a,1700 if quick else 4000)
    create(a,'Вечерний эфир','Алина')
    z=client(b)
    join(z,a.url,'Марк')
    for p in (a,z):wait_audio(p)
    until(a,'()=>frameQA.room?.joined&&frameQA.overlays.at(-1)?.count===2')
    sizes(a,shots,report,widths)
    if not quick:screens(a,report)
    a.set_viewport_size({'width':1440,'height':900})
    a.wait_for_timeout(750)
    report['call']=steady(a,2000 if quick else 5500)
    controls(a,report)
    # A second window of the same origin changes the preference.
    other=a.context.new_page()
    other.goto(f.origin+'/voxora.svg')
    for enabled in (False,True):
        other.evaluate("x=>localStorage.setItem('voxora-overlay',x?'1':'0')",enabled)
        until(a,"x=>frameQA.overlays.at(-1)?.enabled===x&&frameQA.overlays.at(-1)?.count===(x?2:0)",arg=enabled)
        report['on' if enabled else 'off']=observe(a)
    other.close()
    a.evaluate("frameQA.tray('leave')")
    until(a,'()=>!document.querySelector("#leave")&&!frameQA.room?.joined&&frameQA.overlays.at(-1)?.count===0')
    a.wait_for_timeout(620)
    report['after']=steady(a,1800 if quick else 4100)
    report['errors']=a.faults+z.faults
    return report

def check(result):
    assert not result['errors']
    if result['reference']:return
    for view in result['geometry']:
        assert not view['blocked'] and not view['collisions'] and view['dragWidth']>=40,view
    for k in ['lobby','after']:
        assert not result[k]['fastIntervals'],result[k]
    assert 250 not in result['off']['fastIntervals']
    assert result['on']['fastIntervals'].count(250)==1
    if result['call']['ms']>=5000:assert result['call']['activity']>0
    assert result['call']['documentScans']<4,result['call']

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('--shots',type=Path)
    parser.add_argument('--public',type=Path,default=HERE/'public')
    parser.add_argument('--reference',action='store_true')
    parser.add_argument('--quick',action='store_true')
    args=parser.parse_args()
    with Fixture(public=args.public) as fix,browser(True) as app:
        result=run(fix,app,args.shots,args.reference,args.quick)
    args.out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    print('Desktop',[(x['width'],x['collisions']) for x in result['geometry'] if x['collisions']])
    print('Scans',[result[k]['documentScans'] for k in ('lobby','call','after')])
    check(result)

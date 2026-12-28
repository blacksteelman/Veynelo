"""Capture a uniquely named local tab, including a timing track.

No capture from the host desktop, no external navigation, no media replacement
in the application. The generated tab is only a test source. For comparable
pairs use the same two existing Playwright screenshots with --images.
"""
import argparse,json,statistics,time,tempfile,secrets,hashlib
from pathlib import Path
from contextlib import contextmanager
from playwright.sync_api import sync_playwright
from local import CHROMIUM,open_lobby,create,join,wait_audio,until
from compat_clients import continuous_speech
from stage_clients import artwork,save
from voice_checks import observe,audible
from video_clients import instrumented,start,watch,capture
from video_controls import screen_audio
from tab_audio import program_voice,snapshot,metrics
from conditions_clients import sample,Impaired,Conditions,OBSERVE
HERE=Path(__file__).resolve().parent
ROOT=HERE.parent
LABELS=['orbit-voice','chat-room-reaction']

@contextmanager
def launch():
    key='VEYN-QA-'+secrets.token_hex(16)
    with sync_playwright() as pw,tempfile.TemporaryDirectory() as t:
        wav=Path(t)/'voice.wav'
        continuous_speech(wav)
        flags=['--auto-select-tab-capture-source-by-title='+key,
               '--use-fake-device-for-media-stream=fps=60','--use-file-for-fake-audio-capture='+str(wav),
               '--disable-background-networking','--autoplay-policy=no-user-gesture-required',
               '--disable-component-update','--no-first-run']
        # Playwright mutes the *source tab* by default. With the default
        # flag the program track exists but contains solely zero samples.
        engine=pw.chromium.launch(executable_path=CHROMIUM,headless=True,args=flags,
                                  ignore_default_args=['--mute-audio'])
        try:yield engine,key
        finally:engine.close()

def board_in(origin,ctx,key,pictures,voice=None):
    url=origin+'/__test_target__/'
    assets={'board':((HERE/'screen-board.html').read_bytes(),'text/html; charset=utf-8'),
            'first.png':(pictures[0],'image/png'),'second.png':(pictures[1],'image/png')}
    if voice:assets['program.wav']=(voice,'audio/wav')
    page=ctx.new_page()
    def local(route):
        item=assets.get(route.request.url.removeprefix(url))
        if not item:return route.abort()
        route.fulfill(status=200,body=item[0],content_type=item[1])
    page.route('**/*',local)
    page.goto(url+'board')
    page.set_viewport_size(dict(width=1280,height=720))
    page.evaluate("""async name=>{
      document.title=name;
      await Promise.all([document.fonts.ready,...[...document.images].map(x=>x.decode())]);
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    }""",key)
    return page

def quant(data):
    values=[v for v in data if v is not None]
    if not values:return dict(n=0)
    p95=statistics.quantiles(values,n=20,method='inclusive')[-1] if len(values)>1 else values[0]
    return dict(n=len(values),median=round(statistics.median(values),2),p95=round(p95,2),maximum=round(max(values),2))

def check_sync(src,dst,steps):
    times={e['index']:e['video'] for e in dst['received']}
    count=0
    for row in steps:
        start=row.pop('from')
        stop=row.pop('to')
        cues=[e for e in src if start<=e['tone']<stop]
        # Correlate each audio edge with a unique source click. Do not infer
        # from RTT. Missing, late (>1.2s) and ambiguous edges are not measured.
        matched=[]
        for e in cues:
            hits=[t for t in dst['sound'] if -25<=t-e['tone']<1200]
            if len(hits)!=1 or e['index'] not in times:continue
            v=times[e['index']]-e['video']
            a=hits[0]-e['tone']
            matched.append([round(a,1),round(v,1),round(v-a,1)])
        count+=len(matched)
        row['timing']={'source':len(cues),'pairs':matched,
                       'estimatedVideoMinusAudioMs':quant([x[-1] for x in matched])}
    return dict(cues=len(src),audioEdges=len(dst['sound']),videoEdges=len(times),pairs=count,maximumRMS=round(dst['peak'],5))

def run(f,app,key,opts):
    cdp=app.new_browser_cdp_session()
    pics=artwork(app)
    views=[instrumented(app,width=1440,height=900,prefs={'voxora-avatar-data':pics[i],
        'voxora-level-peers':'0','voxora-room-view':'field','voxora-field-hint':'1'}) for i in range(2)]
    a,b=views
    for p in views:
        p.add_init_script(script=observe)
        p.set_default_timeout(18000)
    open_lobby(a,f.origin)
    create(a,'Монтаж звука','Алина')
    join(b,a.url,'Марк')
    for p in views:wait_audio(p,25000)
    if opts.images:
        images=[(opts.images/(name+'.png')).read_bytes() for name in LABELS]
        assert all(data.startswith(b'\x89PNG\r\n') for data in images)
    else:images=[v.screenshot() for v in views]
    voice=program_voice() if opts.program_speech else None
    board=board_in(f.origin,a.context,key,images,voice)
    board.on('pageerror',lambda e:a.faults.append(str(e)[:140]))
    before=time.monotonic()
    a.bring_to_front()
    start(a,720,30,True,opts.codec)
    watch(a)
    watch(b)
    first=round((time.monotonic()-before)*1000)
    source=a.evaluate(capture,'outbound')['player']
    print('tab',source,flush=True)
    assert source['displaySurface']=='browser' and source['audioTracks']==1
    until(b,"async()=>!!(await ("+screen_audio+")()).incoming.length",timeout=18000)
    a.wait_for_timeout(1600)
    new=bool(a.locator('#vnViews').count())
    if new:a.evaluate(OBSERVE)
    out=dict(browser=app.version,updated=new,profile='720p30',codec=opts.codec,
             source=source,viewerReadyMsIncludingControls=first,
             scope='Named local browser tab, original screenshots, WAV speech, broadband timing clicks, loopback TURN TCP, .41. No physical screen or speakers. Timing triples in ms are an estimate from parallel analyser edge, received video marker, video minus audio.',
             sourceHashes=[hashlib.sha256(data).hexdigest() for data in images],steps=[])
    if voice:
        out['scope']+=' Second synthetic voice on the captured tab, peak 0.025 before Opus.'
        out['programAudioSHA256']=hashlib.sha256(voice).hexdigest()
    out['sinkAudio']=b.evaluate((HERE/'read-board.js').read_text(),opts.program_speech)
    clock=board.evaluate('speech=>startBoard(80,speech)',opts.program_speech)
    clock.pop('cue')
    out['sourceAudio']=clock
    normal=Conditions()
    limited=Conditions(delay_ms=76,jitter_ms=24,drop_every=44,rate_kbps=1450,queue_ms=95)
    if opts.stress:limited=Conditions(delay_ms=114,jitter_ms=41,drop_every=16,rate_kbps=750,queue_ms=115)
    modes=[('document',6,normal,False),('scroll',7,normal,True),('limited',7,limited,True),
           ('sustained',10,limited,True),('clear',9,normal,True),('rest',8,normal,False)]
    if opts.quick:modes=modes[:2]
    for name,seconds,policy,motion in modes:
        board.evaluate('v=>moveBoard(v)',motion)
        low=b.evaluate('takeBoard()')['time']
        first_audio=snapshot(a,b)
        row=sample(f,a,b,name,seconds,policy,cdp)
        row['programAudio']=metrics(first_audio,snapshot(a,b))
        markers=b.evaluate('takeBoard()')
        frames=markers['times']
        row.update({'from':low,'to':markers['time'],
          'rvfcSpacingMs':quant([r[0]-l[0] for l,r in zip(frames,frames[1:])]),
          'lineModulationPct':{str(step):quant([max(0,min(row[i],1))*100 for row in markers['pattern']])
                  for i,step in enumerate([1,2,4])}})
        out['steps'].append(row)
        if name=='document':save(b,opts.shots,'tab-video-document')
        if name=='sustained':save(b,opts.shots,'tab-video-limited')
    a.wait_for_timeout(700)
    dst=b.evaluate('stopBoard()')
    src=board.evaluate('cues()')
    out['sync']=check_sync(src,dst,out['steps'])
    out['program']=b.evaluate(screen_audio)
    print(out['sync'],out['program'],flush=True)
    if new:a.evaluate('clearInterval(window.inspectTimer)')
    a.click('#shareScreen')
    for p in views:p.wait_for_selector('#screenStage',state='hidden')
    board.evaluate('stopBoard()')
    board.close()
    wait_audio(b)
    cdp.detach()
    for p in [b,a]:p.click('#leave')
    out['stopped']=True
    out['errors']=[*f.faults,*a.faults,*b.faults]
    return out

if __name__=='__main__':
    arg=argparse.ArgumentParser()
    arg.add_argument('output',type=Path)
    arg.add_argument('--public',type=Path,default=ROOT/'public')
    arg.add_argument('--images',type=Path)
    arg.add_argument('--shots',type=Path)
    arg.add_argument('--codec',choices=['auto','H264','VP8','VP9','AV1'],default='auto')
    arg.add_argument('--stress',action='store_true')
    arg.add_argument('--quick',action='store_true')
    arg.add_argument('--program-speech',action='store_true')
    opts=arg.parse_args()
    with Impaired(public=opts.public) as f,launch() as pair:
        result=run(f,*pair,opts)
    opts.output.write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')
    assert not result['errors'] and result['stopped']
    assert result['program']['incoming'][0]['energy']>0
    assert result['sync']['pairs']>=4
    assert result['steps'][0]['receiver']['height']==720
    if opts.codec!='auto':assert result['steps'][0]['receiver']['codec'].upper()=='VIDEO/'+opts.codec
    for stage in result['steps']:
        assert stage['receiver']['fps']>0
        if opts.program_speech:
            track=stage['programAudio']
            assert track['packets']>0 and track['playing'] and track['trackMatched'],track
        if result['updated']:assert all(v.get('route')=='relay' and audible(v) for v in stage['voice'])

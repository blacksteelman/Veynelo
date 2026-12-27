"""Verify per-viewer selection in a mixed .41 room. Named, local browser
capture. Drop one subscription message, never fabricate received media.
"""
import argparse,json,hashlib
from pathlib import Path
from playwright.sync_api import sync_playwright
from fixture import Fixture
from display_source import browser_tabs,prepare
from stage_clients import save,artwork
from local import open_lobby,create,join,until,wait_audio
from video_clients import instrumented,start,watch
from multiview_clients import source,report,PREVIEW,TWO
from compat_clients import legacy,ORIGINAL
from video_controls import click_action

BUTTON='[data-screen-audience]'
LIST='#vnAudience'
WATCH='#screenStage [data-screen-watch]'
DATA="""async()=>{
 const rows=[];
 for(const pc of window.__qaPeers){
   if(pc.connectionState!=='connected')continue;
   const r=await pc.getStats();
   const tr=pc.getTransceivers();
   const media=(track,kind='inbound')=>[...r.values()].find(s=>s.type===kind+'-rtp'&&s.mid===track?.mid);
   const vid=tr.find(t=>t.receiver.track.kind==='video');
   const [mic,sound]=tr.filter(t=>t.receiver.track.kind==='audio');
   const voice=media(mic),video=media(vid),program=media(sound),tx=media(vid,'outbound');
   const cfg=vid?.sender?.getParameters()?.encodings?.[0];
   rows.push({
      microphone:!!mic?.sender?.track,receivedVoice:voice?.packetsReceived||0,
      sentVoice:media(mic,'outbound')?.packetsSent||0,energy:voice?.totalAudioEnergy||0,
      video:!!vid?.sender?.track,sound:!!sound?.sender?.track,
      frames:video?.framesDecoded||0,videoBytes:video?.bytesReceived||0,soundBytes:program?.bytesReceived||0,
      sentFrames:tx?.framesEncoded||0,videoSent:tx?.bytesSent||0,
      width:video?.frameWidth,height:video?.frameHeight,fps:video?.framesPerSecond,
      maxKbps:cfg?.maxBitrate/1000||null,limitFps:cfg?.maxFramerate,scale:cfg?.scaleResolutionDownBy
   });
 }
 return rows;
}"""
MODES="""()=>Object.fromEntries([...document.querySelectorAll('#vnAudience li')].map(e=>[e.querySelector('b').textContent,e.dataset.status]))"""
BOX="""()=>{
 const viewer=document.querySelector('#vnAudience');
 const header=document.querySelector('#screenStage .screen-heading');
 const nodes=[viewer,...header.querySelectorAll('button,[data-screen-owner]')].filter(el=>el?.getClientRects().length);
 const over=[];
 for(const el of nodes){
   const r=el.getBoundingClientRect();
   if(r.x<-1||r.y<-1||r.right>innerWidth+1||r.bottom>innerHeight+1||el.scrollWidth>el.clientWidth+2&&el.tagName!=='B')over.push(el.tagName+' '+el.textContent.slice(0,20));
 }
 return {w:innerWidth,h:innerHeight,overflow:over,contents:viewer?.scrollWidth-viewer?.clientWidth};
}"""
def snapshot(p):return p.evaluate(DATA)
def view(p):return p.evaluate(MODES)
def entries(p,expected):
    if not p.is_visible(LIST):p.click(BUTTON)
    until(p,'obj=>{const a=('+MODES+')();return Object.keys(obj).every(n=>obj[n]===a[n])}',18000,expected)
    return view(p)
def dismiss(p):
    p.keyboard.press('Escape')
    p.wait_for_selector(LIST,state='detached')
    assert p.eval_on_selector(BUTTON,'b=>document.activeElement===b')
def sum_stats(p):
    rows=snapshot(p)
    return {k:sum(r[k] for r in rows) for k in
      ('frames','videoBytes','soundBytes','receivedVoice','sentVoice','energy')}
def compare(later,earlier):
    return {k:round(v-earlier[k],6) for k,v in later.items()}
def playing(p):
    p.wait_for_selector('#screenStage [data-screen-owner]')
    watch(p)
    until(p,"()=>!!document.querySelector('#screenStage .screen-video-wrap video')?.srcObject")
def run(f,old,group,shots):
    ((a,stage),(b,model),(c,_))=group
    pictures=artwork(a)
    lead,second,observer,guest=pages=[instrumented(app,width=1480,height=900,
            prefs={'voxora-room-view':'field','voxora-avatar-data':pictures[i],
                   'voxora-screen-layout':'focus','voxora-field-hint':'1'}) for i,app in enumerate([a,b,c,c])]
    for page in pages:page.set_default_timeout(22500)
    legacy(guest,f,old)
    drop={'armed':False,'hits':0,'watch':0,'watched':0}
    def interrupt(route):
        r=route.request.post_data_json or {}
        ctrl=r.get('signal',{}).get('screenView',{})
        if drop['watch'] and ctrl.get('mode')=='watch' and ctrl.get('action')=='set':
            drop['watch']-=1
            drop['watched']+=1
            route.abort('failed')
        elif drop['armed'] and ctrl.get('mode')=='off' and ctrl.get('action')=='set':
            drop['armed']=False
            drop['hits']+=1
            route.abort('failed')
        else:route.continue_()
    observer.route(f.origin+'/api/signal',interrupt)
    out={'scope':'17.0.41 unmodified binary, two or three Next seats and one stock client, local TURN, virtual WAV microphones, real captured tabs'}
    try:
        signal=source(lead,stage)
        mesh=source(second,model)
        out['sources']=[x.evaluate('window.ready') for x in (signal,mesh)]
        open_lobby(lead,f.origin)
        create(lead,'Студия • Сведение','Алина')
        join(observer,lead.url,'Роман')
        join(guest,lead.url,'Марк')
        for p in (lead,guest,observer):wait_audio(p,28500)
        assert not guest.evaluate('!!document.querySelector("#vnViews")')
        observer.set_viewport_size(dict(width=320,height=580))
        lead.bring_to_front()
        start(lead,720,30,True)
        observer.wait_for_selector('.v6-stage-heading>.event-line[data-kind=screen].is-visible')
        observer.wait_for_selector('[data-screen-start][aria-description]')
        out['liveNotice']=observer.eval_on_selector('.event-line-text','e=>({overflow:e.scrollWidth-e.clientWidth,visible:e.getBoundingClientRect().width>0})')
        observer.wait_for_selector('.live-field .field-screen')
        assert not observer.locator('.live-field .field-sound').count()
        save(observer,shots,'video-orbit-event-320')
        assert out['liveNotice']['visible'] and out['liveNotice']['overflow']<=1,out['liveNotice']
        observer.set_viewport_size(dict(width=1480,height=900))
        watch(lead)
        watch(guest)
        observer.wait_for_selector('#screenStage.screen-collapsed')
        out['closed']=entries(lead,{'Роман':'off','Марк':'unknown'})
        out['beforeWatch']=snapshot(lead)
        assert sum(x['video'] and x['sound'] for x in out['beforeWatch'])==1,out['beforeWatch']
        assert len(out['beforeWatch'])==2 and sum(x['video'] for x in out['beforeWatch'])==1
        report('Compatibility',out['closed'])
        dismiss(lead)
        out['beforeOpening']=sum_stats(observer)
        assert out['beforeOpening']['videoBytes']==0 and out['beforeOpening']['soundBytes']==0,out['beforeOpening']
        assert 'видит статус плеера' in observer.inner_text('[data-screen-audio-status]')
        save(observer,shots,'video-orbit-before')
        observer.set_viewport_size(dict(width=320,height=580))
        observer.wait_for_timeout(510)
        save(observer,shots,'video-orbit-before-320')
        out['compactNotice']=observer.evaluate('''()=>{
          const line=document.querySelector('.event-line.is-visible .event-line-text');
          const el=document.querySelector('[data-screen-audio-status]');
          return {header:!!document.querySelector('.v6-stage-heading>.event-line'),
              eventOverflow:line?line.scrollWidth-line.clientWidth:null,noticeOverflow:el.scrollWidth-el.clientWidth};
        }''')
        assert out['compactNotice']['header'] and (out['compactNotice']['eventOverflow'] or 0)<=1 and out['compactNotice']['noticeOverflow']<=1,out['compactNotice']
        observer.set_viewport_size(dict(width=1480,height=900))
        drop['watch']=4
        observer.click('[data-screen-start]')
        observer.wait_for_selector('[data-screen-retry]',timeout=22000)
        out['lostWatchRequests']=drop['watched']
        assert drop['watched']==4
        save(observer,shots,'video-retry')
        observer.click('[data-screen-retry]')
        until(observer,"()=>document.querySelector('#screenStage')?.dataset.playback==='live'",26000)
        playing(observer)
        out['opened']=entries(lead,{'Роман':'watch','Марк':'unknown'})
        assert all(x['video'] and x['sound'] for x in snapshot(lead))
        save(lead,shots,'video-audience-mixed')
        out['layout']=[]
        for width,height in [(1480,900),(1024,650),(736,490),(390,720),(320,560)]:
            lead.set_viewport_size(dict(width=width,height=height))
            if not lead.is_visible(LIST):lead.click(BUTTON)
            lead.wait_for_timeout(380)
            check=lead.evaluate(BOX)
            out['layout'].append(check)
            if width==390 or check['overflow']:save(lead,shots,'video-audience-'+str(width))
        lead.set_viewport_size(dict(width=1480,height=900))
        if lead.is_visible(LIST):dismiss(lead)
        lead.wait_for_timeout(1000)
        before=sum_stats(observer)
        lead.wait_for_timeout(2100)
        out['viewerOn']=compare(sum_stats(observer),before)
        assert out['viewerOn']['videoBytes']>0 and out['viewerOn']['soundBytes']>0,out['viewerOn']
        drop['armed']=True
        observer.click(WATCH)
        out['retried']=entries(lead,{'Роман':'off','Марк':'unknown'})
        assert drop['hits']==1
        out['lostInterestSignals']=drop['hits']
        dismiss(lead)
        lead.wait_for_timeout(1500)
        initial=sum_stats(observer),sum_stats(guest)
        lead.wait_for_timeout(2900)
        out['viewerOff']=compare(sum_stats(observer),initial[0])
        out['legacyContinues']=compare(sum_stats(guest),initial[1])
        report('Closed vs .41',out['viewerOff'],out['legacyContinues'])
        assert not out['viewerOff']['videoBytes'] and not out['viewerOff']['soundBytes']
        assert all(out['viewerOff'][k]>0 for k in ['sentVoice','receivedVoice','energy'])
        assert out['legacyContinues']['frames']>0 and out['legacyContinues']['soundBytes']>0
        # Presentation controls must not re-enable a hidden consumer.
        for _ in range(2):
            lead.click('[data-screen-pause]')
            until(lead,"()=>!document.querySelector('[data-screen-pause]').disabled")
        assert sum(x['video'] for x in snapshot(lead))==1
        observer.evaluate("""()=>{
          const fire=s=>document.querySelector('#screenStage '+s).click();
          for(let i=0;i<7;i++){fire('[data-screen-start]');fire('[data-screen-watch]')}
          fire('[data-screen-start]');
        }""")
        out['quick']=entries(lead,{'Роман':'watch'})
        dismiss(lead)
        playing(observer)
        observer.context.set_offline(True)
        try:observer.wait_for_timeout(1250)
        finally:observer.context.set_offline(False)
        wait_audio(observer,30000)
        out['reconnected']=entries(lead,{'Роман':'watch'})
        dismiss(lead)
        playing(observer)
        guest.click('#leave')
        until(lead,'async()=> (await ('+DATA+')()).length===1',26000)
        join(second,lead.url,'Саша')
        for p in (second,observer,lead):
            until(p,'async()=> (await ('+DATA+')()).length===2',30000)
        out['late']=entries(lead,{'Саша':'off','Роман':'watch'})
        assert 'Марк' not in out['late'],out['late']
        dismiss(lead)
        second.bring_to_front()
        start(second,720,30,False)
        until(second,"()=>document.querySelector('[data-screen-owner]')?.textContent==='Твой экран'",22000)
        observer.wait_for_selector('[data-screen-side]')
        observer.click('#screenStage [data-view=grid]')
        until(observer,TWO,28000)
        out['preview']=entries(second,{'Роман':'preview','Алина':'off'})
        out['previewLinks']=snapshot(second)
        active=[x for x in out['previewLinks'] if x['video']]
        assert len(active)==1 and active[0]['maxKbps']<=340 and active[0]['limitFps']<=12 and active[0]['scale']>=2.6,active
        save(second,shots,'video-audience-preview')
        dismiss(second)
        observer.click(PREVIEW)
        until(observer,TWO,30000)
        out['swapped']=entries(second,{'Роман':'watch'})
        dismiss(second)
        out['previewSound']=entries(lead,{'Роман':'preview'})
        out['otherLinks']=snapshot(lead)
        assert not any(x['sound'] for x in out['otherLinks'])
        observer.wait_for_timeout(3100)
        out['previewStats']=snapshot(observer)
        report('Preview',[(r['width'],r['height'],r.get('fps')) for r in out['previewStats'] if r.get('width')])
        assert any(0<x.get('width',0)<=480 for x in out['previewStats'])
        dismiss(lead)
        observer.click('#screenStage [data-view=focus]')
        out['focus']=entries(lead,{'Роман':'off','Саша':'off'})
        assert not any(x['video'] or x['sound'] for x in snapshot(lead))
        dismiss(lead)
        second.click('#shareScreen')
        until(observer,"()=>document.querySelector('[data-screen-owner]')?.textContent==='Алина'")
        playing(observer)
        out['returnToMain']=entries(lead,{'Роман':'watch'})
        dismiss(lead)
        assert sum(v['video'] and v['sound'] for v in snapshot(lead))==1
        lead.click('#shareScreen')
        observer.wait_for_selector('#screenStage',state='hidden')
        assert not lead.is_visible(BUTTON)
        out['faults']=sum([p.faults for p in pages],[])
        assert not out['faults'],out['faults']
        assert all(not x['overflow'] and x['contents']<3 for x in out['layout']),out['layout']
        report('All interest transitions passed')
        return out
    except Exception:
        report('Faults',[(p.faults,view(p)) for p in pages])
        report('Senders',snapshot(lead))
        for i,p in enumerate(pages):save(p,shots,'failed-audience-'+str(i))
        raise

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('out',type=Path)
    parser.add_argument('--baseline',type=Path,required=True)
    parser.add_argument('--shots',type=Path)
    parser.add_argument('--public',type=Path)
    args=parser.parse_args()
    assert hashlib.sha256((args.baseline/'app.js').read_bytes()).hexdigest()==ORIGINAL
    prepare()
    with Fixture(public=args.baseline,turn=False) as old,Fixture(args.public) as f,sync_playwright() as api,browser_tabs(api,'speech') as a,browser_tabs(api,'model') as b,browser_tabs(api,'viewer') as c:
        result=run(f,old,[a,b,c],args.shots)
        args.out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')

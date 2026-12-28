"""First-frame stress. No motion on the captured tab, no viewer action
to solicit fresh video until we have measured local readiness. All HTTP, ICE
and media are confined to a disposable server. --probe is diagnostic only:
when the real player stalls, test selected recovery approaches individually.
"""
import argparse,json,time,statistics
from pathlib import Path
from fixture import Fixture,HERE
from check_suite import digest
from local import open_lobby,create,join,wait_audio,until
from video_clients import instrumented,start,watch,PLAYER_STATE
from tab_startup import STRIP,TRACE
from tab_capture import board_in,launch,LABELS
from tab_audio import program_voice

# Observe constraint requests only. Preserve the actual browser method, its
# receiver and return value. Record no track labels, window titles or IDs.
LIMITS="""()=>{
 if(window.__sampleRates){__sampleRates.length=0;return;}
 window.__sampleRates=[];
 const apply=MediaStreamTrack.prototype.applyConstraints;
 MediaStreamTrack.prototype.applyConstraints=function(...args){
   if(this.kind==='video'&&this.getSettings().displaySurface==='browser')
     __sampleRates.push({min:args[0]?.frameRate?.min??null,max:args[0]?.frameRate?.max??null});
   return Reflect.apply(apply,this,args);
 };
}"""
TRACK="""()=>{
 const v=document.querySelector('#screenStage .screen-video-wrap video');
 const s=v?.srcObject;
 const t=s?.getVideoTracks()[0];
 const audio=s?.getAudioTracks()[0];
 const stats=t?.stats;
 return {muted:audio?.muted,elements:s?.getTracks().length,program:audio?.readyState,
    total:stats?.totalFrames,delivered:stats?.deliveredFrames,discarded:stats?.discardedFrames};
}"""
PROBE="""async method=>{
 const video=document.querySelector('#screenStage .screen-video-wrap video');
 const stream=video.srcObject;
 const t=stream.getVideoTracks()[0];
 const limits=t.getConstraints();
 let clean;
 switch(method){
 case 'grab':
   if(!window.ImageCapture)return 'unavailable';
   (new ImageCapture(t)).grabFrame().then(frame=>frame.close()).catch(()=>{});
   break;
 case 'consumer':
   const v=document.createElement('video');
   v.muted=true;v.playsInline=true;v.srcObject=new MediaStream([t]);void v.play().catch(()=>{});
   clean=()=>{v.pause();v.srcObject=null;};
   break;
 case 'constraints':await t.applyConstraints(limits);break;
 case 'min':
   await t.applyConstraints({...limits,frameRate:{...limits.frameRate,min:1}});
   clean=()=>t.applyConstraints(limits);
   break;
 case 'attach':
   video.srcObject=new MediaStream([t]);
   video.play().catch(()=>{});
   clean=()=>{video.srcObject=stream;video.play().catch(()=>{});};
   break;
 case 'none':break;
 default:throw Error('unknown probe');
 }
 await new Promise(r=>setTimeout(r,1250));
 const result={playing:!!video.videoWidth,ready:video.readyState};
 await clean?.();
 return result;
}"""
READY="""()=>{const v=document.querySelector('#screenStage .screen-video-wrap video');
 return v?.videoWidth>0&&!v.paused&&v.readyState>=2}"""

def trial(f,engine,key,args,ids,save):
    data=[(HERE/'qa/fixtures/tab'/(name+'.png')).read_bytes() for name in LABELS]
    people=[instrumented(engine,width=1440,height=900,prefs={'voxora-room-view':'field',
            'voxora-level-peers':'0','voxora-field-hint':'1'}) for _ in range(2 if args.viewer else 1)]
    a=people[0]
    open_lobby(a,f.origin)
    create(a,'Статичная вкладка','Мила')
    if args.viewer:
        b=people[1]
        join(b,a.url,'Алексей')
        for p in people:wait_audio(p,20000)
    for i in ids:
        board=board_in(f.origin,a.context,key,data,program_voice())
        a.bring_to_front()
        a.evaluate(TRACE)
        a.evaluate(LIMITS)
        delay=args.delay[(i-1)%len(args.delay)]
        def hold(route):
            # Delay the local server call, without editing the response.
            time.sleep(delay/1000)
            route.continue_()
        if delay:a.route('**/api/screen',hold,times=1)
        then=time.monotonic()
        start(a,720,30,not args.silent,args.codec)
        a.wait_for_selector('#screenStage:visible',timeout=16000)
        btn=a.locator('#screenStage.screen-collapsed [data-screen-start]:visible').first
        if btn.is_visible():btn.click()
        if args.reattach:
            until(a,READY,timeout=5500)
            a.locator('#screenStage [data-screen-watch]:visible').first.click()
            btn.wait_for()
            a.wait_for_timeout(args.reattach)
            btn.click()
        stage=time.monotonic()
        row=dict(trial=i,delayRequestMs=delay,stageMs=round((stage-then)*1000))
        try:until(a,READY,timeout=args.timeout)
        except AssertionError:
            row['timeout']=dict(state=a.evaluate(PLAYER_STATE),track=a.evaluate(TRACK),actions=a.evaluate('__watchLog'))
            if args.probe:
                row['probes']={}
                for probe in args.probe:
                    if a.evaluate(READY):break
                    try:result=a.evaluate(PROBE,probe)
                    except Exception as exc:result={'error':type(exc).__name__}
                    row['probes'][probe]=dict(result=result,pixels=a.evaluate(STRIP),track=a.evaluate(TRACK))
            if args.viewer:
                try:watch(b)
                except Exception:row['viewerError']=b.evaluate(PLAYER_STATE)
                row['afterViewer']=[p.evaluate(STRIP) for p in people]
            if args.probe and not a.evaluate(READY):
                board.evaluate('()=>startBoard(2,false)')
                a.wait_for_timeout(1100)
                row['afterMotion']=a.evaluate(STRIP)
        row['elapsedMs']=round((time.monotonic()-stage)*1000)
        row['local']=a.evaluate(STRIP)
        if args.viewer and not row.get('timeout'):
            watch(b)
            row['remote']=b.evaluate(STRIP)
            row['viewerMs']=round((time.monotonic()-then)*1000)
        row['limits']=a.evaluate('__sampleRates')
        if any(item['min']==1 for item in row['limits']):
            until(a,"()=>__sampleRates.at(-1).min===null",timeout=2600)
            row['limits']=a.evaluate('__sampleRates')
            row['reset']=a.evaluate("()=>document.querySelector('#screenStage .screen-video-wrap video').srcObject?.getVideoTracks()[0]?.getConstraints()?.frameRate?.min??null")
            assert row['reset'] is None and sum(item['min']==1 for item in row['limits'])<=(2 if args.reattach else 1)
        a.click('#shareScreen')
        for p in people:
            p.wait_for_selector('#screenStage',state='hidden')
            assert not p.faults,p.faults
        board.close()
        row['ok']='timeout' not in row and all(px and px['contrast']>35 and px['number']==0
             for px in ([row['local'],row.get('remote')] if args.viewer else [row['local']]))
        print(i,delay,row['stageMs'],row['elapsedMs'],row.get('viewerMs',''),
             'OK' if row['ok'] else row.get('probes','timeout/pixels'),flush=True)
        save(row)
    for p in reversed(people):p.click('#leave')

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('--public',type=Path,default=HERE/'public')
    parser.add_argument('--delay',type=int,nargs='+',default=[0,125,600,1500])
    parser.add_argument('--rounds',type=int,default=16)
    parser.add_argument('--batch',type=int,default=4,help='Starts per browser and session')
    parser.add_argument('--timeout',type=int,default=3600)
    parser.add_argument('--codec',default='auto')
    parser.add_argument('--silent',action='store_true')
    parser.add_argument('--reattach',type=int,default=0)
    parser.add_argument('--viewer',action='store_true')
    parser.add_argument('--probe',nargs='+',choices='none consumer grab min attach constraints'.split())
    args=parser.parse_args()
    if not __debug__ or args.out.exists() or not (1<=args.batch<=128 and 1<=args.rounds<=512):
        parser.error('Use a fresh output file, supported sizes and enabled checks')
    report=dict(shell=digest(args.public/'sw.js'),requested=args.rounds,batch=args.batch,
       program=not args.silent,viewer=args.viewer,codec=args.codec,probe=args.probe,
       timeoutMs=args.timeout,delays=args.delay,reattachMs=args.reattach,starts=[])
    def save(row):
        report['starts'].append(row)
        report['passed']=sum(x['ok'] for x in report['starts'])
        args.out.write_text(json.dumps(report,indent=2)+'\n')
    for offset in range(0,args.rounds,args.batch):
        with Fixture(args.public) as f,launch() as (engine,key):
            report.update(chromium=engine.version,server=digest(f.server),turn=digest(f.bin))
            trial(f,engine,key,args,range(offset+1,min(args.rounds,offset+args.batch)+1),save)
    print('PASS',report['passed'],'/',args.rounds,flush=True)
    assert report['passed']==args.rounds
if __name__=='__main__':main()

"""Start and stop an actual named Chromium tab repeatedly on the .41 host.

No target outside the fixture, no synthetic frame counters and no fault
retries. A static first frame must work before we animate the QA strip.
"""
import argparse,json,time
from pathlib import Path
from fixture import Fixture,HERE
from local import open_lobby,create,join,wait_audio,until
from video_clients import instrumented,start,watch,PLAYER_STATE
from tab_capture import board_in,launch,LABELS
from tab_audio import program_voice,metrics,snapshot
from check_suite import digest

# Inspect the actual pixels of the timing strip at the top of the captured
# QA tab only. A nonempty width or a running player clock alone is insufficient.
STRIP="""()=>{
 const v=document.querySelector('#screenStage .screen-video-wrap video')||document.querySelector('#screenStage video');
 if(!(v?.videoWidth>0&&v.readyState>=2))return null;
 const c=document.createElement('canvas');c.width=1280;c.height=1;
 const x=c.getContext('2d');
 x.drawImage(v,0,v.videoHeight*.024,v.videoWidth,Math.max(1,v.videoHeight*.008),0,0,1280,1);
 const bytes=x.getImageData(0,0,1280,1).data;
 const red=i=>bytes[i*4];
 let contrast=0,number=0;
 for(let i=0;i<8;i++)if(red(36*i+18)>125)number|=1<<i;
 for(let i=1144;i<1272;i+=8)contrast+=red(i+2)-red(i+6);
 c.height=c.width=0;
 return {number,contrast:Math.round(contrast/16)};
}"""

# Record which control actually received a click. These events and
# numerical playback state contain no source title, URLs or identifiers.
TRACE="""()=>{
 if(window.__watchLog){window.__watchLog.length=0;return}
 window.__watchLog=[];
 document.addEventListener('click',e=>{
  const ctrl=e.target.closest('#screenStage [data-screen-watch], #screenStage [data-screen-start]');
  if(!ctrl)return;
  const slot=document.querySelector('#screenStage');
  __watchLog.push({action:ctrl.hasAttribute('data-screen-watch')?'toggle':'start',
   collapsed:slot.classList.contains('screen-collapsed'),stream:!!slot.querySelector('video')?.srcObject});
 },true);
}"""

def static_trials(host,engine,selection,count,save):
    members=[instrumented(engine,prefs={'voxora-room-view':'field','voxora-level-peers':'0',
      'voxora-field-hint':'1'}) for _ in range(2)]
    sender,viewer=members
    for p in members:p.set_default_timeout(24000)
    open_lobby(sender,host.origin)
    create(sender,'Проверка эфира','Лика')
    join(viewer,sender.url,'Кирилл')
    for p in members:wait_audio(p,26000)
    board=board_in(host.origin,sender.context,selection,
          [(HERE/'qa/fixtures/tab'/(name+'.png')).read_bytes() for name in LABELS],program_voice())
    for n in range(count):
        for p in members:p.evaluate(TRACE)
        sender.bring_to_front()
        before=time.monotonic()
        start(sender,720,30,True)
        try:watch(sender)
        except Exception:
            save(dict(index=n+1,failure='sender',watch=sender.evaluate('__watchLog'),state=sender.evaluate(PLAYER_STATE),strip=sender.evaluate(STRIP)))
            raise
        preview=round((time.monotonic()-before)*1000)
        try:watch(viewer)
        except Exception:
            save(dict(index=n+1,failure='viewer',watch=viewer.evaluate('__watchLog'),state=viewer.evaluate(PLAYER_STATE),strip=viewer.evaluate(STRIP)))
            raise
        ready=round((time.monotonic()-before)*1000)
        state=[p.evaluate(PLAYER_STATE) for p in members]
        assert state[0]['source']=='browser' and all(x['live']=='live' and x['width'] and not x['paused'] for x in state)
        assert state[1]['links'][0]['decoded']>0
        static=[p.evaluate(STRIP) for p in members]
        assert all(x and not x['number'] and x['contrast']>35 for x in static),static
        board.evaluate('()=>startBoard(4,true)')
        sender.wait_for_timeout(550)
        start_sound=snapshot(sender,viewer)
        viewer.wait_for_timeout(2370)
        sound=metrics(start_sound,snapshot(sender,viewer))
        assert sound['trackMatched'] and sound['playing'] and sound['packets']>0 and sound['energy']>0,sound
        for p in members:until(p,'()=>('+STRIP+')()?.number>=1',timeout=6000)
        moving=[p.evaluate(STRIP) for p in members]
        assert all(1<=x['number']<=4 for x in moving),moving
        sender.click('#shareScreen')
        for p in members:
            p.wait_for_selector('#screenStage',state='hidden')
            wait_audio(p,6000)
            assert not p.faults,p.faults
        board.evaluate('stopBoard()')
        # A fresh static document prevents a previous animation from helping
        # a subsequent first frame. Keep the two live clients connected.
        board.close()
        print(n,preview,ready,sound['packets'],flush=True)
        save(dict(index=n+1,static=static,moving=moving,previewMs=preview,viewerMs=ready,state=state,
            watch=[p.evaluate('__watchLog') for p in members],
            audioPackets=sound['packets'],audioEnergy=sound['energy'],stopped=True))
        if n+1<count:
            board=board_in(host.origin,sender.context,selection,
              [(HERE/'qa/fixtures/tab'/(name+'.png')).read_bytes() for name in LABELS],program_voice())
    for p in reversed(members):p.click('#leave')

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('out',type=Path)
    parser.add_argument('--public',type=Path,default=HERE/'public')
    parser.add_argument('--rounds',type=int,choices=range(1,21),default=6)
    parser.add_argument('--fresh',action='store_true',help='Reset host, Chromium and profiles between captures')
    args=parser.parse_args()
    if not __debug__ or args.out.exists():parser.error('Use a fresh output file and enable checks')
    report=dict(shell=digest(args.public/'sw.js'),requested=args.rounds,starts=[],fresh=args.fresh)
    def record(row):
        report['starts'].append(row)
        args.out.write_text(json.dumps(report,indent=2)+'\n')
    for run in range(args.rounds if args.fresh else 1):
        with Fixture(args.public) as f,launch() as (engine,key):
            report.update(chromium=engine.version,server=digest(f.server),turn=digest(f.bin))
            static_trials(f,engine,key,1 if args.fresh else args.rounds,
                lambda record_data:record(dict(record_data,index=len(report['starts'])+1)))
    assert len(report['starts'])==args.rounds and not any('failure' in row for row in report['starts'])

if __name__=='__main__':main()

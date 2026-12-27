"""Two media peers, local WebM upload and real Rust room commands, no external player."""
from pathlib import Path
import argparse,json,subprocess,statistics,time
from urllib.parse import urlsplit
from fixture import Fixture
from local import browser,open_lobby,create,join,until,wait_audio,switch
from stage_clients import artist,artwork,save

# Count only video Blobs actually created and released by the browser. All
# media delivery, HTTP and room events remain on the unmodified local server.
inspect="""()=>{
    const make=URL.createObjectURL.bind(URL),remove=URL.revokeObjectURL.bind(URL);
    const media=new Set();
    window.__videoBlobs=()=>media.size;
    URL.createObjectURL=blob=>{
       const url=make(blob);if(blob.type?.startsWith('video/'))media.add(url);
       return url;
    };
    URL.revokeObjectURL=url=>{media.delete(url);remove(url);};
}"""
playing="""()=>{const v=document.querySelector('.watch-stage video');
    return v&&!v.paused&&v.currentTime>0&&v.readyState>=2&&v.seekable.length>0}"""
def sample(p):
    return p.locator('.watch-stage video').evaluate("""v=>({
      t:v.currentTime,now:performance.timeOrigin+performance.now(),rate:v.playbackRate,paused:v.paused,
      frames:v.getVideoPlaybackQuality().totalVideoFrames,drops:v.getVideoPlaybackQuality().droppedVideoFrames,
      blobs:window.__videoBlobs(),
    })""")

def at(p,t):
    until(p,"t=>{const v=document.querySelector('.watch-stage video');return v?.paused&&!v.seeking&&Math.abs(v.currentTime-t)<.095}",arg=t)

def drift(a,b):
    x,y=sample(a),sample(b)
    assert not x['paused'] and not y['paused']
    return round(abs((x['t']-y['t'])*1000+(y['now']-x['now'])*x['rate']),2)

def run(f,b,shots):
    clip=f.home/'Проверка.webm'
    subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','testsrc2=size=480x270:rate=24','-t','48','-an',
        '-c:v','libvpx','-b:v','420k','-threads','3','-deadline','realtime','-g','24','-cpu-used','7',str(clip)],check=True)
    pictures=artwork(b)
    a=artist(b,pictures,0)
    z=artist(b,pictures,1)
    out={'source':'ffmpeg testsrc2, 480×270, VP8 24 fps, no audio','uploadBytes':clip.stat().st_size}
    posts=[[],[]]
    def watch_requests(p,i):
        def visit(r):
            path=urlsplit(r.url).path
            if path=='/api/room/watch' and r.method=='POST':
                body=r.post_data_json
                posts[i].append('stop' if body.get('stop') else 'start' if body.get('url') else 'play' if body.get('playing') else 'pause')
        p.on('request',visit)
    for i,p in enumerate((a,z)):
        watch_requests(p,i)
        p.set_default_timeout(14000)
    open_lobby(a,f.origin)
    a.evaluate(inspect)
    create(a,'Кинозал','Алёна')
    a.click('#watchTogetherButton')
    a.fill('#vnWatchURL','https://outside.example/clip.mp4')
    a.click('.watch-start [type=submit]')
    a.wait_for_selector('.watch-start [role=alert]:visible')
    assert posts[0]==[]
    a.fill('#vnWatchURL','')
    a.set_input_files('.watch-start [type=file]',clip)
    save(a,shots,'32-watch-start')
    a.click('.watch-start [type=submit]')
    until(a,playing,16000)
    assert sample(a)['blobs']==1
    a.eval_on_selector('.watch-stage video','v=>{v.pause();v.currentTime=6.5;}')
    at(a,6.5)
    until(a,"()=>document.querySelector('.watch-together [data-watch-by]').innerText.length>0")
    a.wait_for_timeout(650)
    z.add_init_script(script='('+inspect+')()')
    join(z,a.url,'Марк')
    wait_audio(a);wait_audio(z)
    at(z,6.5)
    out['lateJoinSeconds']=sample(z)['t']
    z.eval_on_selector('.watch-stage video','v=>v.currentTime=14.5')
    at(a,14.5)
    at(z,14.5)
    out['remoteSeekTo']=sample(a)['t']
    save(a,shots,'33-watch-video')
    z.eval_on_selector('.watch-stage video','v=>v.play()')
    for p in (a,z):until(p,playing)
    a.eval_on_selector('.watch-stage video','v=>window.__playerIdentity=v')
    diffs=[]
    for i in range(16):
        if i==3:a.click('[data-watch-min]')
        if i==5:a.click('#chatToggle')
        if i==7:a.click('[data-watch-min]')
        if i==9:switch(a,'Список')
        if i==11:switch(a,'Плитки')
        a.wait_for_timeout(224)
        diffs.append(drift(a,z))
    assert a.evaluate("__playerIdentity===document.querySelector('.watch-stage video')")
    assert max(diffs)<550 and statistics.median(diffs)<130,diffs
    out.update(playheadSkewMs=diffs,medianMs=round(statistics.median(diffs),2),
        highestMs=max(diffs),keptSamePlayer=True,players=[{k:v for k,v in sample(p).items() if k!='now'} for p in [a,z]])
    a.eval_on_selector('.watch-stage video','v=>v.pause()')
    until(z,"()=>document.querySelector('.watch-stage video').paused")
    assert abs(sample(a)['t']-sample(z)['t'])<.16
    # No play/pause feedback storm across two browsers.
    assert len(posts[0])<=4 and len(posts[1])<=3,posts
    z.click('[data-watch-stop]')
    for p in [z,a]:
        p.wait_for_selector('.watch-together',state='detached')
        until(p,'()=>__videoBlobs()===0')
    if not a.locator('#chatComposer').is_visible():a.click('#chatToggle')
    a.set_input_files('#chatForm input[type=file]',clip)
    a.wait_for_selector('#chatAttachments .is-ready, #chatAttachments [data-state=ready], #chatAttachments .attach-ready',timeout=8000)
    a.click('#chatForm button[type=submit]')
    a.click('[data-watch-clip]')
    for p in (a,z):until(p,playing)
    a.click('[data-watch-stop]')
    for p in (a,z):until(p,'()=>__videoBlobs()===0')
    assert not a.faults and not z.faults,(a.faults,z.faults)
    out.update(roomRequests=posts,watchFromChat=True,videoBlobsAfterStop=0,externalRejectedBeforePost=True)
    return out
if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('out',type=Path)
    ap.add_argument('--shots',type=Path)
    args=ap.parse_args()
    with Fixture() as f,browser() as b:
        result=run(f,b,args.shots)
        print(result)
        args.out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')

"""Measure actual WebAudio buffers and GL draw calls in the browser.
No physical headphone or Windows driver is simulated or claimed.
"""
import argparse,json
from pathlib import Path
from fixture import Fixture
from local import browser,open_lobby,create,join,wait_audio,until
from stage_clients import artwork,save
from device_clients import picker
from preferences_clients import pref
from video_clients import instrumented

# Observe actual method arguments and delegate to unmodified implementations.
observe="""()=>{
 const owned=el=>el?.closest?.('.vn-stereo');
 const log=window.__check={buffers:[],draws:0,lost:0,routes:[]};
 const gl=window.WebGL2RenderingContext?.prototype;
 if(gl){
   const draw=gl.drawElements;
   gl.drawElements=function(...args){
      if(owned(this.canvas))log.draws++;
      return draw.apply(this,args);
   };
 }
 const B=AudioBufferSourceNode.prototype,start=B.start;
 B.start=function(...args){
   const v=this.buffer;
   if(document.querySelector('.vn-stereo')&&v?.numberOfChannels===2&&Math.abs(v.duration-.54)<.003){
     const energy=n=>Number(v.getChannelData(n).reduce((a,x)=>a+x*x,0).toFixed(4));
     log.buffers.push([v.sampleRate,v.length,energy(0),energy(1)]);
     window.__testContext=this.context;
   }
   return start.apply(this,args);
 };
 const M=HTMLMediaElement.prototype,play=M.play;
 M.play=function(...args){
   if(document.querySelector('.vn-stereo')&&this.tagName==='AUDIO'&&this.srcObject){
     log.routes.push((this.sinkId||'default')===(localStorage.getItem('voxora-direct-output')||'default'));
     window.__testSink=this;
   }
   return play.apply(this,args);
 };
}"""
GEOMETRY="""()=>{
 const box=document.querySelector('.vn-stereo');
 const errors=[];
 for(const el of box.querySelectorAll('button, h2, [data-stereo-state], .vn-output-label')){
   const r=el.getBoundingClientRect();
   if(!r.width)continue;
   const root=box.getBoundingClientRect();
   if(r.left<root.left-1||r.right>root.right+1||el.scrollWidth-el.clientWidth>2)
     errors.push(el.getAttribute('data-direction')||el.tagName);
 }
 return {width:innerWidth,height:innerHeight,errors,excess:box.scrollWidth-box.clientWidth,
    scroll:box.scrollHeight-box.clientHeight};
}"""
def info(*msg):print(*msg,flush=True)
def open_stereo(p,trigger='#vnHeadset',engine='webgl'):
    p.click(trigger)
    p.wait_for_selector('.vn-lab[data-engine="'+engine+'"]',timeout=9500)
    if engine=='webgl':
        until(p,'()=>__check.draws>0')
        p.evaluate("""()=>{
          const c=document.querySelector('.vn-stereo canvas');
          const gl=c.getContext('webgl2');window.__checkGL=gl;
          c.addEventListener('webglcontextlost',()=>__check.lost++);
        }""")
    p.wait_for_timeout(360)
def close(p):
    p.keyboard.press('Escape')
    p.wait_for_selector('.vn-stereo',state='detached')
    until(p,"()=>!window.__checkGL||__checkGL.isContextLost()")
def tone(p,direction,where=None):
    p.click('.vn-lr [data-direction="'+str(direction)+'"]')
    p.wait_for_selector('.vn-lr .is-playing',timeout=3300)
    if where:save(p,where,'stereo-'+('left' if direction==-1 else 'right'),115)
    until(p,"()=>window.__testContext?.state==='closed'&&!__testSink.srcObject",6000)
    assert not p.is_visible('[data-stereo-state].is-error')
def run(f,b,where):
    art=artwork(b)
    p,q=[instrumented(b,prefs={'voxora-avatar-data':art[i],'voxora-performance-mode':'full','voxora-field-hint':'1'}) for i in range(2)]
    p.add_init_script(script="("+observe+")()")
    p.set_default_timeout(18000)
    urls=[]
    p.on('request',lambda req:urls.append(req.url.split('/')[-1]) if req.url.endswith(('headset.glb','headset.js')) else None)
    out={'facts':'Local 17.0.41, Chromium WebGL and WebAudio, virtual I/O, real second WebRTC client; no physical driver test.'}
    try:
        open_lobby(p,f.origin)
        out['beforeOpenModelFetches']=len(urls)
        assert not urls
        open_stereo(p)
        save(p,where,'stereo')
        calls=lambda:p.evaluate('__check.draws')
        before=calls()
        p.wait_for_timeout(860)
        out['drawsDuring860msIdle']=calls()-before
        assert out['drawsDuring860msIdle']==0,out
        box=p.locator('.vn-stereo canvas').bounding_box()
        p.mouse.move(box['x']+78,box['y']+61);p.mouse.down()
        p.mouse.move(box['x']+304,box['y']+92,steps=11);p.mouse.up()
        until(p,'v=>__check.draws>v',arg=before)
        p.wait_for_timeout(215)
        out['drawsDuringInteraction']=calls()-before
        await_key=calls()
        p.press('.vn-stereo canvas','Home')
        until(p,'v=>__check.draws>v',arg=await_key)
        tone(p,-1,where)
        tone(p,1,where)
        info('PCM',p.evaluate('__check.buffers'))
        out['layouts']=[]
        for w,h in [(1920,1080),(2560,1440),(3840,2160),(1340,780),(980,710),(768,610),(720,400),(675,549),(674,690),(390,736),(320,550),(1440,900)]:
            p.set_viewport_size(dict(width=w,height=h))
            p.wait_for_timeout(260)
            item=p.evaluate(GEOMETRY)
            out['layouts'].append(item)
            if w in (390,720,320) or item['errors'] or item['excess']>2:save(p,where,'stereo-'+str(w))
        close(p)
        assert p.evaluate("document.activeElement.id==='vnHeadset'")
        out['webglResourcesLostOnClose']=p.evaluate('__checkGL.isContextLost()')
        p.click('#lobbySettings')
        pref(p,'audio')
        open_stereo(p,'#checkStereo')
        # Close during the tone. Expect tracks and context to be retired.
        p.click('.vn-lr [data-direction="1"]')
        p.wait_for_selector('.is-playing')
        close(p)
        until(p,"()=>__testContext.state==='closed'&&!__testSink.srcObject")
        p.wait_for_selector('#checkStereo:focus')
        p.click('#closeModal')
        info('Released on Escape')
        before=len(urls)
        p.emulate_media(reduced_motion='reduce')
        open_stereo(p,engine='poster')
        save(p,where,'stereo-reduced')
        tone(p,-1);close(p)
        p.emulate_media(reduced_motion='no-preference')
        out['reducedFetches']=len(urls)-before
        assert not out['reducedFetches']
        info('Static fallback')
        # Corrupt only the optional local fixture. The UI must reject the model
        # and keep its controls, never interpret or draw the modified payload.
        attempted=[]
        def substitute(route):
            attempted.append(1)
            route.fulfill(status=200,content_type='model/gltf-binary',body=b'invalid fixture')
        p.route('**/next/headset.glb',substitute)
        before=calls()
        open_stereo(p,engine='poster')
        assert attempted and calls()==before
        p.unroute('**/next/headset.glb',substitute)
        out['modelRejected']=not p.is_visible('.vn-stereo canvas')
        assert out['modelRejected']
        close(p)
        prior=p.evaluate('__check')
        p.evaluate("localStorage.setItem('voxora-performance-mode','eco')")
        p.reload()
        p.wait_for_selector('#vnHeadset')
        before=len(urls)
        open_stereo(p,engine='poster')
        out['ecoFetches']=len(urls)-before
        assert not out['ecoFetches']
        close(p)
        p.evaluate("localStorage.setItem('voxora-performance-mode','full')")
        p.reload()
        p.wait_for_selector('#vnHeadset')
        info('SRI and eco fallback')
        create(p,'Стерео','Алина')
        join(q,p.url,'Марк')
        wait_audio(p,32000)
        wait_audio(q,32000)
        group=picker(p,'output')
        group.locator('[data-option="1"]').click()
        group.wait_for(state='detached')
        until(p,"()=>!!localStorage.getItem('voxora-direct-output')")
        group=picker(p,'output')
        open_stereo(p,'[data-stereo-menu]')
        state=lambda:p.evaluate("""async()=> (await __voxoraDebug.voiceStats())
          .filter(v=>v.state==='connected').map(v=>[v.sent,v.received])""")
        initial=state()
        assert len(initial)==1
        tone(p,1)
        now=state()
        out['concurrentAudio']=[initial[0],now[0]]
        assert min([b-a for a,b in zip(*out['concurrentAudio'])])>0
        close(p)
        out['observation']=p.evaluate('__check')
        for key in prior:out['observation'][key]=prior[key]+out['observation'][key]
        routes=out['observation']['routes']
        assert len(routes)==5 and all(routes),routes
        buffers=out['observation']['buffers']
        assert len(buffers)==5 and buffers[0][2]>0 and buffers[0][3]==0 and buffers[1][2]==0 and buffers[1][3]>0
        out['errors']=p.faults+q.faults
        assert not out['errors'],out['errors']
        invalid=[row for row in out['layouts'] if row['errors'] or row['excess']>2 or row['scroll']>2]
        assert not invalid,invalid
        info(out['observation'])
        return out
    except Exception:
        info('Faults',p.faults[:3],urls)
        save(p,where,'failed-stereo')
        raise
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('out',type=Path)
    parser.add_argument('--shots',type=Path)
    a=parser.parse_args()
    with Fixture() as f,browser() as b:
        result=run(f,b,a.shots)
        a.out.write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')

"""Actual visibility changes between Chromium tabs on a private Xvfb.

VEYNELO_PRIVATE_X=1 xvfb-run -a -s '-screen 0 1920x1200x24 -nolisten tcp' \
 python3 qa/window_visibility.py result.json --baseline path/to/original/public

Uses Playwright with background throttling allowed and real tab switches.
No writable system settings and no global key hooks. Not a WebView2/tray test.
"""
import argparse
import json
import os
import subprocess
import tempfile
from contextlib import contextmanager
from playwright.sync_api import sync_playwright,Error as PlaywrightError
import psutil
from pathlib import Path
from benchmark import period
from fixture import Fixture,HERE
from local import CHROMIUM,make_speech,client,open_lobby,until,create,join,wait_audio
from voice_checks import observe,audible
from voice_clients import capture,listen
from video_clients import instrumented
from run_performance import fingerprint

@contextmanager
def actual_window(pw,speech=False,x=4):
    # Playwright normally emulates focus on each page. With no_defaults=True
    # only the default context observes a real tab's visibility. Give each
    # independent participant its own fresh browser and default context.
    if not os.getenv('DISPLAY') or not os.getenv('XAUTHORITY') or os.getenv('VEYNELO_PRIVATE_X')!='1':
        raise RuntimeError('Launch under a private Xvfb display')
    with tempfile.TemporaryDirectory(prefix='vey-window-') as folder:
        home=Path(folder)
        profile=home/'profile'
        command=[CHROMIUM,'--user-data-dir='+str(profile),'--remote-debugging-port=0',
            '--remote-debugging-address=127.0.0.1','--no-first-run','--disable-background-networking',
            '--disable-component-update','--window-size=1400,940',f'--window-position={x},8','--lang=ru-RU',
            '--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',
            '--autoplay-policy=no-user-gesture-required']
        if speech:
            make_speech(home/'voice.wav')
            command+=['--use-file-for-fake-audio-capture='+str(home/'voice.wav')]
        worker=subprocess.Popen([*command,'about:blank'],stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        try:
            marker=profile/'DevToolsActivePort'
            for _ in range(90):
                if marker.exists() or worker.poll() is not None:break
                try:worker.wait(.1)
                except subprocess.TimeoutExpired:pass
            port=int(marker.read_text().splitlines()[0])
            assert 0<port<65536 and worker.poll() is None
            b=pw.chromium.connect_over_cdp(f'http://127.0.0.1:{port}',no_defaults=True,is_local=True)
            try:yield b
            finally:
                # Wait for the isolated profile's final writes before deleting
                # that profile. A CDP disconnect alone leaves the process live.
                try:
                    children=psutil.Process(worker.pid).children(recursive=True)
                except psutil.NoSuchProcess:
                    children=[]
                try:
                    session=b.new_browser_cdp_session()
                    session.send('Browser.close')
                except PlaywrightError:
                    pass
                b.close()
                try:worker.wait(6)
                except subprocess.TimeoutExpired:pass
                if children:psutil.wait_procs(children,timeout=1.5)
        finally:
            if worker.poll() is None:
                worker.terminate()
                try:worker.wait(6)
                except subprocess.TimeoutExpired:
                    worker.kill()
                    worker.wait()

WATCH=r"""()=>{
  const rec={dom:0,meters:0,requests:0};
  const dom=new MutationObserver(list=>rec.dom+=list.length);
  dom.observe(document.body,{attributes:true,childList:true,characterData:true,subtree:true});
  const meters=new MutationObserver(list=>rec.meters+=list.length);
  for(const el of document.querySelectorAll('.vn-orbit-level,.vn-orbit-halo,.vn-beams path,#vnDockMeter i'))
    meters.observe(el,{attributes:true,attributeFilter:['style','d']});
  const requests=new PerformanceObserver(list=>rec.requests+=list.getEntries().length);
  requests.observe({entryTypes:['resource']});
  const state=()=>{
    const d=document.documentElement.dataset;
    const c=document.querySelector('.vn-dial-fx');
    return {visibility:document.visibilityState,background:d.background,focus:document.hasFocus(),
      animations:document.getAnimations().filter(x=>x.playState==='running').length,
      dialPixels:c?c.width*c.height:null};
  };
  const initial=state();
  window.stopWatchingWindow=()=>{
    dom.disconnect();meters.disconnect();requests.disconnect();
    return {...rec,start:initial,end:state()};
  };
}"""

def switch(p,other=None):
    (other if other else p).bring_to_front()
    until(p,'hidden=>document.hidden===hidden',arg=bool(other))
    p.wait_for_timeout(580)

def measure(b,p,fx,seconds,hidden):
    c=p.context.new_cdp_session(p)
    d=b.new_browser_cdp_session()
    c.send('Performance.enable')
    p.evaluate(WATCH)
    stats=period(p,c,d,psutil.Process(fx.host.pid),seconds)
    stats.update(p.evaluate("stopWatchingWindow()"))
    c.detach()
    d.detach()
    for end in ('start','end'):
        assert stats[end]['visibility']==('hidden' if hidden else 'visible')
    assert stats['cpu']>=0
    return stats

def idle(root,seconds):
    with Fixture(public=root,turn=False) as fx,sync_playwright() as pw,actual_window(pw) as b:
        a=client(b,prefs={'voxora-room-view':'field'},existing_context=b.contexts[0])
        a.bring_to_front()
        open_lobby(a,fx.origin)
        other=a.context.new_page()
        switch(a)
        a.wait_for_timeout(17_000)
        result={'chromium':b.version,'visible':measure(b,a,fx,seconds,False)}
        switch(a,other)
        result['hidden']=measure(b,a,fx,seconds,True)
        switch(a)
        a.click('#lobbySettings')
        a.wait_for_selector('#closeModal')
        a.click('#closeModal')
        assert not a.faults
        result['resumed']=True
        return result

def voice(root):
    with Fixture(public=root) as fx,sync_playwright() as pw,actual_window(pw,True) as b,actual_window(pw,True,480) as k:
        a=instrumented(b,prefs={'voxora-room-view':'field'},existing_context=b.contexts[0])
        z=instrumented(k,prefs={'voxora-room-view':'field'},existing_context=k.contexts[0])
        for p in (a,z):p.add_init_script(script=observe)
        a.bring_to_front()
        open_lobby(a,fx.origin)
        switch(a)
        create(a,'Звук','Алина')
        z.bring_to_front()
        join(z,a.url,'Егор')
        for p in (a,z):
            p.bring_to_front()
            wait_audio(p)
            listen(p)
        empty=a.context.new_page()
        zempty=z.context.new_page()
        states=[]
        for hidden in [False,True,False]:
            switch(z,zempty if hidden else None)
            switch(a,empty if hidden else None)
            print('visibility',hidden,[p.evaluate('()=>[document.visibilityState,document.documentElement.dataset.background,!!document.querySelector("#leave")]') for p in (a,z)],flush=True)
            for p in (a,z):
                until(p,"h=>document.hidden===h&&document.documentElement.dataset.background===(h?'1':'0')",arg=hidden)
                p.evaluate(WATCH)
            streams=capture([a,z],10)
            visuals=[p.evaluate('stopWatchingWindow()') for p in (a,z)]
            states.append(dict(hidden=hidden,streams=streams,visuals=visuals))
            print('voice',hidden,[t['packetsReceived'] for t in streams],
                  [x['meters'] for x in visuals],[audible(t) for t in streams],flush=True)
        return dict(chromium=b.version,steps=states,errors=a.faults+z.faults)


def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('dest',type=Path)
    cli.add_argument('--public',type=Path,default=HERE/'public')
    cli.add_argument('--baseline',type=Path)
    cli.add_argument('--seconds',type=int,choices=range(3,121),default=35)
    cli.add_argument('--rounds',type=int,choices=range(1,9),default=2)
    cli.add_argument('--mode',choices=['voice','idle','both'],default='both')
    args=cli.parse_args()
    trees={'old':args.baseline,'next':args.public} if args.baseline else {'next':args.public}
    result={'mode':args.mode,'trees':{k:fingerprint(v.resolve()) for k,v in trees.items()}}
    if args.dest.exists() or not __debug__:cli.error('Use a fresh output path and keep checks enabled')
    def save():
        args.dest.write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')
    if args.mode!='idle':
        live=result['call']=voice(args.public)
        save()
        assert not live['errors']
        for step in live['steps']:
            for track in step['streams']:
                assert track['packetsReceived']>60 and audible(track)
            for rec in step['visuals']:
                if step['hidden']:assert rec['meters']==0 and rec['end']['dialPixels'] in (None,1),rec
                else:assert rec['meters']>0,rec
    if args.mode!='voice':
        result['idle']=[]
        for k in range(args.rounds):
            names=list(trees)
            if k%2:names.reverse()
            for name in names:
                row=idle(trees[name],args.seconds)
                print('idle',name,k,[(row[slot]['cpu'],row[slot]['dom']) for slot in ['visible','hidden']],flush=True)
                result['idle'].append(dict(variant=name,run=k+1,**row))
                save()

if __name__=='__main__':main()

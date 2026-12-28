"""The exact lab bridge in Chromium, plus two real users on a local .41 server.
Rust Win32 window behaviour is measured separately. No OS API is imitated
except collecting the JSON argument to the WebView2 IPC entry point.
"""
from pathlib import Path
import argparse,json
from check_suite import digest
from fixture import Fixture,HERE
from local import browser,open_lobby,create,join,wait_audio,until
from video_clients import instrumented
from voice_clients import ON,OFF

def check(f,engine):
    a,b=instrumented(engine),instrumented(engine)
    path=HERE/'native/desktop-lab/bridge.js'
    bridge=path.read_text().replace('@@ORIGIN@@',f.origin)
    a.add_init_script(script="""window.qaStates=[];
    window.ipc={postMessage:message=>qaStates.push(JSON.parse(message))};\n"""+bridge)
    open_lobby(a,f.origin)
    report={'browser':engine.version,'shell':digest(f.public/'sw.js'),'bridge':digest(path),'server':digest(f.server),
            'platform':'Playwright Chromium with local .41, native inbox boundary only','checks':[]}
    def ok(name):report['checks'].append(name);print(name,flush=True)
    assert a.evaluate("()=>!!window.veyneloLab && Object.isFrozen(window.veyneloLab) && !window.voxoraDesktop")
    ok('real bridge without production APIs')
    create(a,'Лаборатория','Ника')
    join(b,a.url,'Алексей')
    for p in (a,b):wait_audio(p)
    def action(name):a.evaluate('action=>veyneloLab.dispatch(action)',name)
    def current():return a.evaluate('qaStates.at(-1)')
    until(a,"()=>qaStates.at(-1)?.participants===2")
    assert not current()['muted']
    action('unknown')
    action('open-server')
    until(a,ON)
    ok('no host commands or unknown actions')
    action('toggle-mute')
    until(a,OFF)
    assert current()['muted']
    action('toggle-mute')
    until(a,ON)
    assert not current()['muted']
    ok('tray mute restores actual RTP microphone')
    action('toggle-deafen')
    until(a,OFF)
    assert current()['deafened']
    action('toggle-deafen')
    until(a,ON)
    assert not current()['deafened']
    ok('tray deafen restores actual RTP microphone')
    a.click('#vnPTT')
    until(a,OFF)
    assert current()['ptt']
    action('toggle-mute')
    a.wait_for_timeout(200)
    until(a,OFF)
    ok('PTT cannot be opened by tray')
    b.click('#chatToggle')
    b.fill('#chatComposer','Сообщение для проверки конфиденциальности')
    b.keyboard.press('Enter')
    until(a,"()=>qaStates.at(-1)?.unread>0")
    action('show-chat')
    a.wait_for_selector('#chatComposer')
    until(a,'()=>qaStates.at(-1)?.unread===0')
    ok('unread state and chat action')
    action('system-resume')
    a.wait_for_timeout(1400)
    wait_audio(a)
    ok('connection still playing after resume')
    action('leave')
    a.wait_for_selector('#newRoomRail')
    until(a,'()=>qaStates.at(-1)?.joined===false')
    ok('leave returns to lobby')
    rows=a.evaluate('qaStates')
    assert all(set(r)==set('joined muted deafened ptt participants unread'.split()) and
               all(type(v) in (int,bool) for v in r.values()) for r in rows)
    assert all(x!=y for x,y in zip(rows,rows[1:]))
    report['events']=len(rows)
    ok('no duplicate events or payload text')
    b.click('#leave')
    report['jsErrors']=a.faults+b.faults
    assert not report['jsErrors'],report
    return report

def main():
    p=argparse.ArgumentParser()
    p.add_argument('out',type=Path)
    p.add_argument('--public',type=Path,default=HERE/'public')
    args=p.parse_args()
    if args.out.exists() or not __debug__:p.error('Use fresh report and assertions')
    with Fixture(args.public) as f,browser() as engine:
        report=check(f,engine)
        args.out.write_text(json.dumps(report,indent=2)+'\n')
if __name__=='__main__':main()

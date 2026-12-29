"""Helpers for isolated QA. Only connect to a locally started VEYNELO."""
from pathlib import Path
from urllib.parse import urlsplit
import os
import shutil
import subprocess
import tempfile
from contextlib import contextmanager
from playwright.sync_api import sync_playwright

CHROMIUM = os.getenv("CHROMIUM") or shutil.which("chromium")
STORE = {
    'voxora-hints-12': '["palette","person","drop","pointer"]',
    'voxora-field-intro': '1', 'voxora-first-run-v2': '1',
    'voxora-seen-release': '17.0.41',
    'voxora-seen-ui': '17.0.41-next.1'
}

def validate(origin):
    url = urlsplit(origin)
    if url.hostname != '127.0.0.1' or url.scheme != "http" or url.path not in ('','/'):
        raise ValueError("Tests only support http://127.0.0.1:<port>")

def make_speech(path):
    # A fixed capture fixture, never an application metric or an exported audio track.
    subprocess.run(['ffmpeg','-y','-loglevel','error','-f','lavfi','-i',
        'flite=text=Test the microphone. We are connected. One two three. Can you hear me now? :voice=slt',
        '-af','apad=pad_dur=1,aresample=48000','-ac','1','-c:a','pcm_s16le',str(path)], check=True)

@contextmanager
def browser(speech=True,*,camera=None):
    with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
        flags = ['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',
                 '--disable-background-networking','--autoplay-policy=no-user-gesture-required',
                 '--disable-component-update','--no-first-run']
        rate=os.getenv('QA_CHROMIUM_FPS','')
        if rate in ('30','60'):
            flags[0]+='=fps='+rate
        if camera is not None:
            flags.append('--use-file-for-fake-video-capture='+str(Path(camera).resolve(strict=True)))
        if speech:
            wav = Path(folder)/'fixture.wav'
            (speech if callable(speech) else make_speech)(wav)
            flags.append('--use-file-for-fake-audio-capture='+str(wav))
        app = pw.chromium.launch(executable_path=CHROMIUM, args=flags)
        try:
            yield app
        finally:
            app.close()

def client(app, width=1440, height=900, *, prefs=None, worker=False, first_run=False, existing_context=None, **options):
    import json
    c = existing_context or app.new_context(viewport={'width':width,'height':height},locale='ru-RU',
                        permissions=['notifications','microphone','camera'],
                        service_workers='allow' if worker else 'block',**options)
    initial = {**({} if first_run else STORE), **(prefs or {})}
    c.add_init_script(script="""if (location.hostname==='127.0.0.1' && !sessionStorage.getItem('qa-initialized')){
        for(const [k,v] of Object.entries(%s)) localStorage.setItem(k,v);
        sessionStorage.setItem('qa-initialized','1');
    }"""%json.dumps(initial))
    p = c.new_page()
    p.faults = []
    p.on('pageerror',lambda e:p.faults.append(str(e)[:200]))
    p.set_default_timeout(8500)
    return p

def open_lobby(p,origin):
    validate(origin)
    p.goto(origin+'/')
    p.wait_for_selector('#newRoomRail:visible')

def create(p,title='Вечерний эфир',name='Алина'):
    p.click('#newRoomRail')
    p.fill('#newRoomTitle',title)
    p.fill('#name',name)
    p.click('#join')
    p.wait_for_selector('#leave')

def join(p,room_url,name='Марк'):
    u = urlsplit(room_url)
    validate(f'{u.scheme}://{u.netloc}')
    p.goto(room_url)
    p.fill('#name',name)
    p.click('#join')
    p.wait_for_selector('#leave')

def until(p,expression,timeout=8500,arg=None):
    # Avoid Playwright wait_for_function's string eval under the unmodified app CSP.
    from time import monotonic
    end=monotonic()+timeout/1000
    while monotonic()<end:
        if p.evaluate(expression,arg):return
        p.wait_for_timeout(55)
    raise AssertionError(expression[:160])
def wait_audio(p,ms=16000):
    until(p,"""async()=> (await window.__voxoraDebug.voiceStats())
        .some(t=>t.state==='connected' && t.received>15 && t.sent>0)""",timeout=ms)

def send(p,message):
    if not p.locator('#chatComposer').is_visible():p.click('#chatToggle')
    p.fill('#chatComposer',message)
    p.press('#chatComposer','Enter')
    p.locator('#voxChatList').get_by_text(message, exact=True).first.wait_for()

def switch(p,view):
    direct=p.locator('#vnViews button').filter(has_text=view)
    if direct.count() and direct.first.is_visible():
        direct.first.click()
        p.wait_for_timeout(265)
        return
    p.click('#roomViewQuick')
    p.locator('.modal-bg button').filter(has_text=view).first.click()
    if p.locator('.modal-bg').count():p.keyboard.press('Escape')
    p.wait_for_timeout(330)

"""Two real, isolated capture tabs. Media streams always originate in the OS/browser.
All settings apply to the disposable Chromium profiles only, never to a user's browser.
"""
from contextlib import contextmanager
import base64,subprocess,os,tempfile,wave
from pathlib import Path
from local import CHROMIUM,make_speech

BASE=Path(__file__).resolve().parents[1]
# Capture tabs are independent of the bundle and never served by the app.
BASE=Path(os.environ.get('VEYNELO_CAPTURE_FIXTURES', BASE))
VIEW=BASE/'media/inspection'
def prepare():
    subprocess.run(['node','build.mjs'],cwd=VIEW,check=True)

def data(b):
    return base64.b64encode(b).decode('ascii')

def render(page,kind,wav,title):
    font=BASE/'public/vendor/fonts'
    faces=''
    for script,portion in [('latin','U+0000-00FF,U+2000-206F'),('cyrillic','U+0400-052F')]:
        encoded=data((font/f'golos-text-{script}-wght-normal.woff2').read_bytes())
        faces+='@font-face{font-family:Golos;src:url(data:font/woff2;base64,'+encoded+') format("woff2");font-weight:100 900;unicode-range:'+portion+'}'
    page.route('http**://**/*',lambda r:r.abort())
    page.set_content('<!doctype html><html lang="ru"><meta charset="utf-8"><title>'+title+'</title><style>'+faces+(VIEW/'styles.css').read_text()+'</style><body></body></html>')
    page.add_script_tag(path=VIEW/'out'/f'{kind}.js')
    if kind=='model':
        params=dict(geometry=data((BASE/'media/model/headset.glb').read_bytes()),
                    poster='data:image/webp;base64,'+data((BASE/'public/next/headset.webp').read_bytes()))
    else:
        with wave.open(str(wav)) as f:
            assert f.getsampwidth()==2 and f.getnchannels()==1
            params=dict(hz=f.getframerate(),pcm=data(f.readframes(f.getnframes())))
    page.evaluate('config=>SourceViewer.mount(config)',params)
    page.wait_for_function('window.ready')
    page.evaluate('document.fonts.ready')
    page.wait_for_timeout(210)

@contextmanager
def browser_tabs(api,kind):
    assert kind in ['model','speech','viewer']
    with tempfile.TemporaryDirectory(prefix='veynelo-capture-') as tmp:
        wav=Path(tmp)/'fixture.wav'
        make_speech(wav)
        title='Local test source '+kind
        flags=['--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture='+str(wav),
               '--disable-background-networking','--autoplay-policy=no-user-gesture-required',
               '--disable-component-update','--no-first-run']
        if kind!='viewer':flags.append('--auto-select-tab-capture-source-by-title='+title)
        app=api.chromium.launch(executable_path=CHROMIUM,args=flags)
        try:
            def mount(ctx):
                if kind=='viewer':return None
                source=ctx.new_page()
                source.set_viewport_size(dict(width=1280,height=720))
                render(source,kind,wav,title)
                return source
            yield app,mount
        finally:
            app.close()

if __name__=='__main__':
    import sys
    from playwright.sync_api import sync_playwright
    prepare()
    with sync_playwright() as api:
        for item in ['model','speech']:
            with browser_tabs(api,item) as (app,mount):
                source=mount(app.new_context())
                print(item,source.evaluate('window.ready'))
                source.screenshot(path=Path(sys.argv[1])/('source-'+item+'.png'))

"""Local, disposable getUserMedia camera for QA. An actual 3D turntable is
rendered from the same original Blender scene as the screen capture tests.
Only Chromium's virtual device reads these frames, never the shipped client.
"""
from math import pi,sin,cos
from pathlib import Path
from playwright.sync_api import sync_playwright
import subprocess
from display_source import browser_tabs,prepare

def make_capture(target,frames=60):
    prepare()
    encoder=['ffmpeg','-nostdin','-hide_banner','-loglevel','error','-f','image2pipe',
       '-framerate','30','-vcodec','png','-i','-','-vf','format=yuv420p','-f','yuv4mpegpipe',str(target)]
    with sync_playwright() as pw, browser_tabs(pw,'model') as (app,mount):
        page=mount(app.new_context())
        assert page.evaluate('window.ready')=='three','Camera fixture requires WebGL in the test browser.'
        page.add_style_tag(content="""
            .corner{display:none}.info span{display:none}
            .info b{font-size:19px;letter-spacing:.03em;opacity:.84}
            #scene{background:
              radial-gradient(ellipse at 55% 54%,#eb7c4a6b 3%,#27172644 60%,#14131aab 94%),
              linear-gradient(90deg,#ffcfa41f 1px,transparent 1px) center/60px 60px,
              linear-gradient(#ffcfa41f 1px,transparent 1px) center/60px 60px,#30212d}
            """)
        page.evaluate("document.querySelector('.info b').textContent='Тест камеры  /  3D'")
        page.mouse.move(600,300)
        page.mouse.down()
        with subprocess.Popen(encoder,stdin=subprocess.PIPE) as p:
            for i in range(frames):
                phase=i*2*pi/frames
                page.mouse.move(600+61*sin(phase),300+15*cos(phase))
                page.evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))')
                p.stdin.write(page.screenshot())
            p.stdin.close()
            if p.wait():raise RuntimeError('Cannot generate Chromium camera')
        page.mouse.up()
    return target

if __name__=='__main__':
    import sys
    print(make_capture(Path(sys.argv[1])))

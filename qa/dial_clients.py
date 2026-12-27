"""Use the real controls with pointer, keyboard, linear layout and reload."""
import json
from pathlib import Path
import sys
from local import browser,client,open_lobby,until
from fixture import Fixture

def run(origin,out):
    def check(pct):
        assert int(fader.input_value())==pct
        assert fader.get_attribute('aria-valuetext')==str(pct)+'%'
        assert p.locator('[for="vnInput"] output').inner_text()==str(pct)+'%'
        assert int(p.evaluate("localStorage.getItem('voxora-voice-input')"))==pct

    def drag(amount, *, fine=False):
        box=fader.bounding_box()
        x,y=box['x']+box['width']/2, box['y']+box['height']/2
        if fine:p.keyboard.down('Shift')
        p.mouse.move(x,y)
        p.mouse.down()
        p.mouse.move(x,y+amount,steps=6)
        p.mouse.up()
        if fine:p.keyboard.up('Shift')

    with browser(speech=False) as b:
        p=client(b,1440,900,prefs={'veynelo-mix-home':'1'})
        open_lobby(p,origin)
        fader=p.locator('#vnInput')
        fader.wait_for()
        assert 100==int(fader.input_value())
        drag(42)
        check(70)
        drag(46,fine=True)
        check(60)
        fader.press('ArrowUp')
        check(61)
        p.click('[data-dial-mode]')
        p.reload()
        fader.wait_for()
        check(61)
        assert p.locator('.vn-console-levels').get_attribute('data-linear')=='true'
        fader.press('ArrowLeft')
        check(60)
        p.click('[data-dial-mode]')
        fader.dblclick()
        check(100)
        box=fader.bounding_box()
        p.mouse.click(box['x']+box['width']/2,box['y']+box['height']*.12)
        check(51)
        p.set_viewport_size({'width':400,'height':780})
        if not fader.is_visible():p.click('#vnMixButton')
        fader.wait_for()
        check(51)
        assert not p.faults,p.faults
        result={'drag':70,'fine':60,'arrow':61,'linearAfterRestart':61,'linearArrow':60,'doubleClick':100,'radialTop':51,'smallViewportRetains':51,'errors':0}
        Path(out).write_text(json.dumps(result,indent=2)+'\n')
        print(result)
if __name__=='__main__':
    with Fixture(turn=False) as env:run(env.origin,sys.argv[1])

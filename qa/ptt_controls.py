"""Check actual microphone gating in two WebRTC clients on disposable .41.

Use --record with an earlier NEXT build to document existing behaviour.
No public traffic, keyboard hooks or real sound devices are required.
"""
import argparse,json
from pathlib import Path
from fixture import Fixture,HERE
from local import browser,open_lobby,create,join,wait_audio,until
from video_clients import instrumented
from voice_clients import capture,listen,ENABLED,ON,OFF
from voice_checks import observe,audible
from check_suite import digest

def run(f,engine,shots):
    a,b=[instrumented(engine) for _ in range(2)]
    for p in (a,b):p.add_init_script(script=observe)
    open_lobby(a,f.origin)
    create(a,'Проверка гарнитуры','Алина')
    join(b,a.url,'Марк')
    for p in (a,b):
        wait_audio(p)
        listen(p)
    a.click('#vnPTT')
    until(a,OFF)
    result={'browser':engine.version,'server':digest(f.server),'shell':digest(f.public/'sw.js')}
    checks=result['sender']={}
    def read(name,expected):
        value=a.evaluate(ENABLED)
        checks[name]={'expected':expected,'enabled':value}
        print(name,value,'expected',expected,flush=True)
    def clear():
        a.evaluate('document.activeElement?.blur()')
    def chord(name,key,modifier):
        clear()
        a.keyboard.down(modifier)
        a.keyboard.down(key)
        read(name,False)
        a.keyboard.up(key)
        a.keyboard.up(modifier)
        until(a,OFF)
    def bindings():
        a.click('#settings')
        a.click('[data-settings-tab=keys]')
        a.wait_for_selector('.keymap-key[data-key=ptt]')
    def done():
        a.click('#closeModal')
        a.wait_for_selector('.settings-modal-v55',state='detached')
        clear()
    def hint():
        return a.locator('.voice-mode-setting kbd').first.text_content()
    def picture(name):
        if shots:
            shots.mkdir(parents=True,exist_ok=True)
            a.mouse.move(3,3)
            a.wait_for_timeout(280)
            a.screenshot(path=shots/(name+'.png'))
    for modifier in ('Control','Alt','Meta','Shift'):
        chord(modifier+' Space','Space',modifier)
    clear()
    a.keyboard.down('Space')
    read('Space held',True)
    a.wait_for_timeout(450)
    result['heldAtReceiver']=capture([b],1.3)[0]
    # Focus can move to another control between the two keyboard events.
    # Simulate a widget consuming release in its bubbling handler.
    a.focus('#chatToggle')
    a.evaluate("()=>document.activeElement.addEventListener('keyup',e=>e.stopPropagation(),{once:true})")
    a.keyboard.up('Space')
    read('release intercepted by focused control',False)
    a.evaluate("()=>window.dispatchEvent(new Event('blur'))")
    until(a,OFF)
    a.focus('#chatToggle')
    a.keyboard.down('Space')
    read('activate focused chat button',False)
    a.keyboard.up('Space')
    until(a,OFF)
    a.wait_for_timeout(240)
    result['chatActivatedByKeyboard']=a.is_visible('#chatComposer')
    if result['chatActivatedByKeyboard']:
        a.focus('#chatComposer')
        a.keyboard.down('Space')
        read('Space typed in chat',False)
        a.keyboard.up('Space')
        a.fill('#chatComposer','')
        a.click('#chatToggle')
    bindings()
    a.click('[data-clear=ptt]')
    until(a,"()=>JSON.parse(localStorage.getItem('voxora-keys')).ptt===''")
    result['clearedHint']=hint()
    picture('ptt-unbound')
    done()
    result['clearedFooter']=a.locator('#vnInputState').text_content()
    a.keyboard.down('Space')
    read('unassigned Space',False)
    a.wait_for_timeout(500)
    result['unassignedAtReceiver']=capture([b],1.45)[0]
    a.keyboard.up('Space')
    until(a,OFF)
    a.focus('#mute')
    a.keyboard.down('Enter')
    read('explicit mic button by keyboard',True)
    a.keyboard.up('Enter')
    until(a,OFF)
    a.locator('#mute').hover()
    a.mouse.down()
    read('explicit mic button by pointer',True)
    a.mouse.up()
    until(a,OFF)
    a.keyboard.down('Space')
    read('unassigned key after pointer hold',False)
    a.keyboard.up('Space')
    bindings()
    a.click('.keymap-key[data-key=ptt]')
    a.keyboard.press('KeyV')
    until(a,"()=>JSON.parse(localStorage.getItem('voxora-keys')).ptt==='KeyV'")
    result['boundHint']=hint()
    picture('ptt-rebind')
    done()
    result['boundFooter']=a.locator('#vnInputState').text_content()
    result['boundMixer']=a.locator('#vnHold kbd').text_content()
    a.locator('#mute').hover()
    a.wait_for_selector('#shortcutTip:visible')
    result['actualTooltip']=a.locator('#shortcutTip').inner_text()
    a.mouse.move(4,4)
    chord('Control V','KeyV','Control')
    clear()
    a.keyboard.down('Space')
    read('old shortcut',False)
    a.keyboard.up('Space')
    clear()
    a.keyboard.down('KeyV')
    read('new shortcut',True)
    a.locator('#mute').hover()
    a.mouse.down()
    a.keyboard.up('KeyV')
    read('pointer still held',True)
    a.mouse.up()
    read('all holds released',False)
    clear()
    a.keyboard.down('KeyV')
    a.click('#deafen')
    read('deafened',False)
    a.click('#deafen')
    read('deafen removed with previous key down',False)
    a.keyboard.up('KeyV')
    clear()
    a.keyboard.down('KeyV')
    read('fresh press after deafen',True)
    a.evaluate("()=>window.dispatchEvent(new Event('blur'))")
    read('blur',False)
    a.keyboard.up('KeyV')
    a.reload()
    a.wait_for_selector('#vnPTT[aria-pressed=true]',timeout=24000)
    for page in (a,b):wait_audio(page,24000)
    clear()
    read('restart',False)
    a.keyboard.down('KeyV')
    read('custom key after reload',True)
    a.keyboard.up('KeyV')
    read('silence after reload',False)
    # A document on the same origin updates the key while this page is
    # transmitting. Keyup or focus events cannot be relied on in that race.
    other=a.context.new_page()
    other.goto(f.origin+'/icon.ico')
    a.bring_to_front()
    clear()
    a.keyboard.down('KeyV')
    read('held when another window unbinds',True)
    other.evaluate("""()=>{const value=JSON.parse(localStorage.getItem('voxora-keys'));
                      value.ptt='';localStorage.setItem('voxora-keys',JSON.stringify(value));}""")
    until(a,OFF)
    read('another window unbound',False)
    a.keyboard.up('KeyV')
    a.keyboard.down('KeyV')
    read('revoked shortcut',False)
    a.keyboard.up('KeyV')
    bindings()
    a.click('.keymap-key[data-key=ptt]')
    other.evaluate("""()=>{const value=JSON.parse(localStorage.getItem('voxora-keys'));
                      value.ptt='KeyB';value.soundboard='';localStorage.setItem('voxora-keys',JSON.stringify(value));}""")
    until(a,"()=>document.querySelector('.keymap-key[data-key=ptt]')?.textContent==='B'")
    assert hint()=='B'
    a.keyboard.press('KeyX')
    assert a.locator('.keymap-key[data-key=ptt]').text_content()=='B'
    done()
    other.close()
    clear()
    a.keyboard.down('KeyB')
    read('new shortcut from another window',True)
    a.keyboard.up('KeyB')
    read('external shortcut released',False)
    result['jsErrors']=[p.faults for p in (a,b)]
    failed=[name for name,item in checks.items() if item['enabled']!=item['expected']]
    if 'V' not in result['actualTooltip']:failed.append('custom shortcut in live tooltip')
    if not result['chatActivatedByKeyboard']:failed.append('Space on a focused control')
    if result['boundHint']!='V' or 'V' not in result['boundFooter'] or result['boundMixer']!='V':
        failed.append('custom shortcut hints')
    if 'Пробел' in result['clearedFooter']+result['clearedHint']:failed.append('empty shortcut hints')
    silent=result['unassignedAtReceiver']
    if silent['energy']>=.00005 or silent['playback']['rms']>=.001:failed.append('unassigned key audible')
    if not audible(result['heldAtReceiver']):failed.append('assigned key silent')
    result['discrepancies']=failed
    print('END',failed,flush=True)
    return result

if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('out',type=Path)
    cli.add_argument('--public',type=Path,default=HERE/'public')
    cli.add_argument('--shots',type=Path)
    cli.add_argument('--record',action='store_true')
    cfg=cli.parse_args()
    if cfg.out.exists() or not __debug__:cli.error('Fresh path and checks required')
    with Fixture(cfg.public.resolve(strict=True)) as f,browser() as b:
        rows=run(f,b,cfg.shots)
    cfg.out.write_text(json.dumps(rows,indent=2,ensure_ascii=False)+'\n')
    assert not any(rows['jsErrors'])
    if not cfg.record:assert not rows['discrepancies']

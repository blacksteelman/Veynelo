"""Compare the low-cost surface flags to the original live selector conditions.

Only this test evaluates the document-wide queries. Use actual interactions,
including a nested dialog and a detached reader at a mobile breakpoint.
"""
import argparse,json
from pathlib import Path
from fixture import Fixture,HERE
from local import browser,client,open_lobby
from chat_clients import accounts,topic

CHECK="""async () => {
  await new Promise(resolve => requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  const {body} = document;
  const visible = sel => !!body.querySelector(sel);
  const match = {
    'modal': visible('.modal-bg'),
    'profile': visible(':scope > .profile-studio-bg'),
    'in-call': visible('#app .room-shell'),
    'connecting': visible('.connect-open'),
    'call-chat': visible('#app .andu-shell.chat-panel-open'),
    'tool-dock': visible('#app .room-shell.vn-tools-docked'),
    'mobile-pane': visible('.room-shell:is(.mobile-members-open,.mobile-channels-open)'),
    'reader': visible('.channel-sheet'),
    'field-menu': visible('.field-pop:not([hidden])'),
  };
  const errors = Object.keys(match).filter(name=>body.hasAttribute('data-vn-'+name) !== match[name]);
  const reader = body.querySelector('.channel-sheet:not([hidden])')?.dataset.dock;
  if (reader !== body.dataset.vnReader) errors.push('dock');
  if (match['in-call'] !== visible('.classic-call-header')) errors.push('header');
  return {errors,active:Object.keys(match).filter(name=>match[name]),reader:reader||'',
          dialogs:body.querySelectorAll('.modal-bg').length};
}"""

def run(f,engine):
    a,*_=accounts(f.origin)
    p=client(engine,prefs={'voxora-member-key':a.key,'voxora-name':a.name,'voxora-room-view':'field'})
    result={}
    def check(name,*expected,reader=None,dialogs=None):
        status=result[name]=p.evaluate(CHECK)
        print(name,status,flush=True)
        assert not status['errors'] and set(expected)<=set(status['active']),status
        if reader is not None:assert status['reader']==reader,status
        if dialogs is not None:assert status['dialogs']==dialogs,status

    open_lobby(p,f.origin)
    check('home',dialogs=0)
    p.click('#lobbySettings')
    p.click('[data-settings-tab=audio]')
    check('settings','modal',dialogs=1)
    p.click('#checkStereo')
    p.wait_for_selector('.vn-stereo')
    check('stereo','modal',dialogs=2)
    p.keyboard.press('Escape')
    p.wait_for_selector('.vn-stereo',state='detached')
    check('back','modal',dialogs=1)
    p.click('#closeModal')
    p.wait_for_selector('.modal-bg',state='detached')
    p.click('#lobbySidebarProfile')
    p.wait_for_selector('#vn-tab-profile')
    check('profile','modal','profile')
    p.click('.studio-close')
    p.wait_for_selector('.profile-studio',state='detached')
    check('afterProfile',dialogs=0)
    topic(p)
    check('reading','reader',reader='workspace')
    p.set_viewport_size({'width':390,'height':844})
    check('narrow','reader',reader='overlay')
    p.set_viewport_size({'width':1440,'height':900})
    check('wide','reader',reader='workspace')
    p.click('.channel-top [data-close]')
    check('closed',reader='')
    p.click('#newRoomRail')
    p.fill('#newRoomTitle','Студия')
    check('connect','connecting')
    p.click('#join')
    p.wait_for_selector('.field-self')
    check('room','in-call','tool-dock')
    p.click('.field-self',button='right')
    p.wait_for_selector('.field-pop:visible')
    check('menu','field-menu')
    p.keyboard.press('Escape')
    p.wait_for_selector('.field-pop',state='hidden')
    check('dismissed')
    p.click('#chatToggle')
    check('chat','call-chat')
    p.click('#chatToggle')
    topic(p)
    check('callReader','in-call','reader',reader='call')
    p.click('.channel-top [data-close]')
    p.set_viewport_size({'width':380,'height':630})
    p.click('#mobileMembersToggle')
    check('roster','mobile-pane')
    p.click('#closeMobileMembers')
    check('mobile')
    p.set_viewport_size({'width':1440,'height':900})
    p.click('#leave')
    p.wait_for_selector('#newRoomRail')
    check('left',reader='',dialogs=0)
    assert 'in-call' not in result['left']['active']
    assert not p.faults,p.faults
    return dict(browser=engine.version,checks=result)

if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('out',type=Path)
    cli.add_argument('--public',type=Path,default=HERE/'public')
    args=cli.parse_args()
    if args.out.exists() or not __debug__:cli.error('Use a new filename and enable checks')
    with Fixture(public=args.public.resolve(strict=True),turn=False) as f,browser(False) as b:
        data=run(f,b)
    args.out.write_text(json.dumps(data,indent=2)+'\n')

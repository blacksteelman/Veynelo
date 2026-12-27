"""Paired screenshots on a disposable copy of the supplied VEYNELO server.

See docs/BASELINE_VISUAL.md for the capture and offline verification procedure.
"""
import argparse
import base64
from contextlib import contextmanager
from hashlib import sha256
from importlib.metadata import version
import json
import os
from pathlib import Path
import re
import secrets
import tempfile
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

from baseline_metrics import checked_media, LAYOUT, palette, tree_digest, PUBLIC_SHA, SERVER_SHA
from fixture import Fixture
from http_api import Client
from local import CHROMIUM, make_speech, until, validate
from stage_clients import artist, artwork
from video_clients import instrument, watch

ROOT = Path(__file__).resolve().parents[1]
SIZE = dict(width=1440, height=900)
# CSS viewport and Chromium device scale. 4K at 200% has 1920 CSS pixels.
WINDOWS = [
    ('compact',1024,660,1), ('hd',1920,1080,1), ('hd-125',1536,864,1.25),
    ('qhd',2560,1440,1), ('uhd',3840,2160,1), ('uhd-200',1920,1080,2)
]
PEOPLE = [
    ('Алина','Готовлю вечерний эфир','По средам записываю подкаст о настольных играх.'),
    ('Марк','За микрофоном','Веду клуб настольных игр. Приноси любимую коробку в пятницу.'),
    ('Лев','Выбираю игру','Собираю кооперативные игры и рисую карты.'),
]
LIVE = 'Вечерний эфир'
OTHER = 'Клуб настольных игр'
EMPTY = ['Разбор партий', 'Кино после игры']
CHANNEL = [
    (0,'Сегодня в восемь пробуем новую игру. Кто с нами?'),
    (1,'Я в деле! Могу объяснить правила.'),
    (1,'На первую партию хватит сорока минут.'),
    (2,'Давайте запишем разбор для тех, кто не успеет.'),
    (0,'Лев, у тебя осталась обложка прошлого выпуска?'),
    (2,'Да, вот она. Поставим на заставку?'),
    (1,'Отлично. Я пока проверю микрофон.'),
    (0,'Встречаемся в комнате «Вечерний эфир».'),
]
ROOM_CHAT = [
    (0,'Марк, как меня слышно?'),
    (1,'Отлично, без эха.'),
    (1,'Лев тоже на связи?'),
    (2,'Я здесь, уже открыл карту.'),
    (0,'Начнём с короткого разбора правил.'),
    (2,'А потом покажем первый ход?'),
    (1,'Да, включаю экран.'),
]
SETTINGS = ['audio','voice','video','share','interface','keys','look','app','diagnostics','about']
SURFACES = {
    'glass':'glass', 'midnight':'midnight', 'oled':'oled', 'graphite':'studio',
    'aurora':'aurora', 'olive':'olive', 'zone':'zone', 'neon':'neon',
    'terminal':'terminal', 'hearth':'hearth', 'slate':'moss', 'warm':'ember', 'ink':None
}


@contextmanager
def isolated_browser():
    # Same media fixtures as qa/local.py, plus DNS and proxy restrictions.
    with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
        wav = Path(folder)/'fixture.wav'
        make_speech(wav)
        browser = pw.chromium.launch(executable_path=CHROMIUM, args=[
            '--use-fake-device-for-media-stream=fps=30', '--use-fake-ui-for-media-stream',
            '--use-file-for-fake-audio-capture='+str(wav), '--autoplay-policy=no-user-gesture-required',
            '--disable-background-networking', '--disable-component-update', '--no-first-run',
            '--disable-sync', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
        ])
        try:
            yield browser
        finally:
            browser.close()


def profile_picture(data):
    kind, _, payload = data.partition(',')
    mime = kind.partition(':')[-1].split(';')[0]
    return dict(name='Вечер.'+mime.split('/')[1], mimeType=mime, buffer=base64.b64decode(payload))


def settled(page):
    page.mouse.move(2,2)
    page.evaluate('() => document.fonts.ready.then(()=>true)')
    page.wait_for_timeout(460)
    page.locator('.vx-boot-term, html.olive-boot').first.wait_for(state='hidden',timeout=12000)
    tip = page.locator('.vx-case-hint button:visible').first
    if tip.is_visible():
        tip.click()
    # Let finite entrance effects and confirmation toasts finish naturally.
    page.locator('.voxora-toast, .event-line.is-visible').first.wait_for(state='hidden',timeout=12500)
    page.mouse.move(2,2)
    page.wait_for_timeout(150)


def center_hits(page,selector):
    """A visible bounding box can still be behind another application panel."""
    return page.locator(selector).evaluate_all("""els => els.map(el=>{
      const r=el.getBoundingClientRect();
      return !!r.width && !!r.height && el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    })""")


def wheel(page, selector, down=True):
    """Scroll from a visible point inside the real panel, without jumping to a locator."""
    r = page.locator(selector).first.bounding_box()
    assert r, selector
    def middle(start, extent, limit):
        lo,hi = max(0,start),min(start+extent,limit)
        assert hi>lo, selector
        return (hi+lo)/2
    x = middle(r['x'], r['width'], page.viewport_size['width'])
    y = middle(r['y'], r['height'], page.viewport_size['height'])
    page.mouse.move(x,y)
    page.mouse.wheel(0,1400 if down else -1400)
    page.wait_for_timeout(350)


def check_slider(page,index):
    """Use pointer coordinates only. Playwright's locator.click() could auto-scroll."""
    slider = page.locator('.people-grid input[data-volume]').nth(index)
    target = slider.evaluate("""el=>{
      const r=el.getBoundingClientRect(), y=r.top+r.height/2;
      for (const ratio of [.7,.3]) {
        const x=r.left+ratio*r.width;
        if (el.contains(document.elementFromPoint(x,y)))return {x,y};
      }
    }""")
    if not target:
        return {'clicked':False}
    prior = slider.input_value()
    page.mouse.click(**target)
    moved = slider.input_value()!=prior
    page.mouse.dblclick(**target)
    return {'clicked':True,'moved':moved,'restored':slider.input_value()==prior}


class Session:
    def __init__(self, options, fixture, browser):
        self.options = options
        self.f = fixture
        self.browser = browser
        self.api = Client(fixture.origin,'Проверка')
        self.pics = artwork(browser)
        self.pages = []
        self.blocked = 0
        self.shots = {}
        self.images = {}
        self.report = {
            'suite':'qa/baseline_visual.py', 'mode':options.mode,
            'serverVersion':self.api.get('/api/ready')['version'],
            'serverSha256':sha256(fixture.server.read_bytes()).hexdigest(),
            'public':tree_digest(fixture.public),
            'environment':{'chromium':browser.version, 'playwright':version('playwright'),
                           'locale':'ru-RU','viewport':SIZE,'scale':1,
                           'source':'Chromium virtual monitor, flite WAV, loopback TURN/TCP'},
            'shots':self.shots,
        }
        if options.baseline:
            assert self.report['public']['sha256']==PUBLIC_SHA
            assert self.report['serverSha256']==SERVER_SHA
            assert self.report['serverVersion']=='17.0.41'
        assert not self.rooms(), 'Server is not empty'

    def rooms(self):
        return {r['title']:r['participants'] for r in self.api.get('/api/rooms')['rooms']}

    def start(self):
        validate(self.f.origin)
        foreign = re.compile('^(?!'+re.escape(self.f.origin)+'/)')

        def block(route):
            self.blocked += 1
            route.abort('blockedbyclient')

        def block_socket(socket):
            self.blocked += 1
            socket.close()

        policies = set()
        for i, (name,*_) in enumerate(PEOPLE):
            p = artist(self.browser,self.pics,i,prefs={
                'voxora-name':name, 'voxora-connection-mode':'relay',
            }, timezone_id='UTC')
            p.context.route(foreign,block)
            p.context.route_web_socket('**/*',block_socket)
            p.add_init_script(script='('+instrument+')()')
            p.set_default_timeout(20000)
            response = p.goto(self.f.origin+'/')
            assert response and response.ok
            policy = response.header_value('Content-Security-Policy')
            assert policy and "connect-src 'self'" in policy and "script-src 'self'" in policy
            policies.add(sha256(policy.encode()).hexdigest())
            p.wait_for_selector('#newRoomRail:visible')
            self.pages.append(p)
        assert len(policies)==1
        self.report['cspSha256'] = policies.pop()

    def shot(self, p, name, *, ready=None, native=None):
        if self.options.mode=='themes' and not name.startswith('themes/'):
            return
        assert name not in self.shots and re.fullmatch(r'[a-z0-9-]+(?:/[a-z0-9-]+)?',name)
        settled(p)
        if ready:
            p.wait_for_selector(ready)
        assert p.url.startswith(self.f.origin+'/') and not urlsplit(p.url).query
        # 17.0.41 can keep the previous form (including its password field)
        # in a closing animation. Wait for the copy to leave the DOM as well.
        until(p,"()=>![...document.querySelectorAll('input[type=password]')].some(el=>el.value)")
        assert not p.locator('.link-code:visible,#inviteUrl:visible,#expiringInviteUrl:visible').count()
        frame = p.evaluate(LAYOUT)
        if self.options.shots:
            if native:
                # Playwright's default clip retains the original context scale.
                # Ask Chromium for the entire current surface without resizing it.
                data = base64.b64decode(native.send('Page.captureScreenshot',{
                    'format':'png','captureBeyondViewport':False
                })['data'])
            else:
                data = p.screenshot(type='png',animations='allow')
            assert data[:8] == b'\x89PNG\r\n\x1a\n'
            assert int.from_bytes(data[16:20],'big')==round(frame['width']*frame['scale'])
            assert int.from_bytes(data[20:24],'big')==round(frame['height']*frame['scale'])
            # A failed media session must not overwrite any previous verified PNGs.
            self.images[name] = data
            frame['sha256'] = sha256(data).hexdigest()
        self.shots[name] = frame
        print('scene',name,flush=True)

    def narrow(self,p,name):
        p.set_viewport_size(dict(width=860,height=540))
        try:
            self.shot(p,'sizes/'+name+'-compact')
        finally:
            p.set_viewport_size(SIZE)

    def settings(self,p):
        p.click('#lobbySettings')
        p.wait_for_selector('.settings-modal-v55')
        for number,key in enumerate(SETTINGS,3):
            p.click(f'[data-settings-tab={key}]')
            p.wait_for_selector(f'[data-settings-tab={key}].active,[data-settings-tab={key}][aria-pressed=true]')
            self.shot(p,f'{number:02}-settings-{key}')
            if key=='audio':
                self.narrow(p,'settings')
        p.fill('.settings-search','микрофон')
        self.shot(p,'13-settings-search')
        p.click('#closeModal')
        p.wait_for_selector('.settings-modal-v55',state='detached')
        p.click('#lobbySidebarProfile')
        self.shot(p,'14-voice-profile',ready='#studioProfileName')
        self.narrow(p,'profile')
        p.click('#closeAppearance')
        p.wait_for_selector('.profile-studio',state='detached')

    def accounts(self):
        a,m,l = self.pages
        saved_statuses = read_back_statuses = 0
        self.shot(a,'01-home-empty',ready='[data-account-open]')
        for i, (page, (name,status,about)) in enumerate(zip(self.pages,PEOPLE)):
            page.click('[data-account-open]')
            if i==0:
                self.shot(a,'02-account',ready='.account-form')
            page.click('.account-modal [data-mode=register]')
            page.fill('.account-form [name=name]',name)
            page.fill('.account-form [name=password]',secrets.token_urlsafe(24))
            page.click('.account-form [type=submit]')
            page.wait_for_selector('[data-profile-edit]')
            assert name in page.locator('[data-profile-edit]').first.inner_text()
            page.click('[data-profile-edit]')
            page.wait_for_selector('.profile-form [name=status]')
            if page.locator('[data-change-face]').is_visible():
                page.click('[data-change-face]')
                page.click('[data-voice-face]')
            if i!=2:
                page.set_input_files('.profile-banner-tools input',profile_picture(self.pics[3]))
                page.wait_for_selector('[data-preview] img')
            page.fill('.profile-form [name=status]',status)
            page.fill('.profile-form [name=about]',about)
            if i==0:
                self.shot(a,'15-account-profile')
            with page.expect_response(lambda r:r.url==self.f.origin+'/api/account/card'
                                      and r.request.method=='POST') as response:
                page.click('.profile-form [type=submit]')
            assert response.value.ok
            account = response.value.json()['account']
            assert account['card']['about']==about
            saved_statuses += int((account.get('statusRaw') or {}).get('text')==status)
            page.wait_for_selector('.profile-form',state='detached')
            # Confirm what the user sees after a fresh /api/account/me, independently
            # of the fields returned by the save call.
            page.reload()
            page.click('[data-profile-edit]')
            assert page.input_value('.profile-form [name=about]')==about
            read_back_statuses += int(page.input_value('.profile-form [name=status]')==status)
            if i==0:
                self.shot(page,'15-account-reopened')
            page.keyboard.press('Escape')
            page.wait_for_selector('.profile-form',state='detached')
        for other, (name,*_) in zip((m,l),PEOPLE[1:]):
            a.click('[data-friend-add]')
            box = '[data-friends-nav] .channel-new input'
            a.fill(box,name)
            a.press(box,'Enter')
            other.click('[data-accept]')
            other.wait_for_selector('[data-friend]')
            a.locator('[data-friend]').filter(has_text=name).first.wait_for()
        self.report['accounts'] = {'registered':3,'friends':a.locator('[data-friend]').count(),
                                   'savedAbout':3,'savedStatus':saved_statuses,
                                   'readBackAbout':3,'readBackStatus':read_back_statuses}
        assert self.report['accounts']['friends']==2
        self.shot(a,'16-friends')
        a.locator('.friend-row').filter(has_text='Марк').locator('[data-friend-card]').first.click()
        a.wait_for_selector('[data-note]')
        assert PEOPLE[1][2] in a.locator('.person-about').first.inner_text()
        self.shot(a,'17-friend-profile')
        a.keyboard.press('Escape')
        a.wait_for_selector('[data-note]',state='detached')

    def channel(self):
        a,m,l = self.pages
        for p in self.pages:
            p.click('[data-channel-open=general]')
            p.wait_for_selector('.channel-composer textarea')

        def row(p,i):
            return p.locator('article[data-mid]').filter(
                has=p.locator('.chat-rich').get_by_text(CHANNEL[i][1],exact=True)).first

        for i,(sender,line) in enumerate(CHANNEL):
            p = self.pages[sender]
            if i==1:
                row(m,0).hover()
                row(m,0).locator('[data-act=reply]').click()
            if i==5:
                l.set_input_files('.channel-composer input[type=file]',profile_picture(self.pics[3]))
                l.wait_for_selector('.channel-attachments .attach-chip.is-ready')
            p.fill('.channel-composer textarea',line)
            p.press('.channel-composer textarea','Enter')
            until(p,"()=>!document.querySelector('.channel-composer textarea').value")
            for receiver in self.pages:
                row(receiver,i).wait_for()
            if i==3:
                row(a,3).hover()
                row(a,3).locator('[data-act=react]').click()
                option = '.emoji-picker-grid [data-emoji]'
                self.shot(a,'18-channel-picker',ready=option)
                clickable = center_hits(a,option)[0]
                if clickable:
                    a.locator(option).first.click()
                else:
                    # Legacy channel sheet can cover the picker. The search field
                    # still owns focus, so use its normal Enter shortcut.
                    a.wait_for_selector('.emoji-picker input:focus')
                    a.keyboard.press('Enter')
                row(m,3).locator('.chat-reaction').first.wait_for()

        a.wait_for_selector('.channel-list .vox-chat-reply-ref',state='attached')
        until(a,"()=>document.querySelector('.channel-list .chat-gallery img')?.naturalWidth>0")
        counts = [p.locator('.channel-list article[data-mid]').count() for p in self.pages]
        assert counts==[len(CHANNEL)]*3
        self.report['channel'] = {'received':counts,'reply':True,'reaction':True,'image':True,
                                  'firstEmojiClickable':clickable}
        self.shot(a,'18-channel')
        row(a,6).hover()
        row(a,6).locator('[data-act=more]').click()
        self.shot(a,'19-message-menu',ready='.chat-menu')
        hits = center_hits(a,'.chat-menu [role=menuitem]')
        self.report['channel']['menuItems'] = len(hits)
        self.report['channel']['menuClickable'] = sum(hits)
        a.keyboard.press('Escape')
        for p in self.pages:
            p.click('.channel-top [data-close]')
            p.wait_for_selector('.channel-sheet',state='hidden')

    @staticmethod
    def leave(p):
        p.click('#leave')
        p.wait_for_selector('#newRoomRail',state='attached')
        if p.is_visible('#closeLobbyConnect'):
            p.click('#closeLobbyConnect')
        p.wait_for_selector('#newRoomRail')

    def create(self, i, key, title):
        p = self.pages[i]
        p.click('#newRoomRail')
        p.fill('#newRoomTitle',title)
        p.fill('#name',PEOPLE[i][0])
        if not p.is_visible('#room'):
            p.click('details.advanced summary')
        p.fill('#room',key)
        if not p.is_checked('#newRoomListed'):
            p.locator('#newRoomListed').locator('xpath=..').click()
        if key=='live':
            p.click('details.advanced summary')
            self.shot(p,'20-room-create',ready='#join')
        p.click('#join')
        p.wait_for_selector('#leave')
        assert p.url==self.f.origin+'/room/'+key

    @staticmethod
    def refresh_speakers(p):
        # Capture long room titles while the adjacent "говорит" labels take
        # their full width. The 17.0.41 lobby otherwise polls every 15 seconds.
        settled(p)
        for _ in range(8):
            if p.locator('.directory-entry .is-talking').count()==2:
                break
            p.click('[data-lobby-directory-refresh]')
            p.wait_for_timeout(470)

    def lobby(self):
        a,m,l = self.pages
        self.create(1,'review',EMPTY[0])
        self.leave(m)
        self.create(2,'films',EMPTY[1])
        self.leave(l)
        self.create(1,'live',LIVE)
        self.create(2,'games',OTHER)
        assert self.rooms()=={LIVE:1,OTHER:1,EMPTY[0]:0,EMPTY[1]:0}
        # Reload this idle client to request current server presence right away.
        a.reload()
        for key in ('games','live','films','review'):
            a.wait_for_selector(f'[data-directory-room={key}]')
        a.wait_for_selector('[data-friend]')
        self.report['directory'] = {'active':2,'empty':2}
        self.refresh_speakers(a)
        self.shot(a,'21-home')
        if self.options.mode=='themes':
            return
        a.locator('[data-directory-room=review]').hover()
        a.click('[data-directory-folder=review]')
        self.shot(a,'22-room-menu',ready='.folder-menu')
        a.keyboard.press('Escape')
        a.wait_for_selector('.folder-menu',state='hidden')

    def theme(self,p,surface,mode):
        p.click('#lobbySidebarProfile')
        p.click('[data-studio-tab=interface]')
        preset = SURFACES[surface]
        # 17.0.41 has only twelve presets. Start from the same glass defaults
        # for the ink surface on both builds and use the advanced selector.
        p.click(f'[data-design-preset={preset or "glass"}]')
        if preset is None:
            if not p.locator('.studio-details').evaluate('e=>e.open'):
                p.click('.studio-details summary')
            p.select_option('[data-design=surface]',surface)
        p.click(f'[data-design-mode={mode}]')
        p.click('#applyAppearanceButton')
        p.wait_for_selector('.profile-studio',state='detached')
        p.wait_for_selector(f'html[data-design={surface}][data-color-scheme={mode}]')
        if surface=='olive':
            self.refresh_speakers(p)
        self.shot(p,f'themes/{surface}-{mode}',ready='[data-directory-room=live]')
        actual = palette(p)
        assert actual['surface']==surface and actual['mode']==mode and actual['persisted']
        return actual

    def themes(self):
        a = self.pages[0]
        colors = {}
        # The subsequent call must use the default surface in both capture modes.
        for surface in [s for s in SURFACES if s!='glass']+['glass']:
            for mode in (('light','dark') if surface=='glass' else ('dark','light')):
                colors[f'{surface}-{mode}'] = self.theme(a,surface,mode)
        self.report['themes'] = colors
        assert len(colors)==26
        assert self.rooms()=={LIVE:1,OTHER:1,EMPTY[0]:0,EMPTY[1]:0}

    def window_sizes(self,p,scene):
        session = p.context.new_cdp_session(p)
        try:
            for label,w,h,dpr in WINDOWS:
                p.set_viewport_size(dict(width=w,height=h))
                session.send('Emulation.setDeviceMetricsOverride',{
                    'width':w,'height':h,'deviceScaleFactor':dpr,'mobile':False,
                    'screenWidth':w,'screenHeight':h
                })
                until(p,'([w,h,r])=>innerWidth===w && innerHeight===h && devicePixelRatio===r',
                      arg=[w,h,dpr])
                self.shot(p,f'sizes/{scene}-{label}',native=session)
                if label=='compact':
                    if scene=='home':
                        wheel(p,'#serverRoomDirectory')
                        self.shot(p,'sizes/home-compact-scrolled',native=session)
                        wheel(p,'#serverRoomDirectory',down=False)
                    else:
                        wheel(p,'#voxChatList')
                        self.scroll_call(p,'sizes/chat-compact',native=session)
        finally:
            session.send('Emulation.clearDeviceMetricsOverride')
            session.detach()
            p.set_viewport_size(SIZE)
        until(p,'()=>innerWidth===1440 && innerHeight===900 && devicePixelRatio===1')

    def scroll_call(self,p,name,*,native=None):
        area = '.people-grid' if native else '.room-content'
        wheel(p,area)
        after = name+'-scrolled'
        self.shot(p,after,native=native)
        initial = self.shots[name]['fit']['volume']['controls']
        moved = self.shots[after]['fit']['volume']['controls']
        assert len(initial)==len(moved)==2
        if native:
            for i,(before,now) in enumerate(zip(initial,moved)):
                if not before and now:
                    self.report['afterScrollSlider'] = check_slider(p,i)
                    break
        wheel(p,area,down=False)

    def density(self):
        p = self.pages[0]
        for density in ('dense','balanced'):
            p.click('#lobbySidebarProfile')
            p.click('[data-studio-tab=interface]')
            if not p.locator('.studio-details').evaluate('e=>e.open'):
                p.click('.studio-details summary')
            p.select_option('[data-design=density]',density)
            p.click('#applyAppearanceButton')
            p.wait_for_selector('.profile-studio',state='detached')
            p.wait_for_selector(f'html[data-density={density}]')
            current = palette(p)
            assert current['density']==density and current['persisted']
            if density=='dense':
                self.shot(p,'sizes/home-dense',ready='[data-directory-room=live]')

    @staticmethod
    def view(p,key):
        tab = p.locator(f'#vnViews [data-option={key}]')
        if tab.is_visible():
            tab.click()
        else:
            p.click('#roomViewQuick')
            p.click(f'[data-layout-pick={key}]')
            p.click('[data-view-done]')
        p.wait_for_selector(f'html[data-room-view={key}]')
        p.wait_for_timeout(310)

    def voice(self):
        a,m,l = self.pages
        self.leave(l)
        for i in (2,0):
            p = self.pages[i]
            p.reload()
            p.click('[data-directory-room=live]')
            p.wait_for_selector('#join')
            assert p.input_value('#name')==PEOPLE[i][0]
            if i==0:
                self.shot(p,'23-connect')
            p.click('#join')
            p.wait_for_selector('#leave')
            assert p.url==self.f.origin+'/room/live'
        assert self.rooms()[LIVE]==3
        for p in self.pages:
            until(p,"""async()=>(await __voxoraDebug.voiceStats())
              .filter(v=>v.state==='connected'&&v.sent>0&&v.received>20).length===2""",26000)
        self.report['voice'] = checked_media(self.pages,self.f)
        self.view(a,'grid')
        until(a,"""()=>[...document.querySelectorAll('.people-grid .person-card')]
          .filter(card=>card.querySelector('img')?.naturalWidth>0).length===3""")
        self.report['voice']['portraits'] = 3
        self.shot(a,'24-voice-grid',ready='.person-card.speaking')
        self.view(a,'stage')
        self.shot(a,'25-voice-stage',ready='.person-card.stage-lead')
        self.view(a,'compact')
        self.shot(a,'26-voice-compact',ready='.person-card')
        l.click('#mute')
        a.click('#deafen')
        until(a,"()=>document.querySelectorAll('.people-grid .person-card.muted').length===2")
        self.shot(a,'26-voice-muted',ready='#mute[aria-pressed=true]')
        a.click('#deafen')
        l.click('#mute')
        until(a,"()=>!document.querySelector('.people-grid .person-card.muted')")
        self.report['voice']['muteAndDeafenRestored'] = True
        self.view(a,'field')
        self.shot(a,'27-voice-field',ready='.field-avatar')
        a.click('.field-avatar.field-self',button='right')
        self.shot(a,'28-self-menu',ready='.field-pop [data-self-mic]')
        a.keyboard.press('Escape')
        a.wait_for_selector('.field-pop',state='hidden')
        a.locator('.field-avatar[aria-label^="Марк"]').first.click(button='right')
        self.shot(a,'28-participant-menu',ready='.field-pop [data-pop-range]')
        a.click('.field-pop [data-pop-more]')
        self.shot(a,'29-participant',ready='.participant-inspector')
        a.keyboard.press('Escape')
        a.wait_for_selector('.participant-inspector',state='detached')
        self.view(a,'grid')

    def room_chat(self):
        a,m,l = self.pages
        for p in self.pages:
            if not p.is_visible('#chatComposer'):
                p.click('#chatToggle')
            p.wait_for_selector('#chatComposer')

        def row(p,i):
            return p.locator('#voxChatList article[data-chat-message]').filter(
                has=p.locator('.chat-rich').get_by_text(ROOM_CHAT[i][1],exact=True)).first

        for i,(sender,line) in enumerate(ROOM_CHAT):
            p = self.pages[sender]
            if i==3:
                row(l,2).hover()
                row(l,2).locator('[data-chat-reply]').click()
            p.fill('#chatComposer',line)
            p.press('#chatComposer','Enter')
            until(p,"()=>!document.getElementById('chatComposer').value")
            for receiver in self.pages:
                row(receiver,i).wait_for()
        a.wait_for_selector('#voxChatList .vox-chat-reply-ref',state='attached')
        counts = [p.locator('#voxChatList article[data-chat-message]').count() for p in self.pages]
        assert counts==[len(ROOM_CHAT)]*3
        self.report['roomChat'] = {'received':counts,'reply':True}
        self.shot(a,'30-room-chat')
        self.window_sizes(a,'chat')
        row(a,5).hover()
        row(a,5).locator('[data-chat-react-open]').click()
        self.shot(a,'31-room-reaction',ready='.chat-reaction-picker')
        a.locator('.chat-reaction-picker [data-chat-react]').first.click()
        row(m,5).locator('.chat-reaction').first.wait_for()
        self.report['roomChat']['reaction'] = True
        for p in self.pages:
            p.click('#chatToggle')
            p.wait_for_selector('#chatComposer',state='hidden')

    def stream(self):
        a,m,l = self.pages
        m.click('#shareScreen')
        m.wait_for_selector('.screen-options-modal')
        m.select_option('[data-screen-quality]','720')
        m.select_option('[data-screen-fps]','30')
        m.select_option('[data-screen-codec]','auto')
        assert not m.is_checked('[data-share-audio]')
        self.shot(m,'32-share-options')
        m.click('.screen-options-modal [data-screen-start]')
        m.wait_for_selector('#screenStage video',state='attached',timeout=20000)
        for p in (a,l):
            watch(p)
        self.report['sharing'] = checked_media(self.pages,self.f,sharing=True)
        self.report['sharing']['requested'] = {'height':720,'fps':30,'codec':'auto','displayAudio':False}
        players = [p.evaluate("""() => {
            const v=document.querySelector('#screenStage video');
            const q=v.getVideoPlaybackQuality();
            return {width:v.videoWidth,height:v.videoHeight,dropped:q.droppedVideoFrames,
                    total:q.totalVideoFrames,paused:v.paused};
        }""") for p in (a,l)]
        assert all(v['total']>v['dropped'] and v['width']>0 and not v['paused'] for v in players)
        self.report['sharing']['remotePlayers'] = players
        self.shot(a,'33-stream',ready='#screenStage video')
        self.scroll_call(a,'33-stream')
        a.locator('#screenStage video').first.hover()
        a.click('#screenStage [data-screen-fullscreen]')
        until(a,"() => document.fullscreenElement?.id==='screenStage' || !!document.querySelector('#screenStage.screen-expanded')")
        self.shot(a,'34-stream-full',ready='#screenStage video')
        a.locator('#screenStage video').first.hover()
        a.click('#screenStage [data-screen-fullscreen]')
        until(a,"() => !document.fullscreenElement && !document.querySelector('#screenStage.screen-expanded')")
        a.click('#chatToggle')
        self.shot(a,'35-stream-chat',ready='#chatComposer')
        self.scroll_call(a,'35-stream-chat')
        m.click('#shareScreen')
        for p in self.pages:
            p.wait_for_selector('#screenStage',state='hidden')
        self.report['sharing']['stoppedAll'] = True

    def run(self):
        self.start()
        self.accounts()
        if self.options.mode!='themes':
            self.settings(self.pages[0])
            self.channel()
        self.lobby()
        if self.options.mode!='scenes':
            self.themes()
        if self.options.mode!='themes':
            self.window_sizes(self.pages[0],'home')
            self.density()
            self.voice()
            self.room_chat()
            self.stream()
        self.report['pageErrors'] = sum(len(p.faults) for p in self.pages)
        self.report['blockedRequests'] = self.blocked
        assert not self.report['pageErrors'], 'Page errors'
        assert not self.blocked, 'Unexpected external request'
        assert self.report['public']==tree_digest(self.f.public), 'The source changed during capture'
        return self.report


def main():
    if not __debug__:
        raise RuntimeError('Run QA with Python assertions enabled')
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--public',type=Path,default=ROOT/'public',help='Local public directory to serve')
    parser.add_argument('--shots',type=Path,help='Output directory for PNGs and manifest.json')
    parser.add_argument('--evidence',type=Path,help='Optional extra copy of the report')
    parser.add_argument('--baseline',action='store_true',help='Require unmodified supplied 17.0.41 files')
    parser.add_argument('--mode',choices=['full','scenes','themes'],default='full')
    args = parser.parse_args()
    os.umask(0o077)
    os.environ['NO_PROXY'] = os.environ['no_proxy'] = '127.0.0.1'
    # Only the fixture chooses a server address. No URL argument or existing session.
    fixture = Fixture(public=args.public)
    for output in (args.shots,args.evidence):
        if output and output.resolve().is_relative_to(fixture.public):
            parser.error('Choose output paths outside the application to be tested')
    if args.baseline:
        assert sha256(fixture.server.read_bytes()).hexdigest()==SERVER_SHA, 'Unrecognized server binary'
        assert tree_digest(fixture.public)['sha256']==PUBLIC_SHA, 'Not the original public directory'
    with fixture, isolated_browser() as browser:
        session = Session(args,fixture,browser)
        report = session.run()
    encoded = json.dumps(report,ensure_ascii=False,indent=2)+'\n'
    if args.shots:
        assert session.images.keys()==report['shots'].keys()
        for name,data in session.images.items():
            path = args.shots/(name+'.png')
            path.parent.mkdir(parents=True,exist_ok=True)
            path.write_bytes(data)
        (args.shots/'manifest.json').write_text(encoded,encoding='utf-8')
    if args.evidence:
        args.evidence.write_text(encoded,encoding='utf-8')
    print('PASS',len(report['shots']),'screens' if args.shots else 'states, dry run')


if __name__=='__main__':
    main()

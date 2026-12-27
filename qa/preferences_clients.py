"""Click through every settings page plus real export, restore and reset."""
import argparse, json, tempfile
from pathlib import Path
from fixture import Fixture
from local import browser, open_lobby, create, until
from stage_clients import artwork, artist, save

def pref(p,key):
    if p.locator('.settings-section-picker').is_visible():
        p.select_option('.settings-section-picker',key)
    else:p.click('[data-settings-tab='+key+']')
    until(p,'v=>document.querySelector(".settings-modal-v55").dataset.current===v',arg=key)

def persisted(p):
    return p.evaluate("JSON.parse(localStorage.getItem('voxora-design-v1'))")

def probe(p):
    body=Path(__file__).with_name('preferences_geometry.js').read_text()
    result=p.evaluate(body)
    return {k:s['issues'] for k,s in result.items() if s['issues']},len(result)

def choose(p,key):
    p.click('[data-look-surface='+key+']')
    until(p,'k=>document.documentElement.dataset.design===k',arg=key)

def run(f,b,where,output):
    s={'geometry':[],'search':{},'themes':[]}
    pictures=artwork(b)
    p=artist(b,pictures,prefs={'voxora-name':'Алина'})
    p.set_default_timeout(12000)
    dialogs=[]
    def approve(d):
        dialogs.append(d.type);d.accept()
    p.on('dialog',approve)
    open_lobby(p,f.origin)
    p.click('#lobbySettings')
    p.mouse.move(30,10)
    save(p,where,'08-devices')
    p.click('#testInput')
    p.wait_for_selector('#inputTestMeter:visible')
    until(p,"()=>document.querySelector('#inputTestMeter meter').value>0")
    s['inputSignal']=p.evaluate("""async()=>{
      const readings=[];
      for(let i=0;i<28;i++){readings.push(document.querySelector('#inputTestMeter meter').value);await new Promise(r=>setTimeout(r,48));}
      return {samples:readings.length,distinct:new Set(readings).size,peak:Math.max(...readings)};
    }""")
    assert s['inputSignal']['distinct']>2
    save(p,where,'09-test-input',10)
    pref(p,'updates')
    until(p,"()=>document.querySelector('#inputTestMeter').hidden")
    p.click('#vnCheck')
    until(p,"()=>document.querySelector('[data-build-status]').textContent.includes('Проверено')")
    s['version']=p.locator('[data-server-version]').inner_text()
    assert s['version']=='17.0.41'
    save(p,where,'10-updates')
    for text,target in [('микрофон шум','voice'),('PTT','keys'),('автообновление','updates'),('импорт настроек','about'),
                        ('анимации','performance'),('громкость микрофона','audio'),('устройство вывода','audio'),('аватар','account')]:
        p.fill('.settings-search',text)
        until(p,"()=>document.querySelector('.vn-found button')")
        if text=='микрофон шум':save(p,where,'11-search')
        p.press('.settings-search','Enter')
        section=p.locator('.settings-modal-v55').get_attribute('data-current')
        s['search'][text]=section
        assert target==section,(text,target,section)
    p.fill('.settings-search','утксвапк')
    assert p.get_by_text('Нет совпадений',exact=False).first.is_visible()
    p.press('.settings-search','Escape')
    assert p.locator('.settings-modal-v55').count()==1
    pref(p,'performance')
    for key in ['full','minimal','balanced','disabled']:
        p.click('[data-speed='+key+']')
        assert persisted(p)['motionMode']==key
        if key=='balanced':save(p,where,'12-performance')
    pref(p,'themes')
    labels=p.locator('.vn-swatches button').evaluate_all('els=>els.map(e=>e.dataset.lookSurface)')
    assert len(labels)==len(set(labels))==13
    for name in labels:
        choose(p,name)
        for scheme in ('dark','light'):
            p.click(f'#vnScheme [data-option={scheme}]')
            until(p,"v=>document.documentElement.dataset.colorScheme===v",arg=scheme)
            s['themes'].append(p.evaluate("""()=>{const root=document.documentElement;
                const button=document.querySelector('.vn-swatches [aria-pressed=true]');
                return [root.dataset.design,root.dataset.colorScheme,root.dataset.tone,button.dataset.lookSurface];}"""))
            assert persisted(p)['surface']==name and s['themes'][-1][-1]==name
    choose(p,'midnight')
    save(p,where,'13-light-settings')
    pref(p,'audio');save(p,where,'14-audio-light')
    for w,h,scale in [(1440,900,1),(1024,680,1),(860,540,1),(390,844,1),(1440,900,1.3),(960,655,1.3),(390,844,1.3)]:
        pref(p,'look')
        p.select_option('#textScale',str(scale))
        p.set_viewport_size({'width':w,'height':h})
        p.wait_for_timeout(240)
        issues,n=probe(p)
        s['geometry'].append(dict(width=w,height=h,scale=scale,pages=n,issues=issues))
        if w==390 and scale==1:
            pref(p,'audio')
            save(p,where,'15-compact-settings')
    p.set_viewport_size({'width':1440,'height':900})
    pref(p,'look');p.select_option('#textScale','1')
    p.select_option('#vnDensity','dense')
    pref(p,'themes')
    p.locator('#vnAccent').fill('#9d476d')
    until(p,"()=>JSON.parse(localStorage.getItem('voxora-design-v1')).accent==='#9d476d'")
    p.reload()
    p.wait_for_selector('#lobbySettings')
    assert persisted(p)['accent']=='#9d476d'
    assert p.evaluate("document.documentElement.dataset.density")== 'dense'
    p.click('#lobbySettings')
    pref(p,'about')
    p.evaluate("localStorage.setItem('voxora-room-drafts','{}')")
    with tempfile.TemporaryDirectory() as d:
        file=Path(d)/'preferences.json'
        with p.expect_download() as dl:p.click('#exportSettings')
        dl.value.save_as(file)
        backup=json.loads(file.read_bytes())
        data=backup['data']
        assert not set(data).intersection(['voxora-room-drafts','voxora-member-key','voxora-direct-mic','voxora-direct-output','voxora-session'])
        assert 'avatar' in backup
        pref(p,'themes');choose(p,'oled')
        pref(p,'about')
        old_id=p.evaluate("localStorage.getItem('voxora-member-key')")
        assert old_id and len(old_id)>16
        with p.expect_navigation(wait_until='load'):
            p.set_input_files('#importSettingsFile',file)
        p.wait_for_selector('#newRoomRail')
        assert p.evaluate("localStorage.getItem('voxora-member-key')")==old_id
        assert persisted(p)['surface']=='midnight' and persisted(p)['accent']=='#9d476d'
        p.click('#lobbySettings')
        pref(p,'themes')
        with p.expect_navigation(wait_until='load'):p.click('#resetSettingsSection')
        p.wait_for_selector('#newRoomRail')
        kept=persisted(p)
        assert kept['surface']=='glass' and kept['density']=='dense' and kept['motionMode']=='disabled'
        assert p.evaluate("localStorage.getItem('voxora-member-key')")==old_id
        s['import']={'settings':len(data),'credentialsExcluded':True,'identityPreserved':True,'draftsExcluded':True,
                     'desktopDeviceIdsExcluded':True,'customAccentRestored':True,'resetScopeOnly':True}
        create(p)
        p.click('#settings')
        pref(p,'audio')
        before=p.evaluate("performance.timeOrigin")
        p.click('#resetSettingsSection')
        pref(p,'about')
        p.set_input_files('#importSettingsFile',file)
        p.wait_for_timeout(1100)
        assert p.evaluate("performance.timeOrigin")==before
        assert persisted(p)==kept
        assert p.locator('#leave').count()==1
        s['inCallProtection']=True
    s['errors']=p.faults;s['prompts']=dialogs
    output.write_text(json.dumps(s,ensure_ascii=False,indent=2)+'\n')
    assert not s['errors'],s['errors']
    issues=[case for case in s['geometry'] if case['issues']]
    assert not issues,issues
    return s
if __name__=='__main__':
    a=argparse.ArgumentParser()
    a.add_argument('output',type=Path)
    a.add_argument('--shots',type=Path)
    o=a.parse_args()
    with Fixture() as f,browser() as b:
        s=run(f,b,o.shots,o.output)
        print(len(s['themes']),len(s['geometry']),len(s['search']),s['inputSignal'],s['import'])

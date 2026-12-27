"""Open actual web clients with preferences from older VEYNELO versions."""
import argparse,json
from pathlib import Path
from fixture import Fixture,HERE
from local import browser,client,open_lobby,until,create,join,switch
from stage_clients import artwork,artist,save

MODE="document.documentElement.dataset.roomView"
INITIAL=[
    ("returning-unknown",{'voxora-field-intro':'1'},'field'),
    ("legacy-compact",{'voxora-compact-room':'1'},'compact'),
    ("grid-before-intro",{'voxora-room-view':'grid'},'grid'),
    ("stage-before-intro",{'voxora-room-view':'stage'},'stage'),
    ("compact-before-intro",{'voxora-room-view':'compact'},'compact'),
    ("mismatched-legacy",{'voxora-room-view':'field','voxora-compact-room':'1'},'field'),
    ("invalid-view",{'voxora-room-view':'noise','voxora-field-intro':'1'},'field'),
    ('clean',{},'field')
]
def check(f,b,before,shots):
    result={'baseline':before,'layouts':[],'errors':[]}
    for case,values,expected in INITIAL:
        page=client(b,prefs={**values,'voxora-name':'Кира'},first_run=True)
        open_lobby(page,f.origin)
        actual=page.evaluate(MODE)
        page.reload()
        page.wait_for_selector('#newRoomRail')
        stable=page.evaluate(MODE)
        result['layouts'].append({'profile':case,'expected':expected,'opened':actual,'reopened':stable})
        print(case,actual,stable,expected,flush=True)
        result['errors']+=page.faults
        page.context.close()
    if not before:
        art=artwork(b)
        p=artist(b,art,0,prefs={'voxora-name':'Алина'})
        q=artist(b,art,1,prefs={'voxora-name':'Марк','voxora-room-view':'grid'})
        for page in [p,q]:page.set_default_timeout(16000)
        open_lobby(p,f.origin)
        create(p,'Вечерний эфир')
        link=p.url
        p.wait_for_selector('.live-field .field-self')
        result['firstVisit']=p.evaluate(MODE)
        join(q,link)
        until(p,"()=>document.querySelectorAll('.field-person').length===2")
        p.bring_to_front()
        result['secondProfile']=q.evaluate(MODE)
        save(p,shots,'orbit-two',3300)
        switch(p,'Сцена')
        p.click('#leave')
        p.wait_for_selector('#newRoomRail')
        # The global view for new calls changes, the room still has its choice.
        p.evaluate("localStorage.setItem('voxora-room-view','field')")
        p.reload()
        p.wait_for_selector('#newRoomRail')
        result['newRoom']=p.evaluate(MODE)
        join(p,link,'Алина')
        result['restoredForRoom']=p.evaluate(MODE)
        switch(p,'Круг')
        p.wait_for_selector('.live-field .field-self')
        p.reload()
        p.wait_for_selector('.live-field .field-self')
        result['afterSessionRestore']=p.evaluate(MODE)
        for page in (p,q):
            result['errors']+=page.faults
            page.click('#leave')
            page.context.close()
    return result

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument("out",type=Path)
    parser.add_argument("--public",type=Path,default=HERE/'public')
    parser.add_argument("--before",action="store_true")
    parser.add_argument("--shots",type=Path)
    args=parser.parse_args()
    with Fixture(args.public,turn=not args.before) as f,browser() as b:
        result=check(f,b,args.before,args.shots)
        args.out.write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')
        assert not result['errors']
        if not args.before:
            assert all(item['opened']==item['expected']==item['reopened'] for item in result['layouts'])
            assert result['firstVisit']==result['newRoom']==result['afterSessionRestore']=='field'
            assert result['secondProfile']=='grid' and result['restoredForRoom']=='stage'

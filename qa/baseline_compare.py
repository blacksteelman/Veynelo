"""Check one control set, or compare two complete capture folders offline.

Media counters and PNG hashes protect against an incomplete capture. Byte
differences alone are not considered visual regressions on these live screens.
"""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import re
import struct

from baseline_metrics import PUBLIC_SHA, SERVER_SHA, verify_media


def check_scenes(report):
    """Check the full original contract even if a file and its index row both go missing."""
    labels = '''
        home-empty account settings-audio settings-voice settings-video settings-share settings-interface
        settings-keys settings-look settings-app settings-diagnostics settings-about settings-search
        voice-profile account-profile friends friend-profile channel message-menu room-create home
        room-menu connect voice-grid voice-stage voice-compact voice-field participant-menu participant
        room-chat room-reaction share-options stream stream-full stream-chat
    '''.split()
    scenes = {f'{n:02}-{label}' for n,label in enumerate(labels,1)}
    scenes.update(('15-account-reopened','18-channel-picker','26-voice-muted','28-self-menu','sizes/home-dense'))
    scenes.update(('33-stream-scrolled','35-stream-chat-scrolled'))
    surfaces = 'glass midnight oled graphite aurora olive zone neon terminal hearth slate warm ink'.split()
    themes = {f'{surface}-{mode}' for surface in surfaces for mode in ('dark','light')}
    assert themes==report['themes'].keys(), 'Incomplete theme matrix'
    scenes.update('themes/'+key for key in themes)
    sizes = dict.fromkeys(scenes,(1440,900,1))
    for scene in ('profile','settings'):
        sizes[f'sizes/{scene}-compact'] = (860,540,1)
    for scene in ('home','chat'):
        sizes[f'sizes/{scene}-compact-scrolled'] = (1024,660,1)
        for label,w,h,scale in (
            ('compact',1024,660,1), ('hd',1920,1080,1), ('hd-125',1536,864,1.25),
            ('qhd',2560,1440,1), ('uhd',3840,2160,1), ('uhd-200',1920,1080,2),
        ):
            sizes[f'sizes/{scene}-{label}'] = (w,h,scale)
    assert report['shots'].keys()==sizes.keys(), 'Incomplete scene matrix'
    for name,item in report['shots'].items():
        assert (item['width'],item['height'],item['scale'])==sizes[name], name


def inspect(root):
    root = root.resolve(strict=True)
    report = json.loads((root/'manifest.json').read_text(encoding='utf-8'))
    shots = report['shots']
    assert report['mode']=='full', 'Use a complete capture, not a partial pass'
    check_scenes(report)
    assert report['pageErrors']==report['blockedRequests']==0
    assert report['accounts']['registered']==3 and report['accounts']['friends']==2
    assert report['accounts']['savedAbout']==report['accounts']['readBackAbout']==3
    assert report['directory']=={'active':2,'empty':2}
    assert report['channel']['received']==[8]*3 and report['roomChat']['received']==[7]*3
    assert report['channel']['image']
    for key in ('channel','roomChat'):
        assert report[key]['reply'] and report[key]['reaction']
    verify_media(report['voice'])
    assert report['voice']['portraits']==3 and report['voice']['muteAndDeafenRestored']
    verify_media(report['sharing'],sharing=True)
    assert report['sharing']['stoppedAll']
    players = report['sharing']['remotePlayers']
    assert len(players)==2 and all(x['width'] and x['height'] and x['total']>x['dropped']
                                   and not x['paused'] for x in players)
    for key, theme in report['themes'].items():
        assert theme['persisted'] and key==theme['surface']+'-'+theme['mode']
        assert all(shots['themes/'+key][k]==theme[k] for k in ('surface','mode'))
    for name in ['21-home', *('themes/'+key for key in report['themes'])]:
        fit = shots[name]['fit']
        assert fit['placeholder']['fontPx']>0
        rows = fit['roomTitles']['rows']
        assert {0,1,2,3}<={row['position'] for row in rows}
        assert all(min(row['scrollWidth'],row['rangeWidth'],row['clientWidth'])>0 for row in rows)
    expected = {key+'.png' for key in shots}
    actual = {f.relative_to(root).as_posix() for f in root.rglob('*.png')}
    assert expected==actual, 'Missing or unindexed PNG files'
    for name, item in shots.items():
        assert re.fullmatch(r'[a-z0-9-]+(?:/[a-z0-9-]+)?',name)
        path = root/(name+'.png')
        assert path.resolve().is_relative_to(root)
        data = path.read_bytes()
        assert sha256(data).hexdigest()==item['sha256'],name
        assert data[:8]==b'\x89PNG\r\n\x1a\n' and data[12:16]==b'IHDR',name
        assert struct.unpack('>II',data[16:24])==tuple(
            round(item[k]*item['scale']) for k in ('width','height')
        ),name
    return report


def observations(report):
    shots, themes = report['shots'], report['themes']

    def where(test):
        return sorted(name for name,frame in shots.items() if test(frame))

    def cut(key):
        return where(lambda f:f['fit'].get(key,{}).get('truncated',0)>0)

    def placeholder(frame):
        sizes = frame['fit'].get('placeholder')
        return sizes and sizes['visible'] and sizes['width'] > sizes['available']+1

    def scroll(before):
        frames = [shots[k]['fit']['volume'] for k in (before,before+'-scrolled')]
        return {
            'reachableAtCenter':[v['reachableAtCenter'] for v in frames],
            'controls':frames[0]['count'],
            'scrollTop':[(v['scroll'] or {}).get('top',0) for v in frames],
        }

    return {
        'screens':len(shots),
        'statusConfirmed':report['accounts']['savedStatus'],
        'statusAfterReload':report['accounts']['readBackStatus'],
        'firstEmojiClickable':report['channel']['firstEmojiClickable'],
        'messageMenuClickable':report['channel']['menuClickable'],
        'messageMenuItems':report['channel']['menuItems'],
        'horizontalOverflow':where(lambda f:f['overflowX']>1),
        'partlyOutside':where(lambda f:f['partOutside']>0),
        'roomTitlesCut':cut('roomTitles'),
        'placeholderTooWide':where(placeholder),
        'lastMessageOutside':where(lambda f:f['fit'].get('roomChat',{}).get('lastVisible') is False),
        'volumeOutsideOrCovered':where(lambda f:'volume' in f['fit'] and
                                       f['fit']['volume']['count']>f['fit']['volume']['reachableAtCenter']),
        'volumeBeforeAfterWheel':{s:scroll(s) for s in ('sizes/chat-compact','33-stream','35-stream-chat')},
        'afterScrollSlider':report.get('afterScrollSlider'),
        'tokenContrastUnder4_5':{
            k:sorted(name for name,t in themes.items() if t['contrast'][k]<4.5)
            for k in ('ink','muted','soft','onAccent')
        }
    }


def compare(control,candidate):
    old, new = control['shots'], candidate['shots']
    assert old.keys()==new.keys(), 'The sets of scenes differ'
    assert control['themes'].keys()==candidate['themes'].keys()
    assert control['cspSha256']==candidate['cspSha256'], 'CSP differs'
    layout = ('surface','mode','width','height','scale')
    for key in old:
        assert all(old[key][k]==new[key][k] for k in layout),f'Unpaired view {key}'
    differences = {}
    for k in ('under24px','overlapPairs','partOutside','overflowX'):
        differences[k] = {key:new[key][k]-old[key][k] for key in sorted(old)
                          if old[key][k]!=new[key][k]}
    return {
        'pairs':len(old),
        'sameBrowser':control['environment']==candidate['environment'],
        'sameServerBinary':control['serverSha256']==candidate['serverSha256'],
        'byteIdentical':sorted(k for k in old if old[k]['sha256']==new[k]['sha256']),
        'candidate':observations(candidate),
        'candidateMinusControl':differences,
    }


def main():
    if not __debug__:
        raise RuntimeError('Run QA with Python assertions enabled')
    arg = argparse.ArgumentParser(description=__doc__)
    arg.add_argument('control',type=Path)
    arg.add_argument('candidate',type=Path,nargs='?')
    arg.add_argument('--output',type=Path)
    opt = arg.parse_args()
    control = inspect(opt.control)
    assert control['public']['sha256']==PUBLIC_SHA and control['serverSha256']==SERVER_SHA
    assert control['serverVersion']=='17.0.41' and control['public']['files']==151
    result = {'control':observations(control)}
    if opt.candidate:
        result.update(compare(control,inspect(opt.candidate)))
    text = json.dumps(result,ensure_ascii=False,indent=2)+'\n'
    if opt.output:
        opt.output.write_text(text,encoding='utf-8')
        print('Checked',len(control['shots']),'pairs' if opt.candidate else 'screens')
    else:
        print(text,end='')


if __name__=='__main__':
    main()

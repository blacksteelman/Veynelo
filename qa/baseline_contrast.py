"""Read-only pixel samples from the original 1440x900 catalog screenshots.

The small rectangles are tied to the supplied 17.0.41 UI. Review their
coordinates on screen before adapting this check to a different layout.
"""
import argparse
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path

from PIL import Image

from baseline_compare import inspect
from baseline_metrics import PUBLIC_SHA, SERVER_SHA


# Half-open pixel rectangles (left, top, right, bottom) around text only.
# Each second occupied room title sits exactly one row lower.
FIRST = {
    'default':(395,305,586,326),
    'olive':(990,446,1018,466),
    'zone':(360,384,550,407),
    'terminal-dark':(460,397,640,420),
    'terminal-light':(381,370,566,390),
}


def regions(name,theme):
    ink = theme['tokens']['ink']
    left,top,right,bottom = FIRST.get(name,FIRST.get(theme['surface'],FIRST['default']))
    yield 'active1',(left,top,right,bottom),ink
    yield 'active2',(left,top+86,right,bottom+86),ink
    if theme['surface']=='zone':
        yield 'idle1',(360,608,550,628),ink
        yield 'idle2',(360,694,550,713),ink
        yield 'joinByLink',(984,137,1120,163),ink
    if name=='terminal-dark':
        yield 'createRoom',(1098,156,1235,176),'#000000'
    if name=='terminal-light':
        # This built-in effect uses a different text color from --design-on-accent.
        yield 'createRoom',(1050,128,1180,148),'#02230d'


def luminance(rgb):
    channels = [v/255 for v in rgb]
    return sum(weight*(c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4)
               for weight,c in zip((.2126,.7152,.0722),channels))


def sample(image,rect,expected):
    left,top,right,bottom = rect
    pixels = image.load()
    colors = Counter(pixels[x,y][:3] for x in range(left,right) for y in range(top,bottom))
    target = bytes.fromhex(expected[1:])

    def distance(rgb):
        return max(abs(a-b) for a,b in zip(rgb,target))

    # Use only colors present in the frame itself. The scanlines on the dark
    # terminal can shift glyph channels by a few values. Reject an empty probe.
    matches = [rgb for rgb in colors if colors[rgb]>=10 and distance(rgb)<=5]
    if not matches:
        raise ValueError(f'Check text rectangle {rect} in {image.filename}')
    ink = min(matches,key=lambda rgb:(distance(rgb),-colors[rgb]))
    background = next(rgb for rgb,n in colors.most_common() if distance(rgb)>5 and n>=30)
    a,b = sorted([luminance(ink),luminance(background)])
    return {
        'rect':rect, 'ink':'#'+bytes(ink).hex(), 'panel':'#'+bytes(background).hex(),
        'inkPixels':colors[ink], 'panelPixels':colors[background],
        'contrast':round((b+.05)/(a+.05),3),
    }


def main():
    if not __debug__:
        raise RuntimeError('Run QA with Python assertions enabled')
    arg = argparse.ArgumentParser(description=__doc__)
    arg.add_argument('control',type=Path)
    arg.add_argument('--output',type=Path)
    opt = arg.parse_args()
    report = inspect(opt.control)
    assert report['public']['sha256']==PUBLIC_SHA and report['serverSha256']==SERVER_SHA
    samples = {}
    for name,theme in sorted(report['themes'].items()):
        with Image.open(opt.control/'themes'/(name+'.png')) as image:
            assert image.size==(1440,900)
            for label,rect,expected in regions(name,theme):
                samples[name+'/'+label] = sample(image,rect,expected)
    findings = [key for key,entry in samples.items() if entry['contrast']<4.5]
    result = {
        'manifestSha256':sha256((opt.control/'manifest.json').read_bytes()).hexdigest(),
        'under4_5':findings, 'samples':samples
    }
    text = json.dumps(result,indent=2)+'\n'
    if opt.output:
        opt.output.write_text(text,encoding='utf-8')
        print('Checked',len(samples),'regions. Below 4.5',findings)
    else:
        print(text,end='')


if __name__=='__main__':
    main()

"""Review local WOFF2 with real cmap coverage, independent of system fallbacks."""
from pathlib import Path
from string import ascii_letters,digits
from fontTools.ttLib import TTFont
import argparse,json,hashlib

letters='АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ'
sets={'ru':letters+letters.lower(),'latin':ascii_letters,'digits':digits,
      'metrics':' %()+,.−:×/→…','copy':' «»„“Ёё№·–—…'}
location=Path(__file__).resolve().parents[1]/'public/vendor/fonts'

def load(path):
    with TTFont(path) as font:
        table=font.getBestCmap()
        covered=set(chr(c) for c,name in table.items() if name!='.notdef')
        advances=font['hmtx']
        widths={advances[table[ord(c)]][0] for c in set(digits)&covered}
        data=dict(bytes=path.stat().st_size,
            sha256=hashlib.sha256(path.read_bytes()).hexdigest(),glyphs=font['maxp'].numGlyphs,
            codepoints=len(covered),digitAdvances=sorted(widths),
            axes={a.axisTag:[a.minValue,a.defaultValue,a.maxValue] for a in font['fvar'].axes} if 'fvar' in font else {})
    return data,covered

def run(mona=None):
    result={'scope':'Unicode cmap, fvar and hmtx of local files. No inference about platform fallback or hinting.',
            'sets':sets,'families':{},'files':{}}
    for family in ('golos-text','maple-mono','mona-sans','DepartureMono','Mona original'):
        if family=='Mona original' and mona is None:continue
        cover=set()
        for path in ([mona] if family=='Mona original' else sorted(location.glob(family+'*.woff2'))):
            info,chars=load(path)
            if family in ('maple-mono','DepartureMono') and chars&set(digits):
                assert len(info['digitAdvances'])==1
            result['files'][path.name if path!=mona else 'MonaSansVF[opsz,wght].woff2']=info
            cover.update(chars)
        assert cover and set(ascii_letters+digits)<=cover
        if not family.lower().startswith('mona'):assert set(sets['ru'])<=cover
        result['families'][family]={key:dict(covered=len(set(text)&cover),missing=''.join(c for c in text if c not in cover))
                                    for key,text in sets.items()}
    return result

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('output',type=Path)
    parser.add_argument('--mona',type=Path,help='Optional full webfont from github/mona-sans, as pinned in docs/github-sources.json')
    opt=parser.parse_args()
    result=run(opt.mona)
    opt.output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    print({k:s['ru']['covered'] for k,s in result['families'].items()})

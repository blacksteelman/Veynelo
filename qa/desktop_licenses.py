"""Produce offline desktop-lab notices for the precise Win64 Cargo graph."""
import argparse
import hashlib
import json
import re
import subprocess
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
CRATE=ROOT/'native/desktop-lab'
TARGET='x86_64-pc-windows-gnu'
OUTPUT=ROOT/'docs/DESKTOP_LICENSES.md'
LOADER='86545b66cdb0603bc26b626fb9ad610cb6e71f28d468f5ea66df23b03dda96d5'

def graph():
    def cargo(*args):
        return subprocess.check_output(['cargo',*args,'--locked','--offline'],cwd=CRATE,text=True)
    records=json.loads(cargo('metadata','--format-version=1','--filter-platform',TARGET))
    expected={tuple(line.split()[:2]) for line in cargo('tree','--target',TARGET,'--prefix','none').splitlines()}
    if {(q['name'],'v'+q['version']) for q in records['packages']}!=expected:
        raise ValueError('Unexpected Cargo graph')
    return sorted((q for q in records['packages'] if q['source']),key=lambda q:(q['name'],q['version']))

def licensed_files(pkg):
    name=pkg['name']
    license=pkg['license']
    base=Path(pkg['manifest_path']).parent
    files=[]
    if name.startswith('webview2-com') and license=='MIT':
        rev=json.loads((base/'.cargo_vcs_info.json').read_text())['git']['sha1']
        if rev not in {'edc2caf886175ccaebe86078c9cfe1ae2a187328','dffa41a8a46d3f5565eefbff2de57d38d399f158'}:
            raise ValueError('Verify upstream MIT notices for webview2-rs')
        files=[CRATE/'notices/webview2-rs-MIT.txt']
        license='MIT'
    elif name=='dpi' and license=='Apache-2.0 AND MIT':
        files=[base/'LICENSE',base/'LICENSE-LIBM-MIT']
    elif license in ('MIT','MIT OR Apache-2.0','Apache-2.0 OR MIT','Unlicense OR MIT',
            'MIT OR Apache-2.0 OR Zlib','(MIT OR Apache-2.0) AND Unicode-3.0','MIT/Apache-2.0'):
        files=[next(base/f for f in ('LICENSE-MIT','license-mit','LICENSE-MIT.md','LICENSE-MIT.txt','LICENSE') if (base/f).is_file())]
        if 'Permission is hereby granted' not in ' '.join(files[0].read_text(encoding='utf8').split()):
            raise ValueError(f'Review MIT text for {name}')
        if 'Unicode-3.0' in license:
            files.append(base/'LICENSE-UNICODE')
            license='MIT AND Unicode-3.0'
        else:license='MIT'
    elif license in ('Unicode-3.0','Apache-2.0','CC0-1.0 OR MIT-0 OR Apache-2.0'):
        files=[base/'LICENSE']
        if 'CC0' in license:license='CC0-1.0'
    else:raise ValueError(f'Review license of {name}')
    for more in ['COPYRIGHT','LICENSE-THIRD-PARTY','NOTICE','NOTICE.txt']:
        if (base/more).is_file():files.append(base/more)
    return license,files

def loader(packages):
    pkg=next(q for q in packages if q['name']=='webview2-com-sys')
    path=Path(pkg['manifest_path']).parent/'x64/WebView2Loader.dll'
    if hashlib.sha256(path.read_bytes()).hexdigest()!=LOADER:raise ValueError('Review the selected WebView2Loader.dll')
    return path

def render(packages):
    loader(packages)
    notes={}
    def note(path,src):
        content='\n'.join(line.rstrip() for line in path.read_text(encoding='utf-8').strip().splitlines())
        record=notes.setdefault(content,[len(notes)+1,[]])
        record[1].append('`'+src+'/'+path.name+'`')
        return f'[{record[0]}](#notice-{record[0]})'
    rows=[]
    for p in packages:
        name,version=p['name'],p['version']
        choice,files=licensed_files(p)
        links=', '.join(note(path,name) for path in files)
        rows.append(f"| [{name}](https://crates.io/crates/{name}/{version}) | {version} | `{p['license']}` | `{choice}` | {links} |")
    info=', '.join(note(CRATE/('notices/webview2-'+n+'.txt'),'Microsoft.Web.WebView2') for n in ('license','notice'))
    rows.append(f"| [Microsoft.Web.WebView2](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.3800.47) · Win64 loader | 1.0.3800.47 | BSD-3-Clause | BSD-3-Clause | {info} |")
    lines=[
        '# Лицензии локального окна VEYNELO NEXT', '',
        f'Проверены {len(packages)} зависимостей сборки и запуска под `{TARGET}`. Версии зафиксированы в `native/desktop-lab/Cargo.lock`. Таблица охватывает и инструменты сборки, не входящие в исполняемый файл.',
        '',
        'Три пакета webview2-rs ссылаются на один текст MIT. Взяты точные ревизии из .cargo_vcs_info.json, [edc2caf](https://github.com/wravery/webview2-rs/blob/edc2caf886175ccaebe86078c9cfe1ae2a187328/LICENSE) и [dffa41a](https://github.com/wravery/webview2-rs/blob/dffa41a8a46d3f5565eefbff2de57d38d399f158/LICENSE). Обе ссылки указывают на Git blob `de9a7e660e173136b351982a34f715af424ff812`.',
        '',
        f'Загрузчик из webview2-com-sys совпадает по SHA-256 `{LOADER}` с `build/native/x64/WebView2Loader.dll` в NuGet Microsoft.Web.WebView2 1.0.3800.47 (SHA-256 архива `56c9f26bdd07916a2d1949fb58a5c7e434dfa1173577dca879206050c4e718db`). Здесь воспроизведены LICENSE.txt и NOTICE.txt. Сам системный WebView2 Runtime в комплект не входит.',
        '',
        'Условия не передают прав на оригинальные компоненты VEYNELO. Сверка на машине сборки выполняется командой `python3 qa/desktop_licenses.py --check`.',
        '',
        '| Пакет | Версия | Лицензия | Выбрано | Тексты |','|---|---|---|---|---|',*rows,'']
    for content,(index,names) in notes.items():
        lines+=['## Notice '+str(index),'',', '.join(sorted(set(names))),'','```text',content,'```','']
    return '\n'.join(lines)

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--check',action='store_true')
    args=p.parse_args()
    data=render(graph())
    if args.check:
        if OUTPUT.read_text(encoding='utf-8')!=data:raise SystemExit('Desktop dependency notices differ')
    else:OUTPUT.write_text(data,encoding='utf-8',newline='\n')
    print('Checked desktop dependency notices.')
if __name__=='__main__':main()

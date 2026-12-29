"""Run the regular regression groups against the verified build bytes.

Usage: python3 qa/against_build.py dist/veynelo-ui-... results --only layout ...
The staged copy mirrors a source checkout. The release has no QA code.
"""
import json
import re
from pathlib import Path,PurePosixPath
import shutil
import subprocess
import sys
import tempfile

from fixture import HERE
from check_suite import digest
import os

def validate(root):
    original=root/'SHA256SUMS'
    if original.is_symlink() or not original.is_file():raise ValueError('Missing build checksums')
    names=set()
    for line in original.read_text().splitlines():
        checksum,sep,name=line.partition('  ')
        path=PurePosixPath(name)
        if (not sep or not re.fullmatch('[a-f0-9]{64}',checksum) or name in names
            or path.as_posix()!=name or path.is_absolute() or any(part.startswith('.') for part in path.parts)
            or '\\' in name or not (name in ('BUILD.json','VERSION') or name.startswith('public/'))):
            raise ValueError('Invalid build inventory')
        names.add(name)
        item=root/name
        if item.resolve()!=item or not item.is_file() or digest(item)!=checksum:
            raise ValueError('Unverified file '+name)
    actual={p.relative_to(root).as_posix() for p in root.rglob('*') if not p.is_dir() or p.is_symlink()}
    if names|{'SHA256SUMS'}!=actual:raise ValueError('Unexpected files')
    metadata=json.loads((root/'BUILD.json').read_bytes())
    if metadata['kind']!='veynelo-local-ui' or metadata['ota'] or metadata['protocol']!='17.0.41':
        raise ValueError('Expected a local .41 UI build')
    if not metadata.get('delivery'):raise ValueError('Use the optimized build under dist/')
    return dict(inventorySHA256=digest(original),build=metadata)

def main():
    if not __debug__ or len(sys.argv)<3:
        raise SystemExit(__doc__)
    root=Path(sys.argv[1]).resolve(strict=True)
    out=Path(sys.argv[2]).resolve()
    if out.exists() or out==root or root in out.parents or HERE/'public' in out.parents:
        raise ValueError('Choose a fresh directory outside the build and the public tree')
    info=validate(root)
    with tempfile.TemporaryDirectory(dir=HERE/'dist',prefix='.qa-') as path:
        stage=Path(path)
        shutil.copytree(root,stage,dirs_exist_ok=True)
        if validate(stage)!=info:raise ValueError('Static content changed')
        # Test scripts and baselines always come from this checkout.
        shutil.copytree(HERE/'qa',stage/'qa',ignore=shutil.ignore_patterns('__pycache__','evidence','*.pyc'))
        for name in ('qa/evidence/contracts.json','package.json','tools/worker.mjs','native/veynelo-lab/turn.sha256'):
            (stage/name).parent.mkdir(exist_ok=True,parents=True)
            shutil.copyfile(HERE/name,stage/name)
        process=subprocess.run([sys.executable,stage/'qa/check_suite.py',out,*sys.argv[3:]],
            env=dict(os.environ, VEYNELO_CAPTURE_FIXTURES=str(HERE)))
        results=out/'results.json'
        if results.is_file():
            data=json.loads(results.read_text())
            assert data['shellSHA256']==digest(root/'public/sw.js')==digest(stage/'public/sw.js')
            info['resultsSHA256']=digest(results)
            (out/'package.json').write_text(json.dumps(info,ensure_ascii=False,indent=2)+'\n')
        if validate(root)!=info_without_results(info):raise ValueError('The build was modified during QA')
        if process.returncode:raise SystemExit(process.returncode)
        if not results.is_file():raise ValueError('No completed results')

def info_without_results(info):
    return {k:v for k,v in info.items() if k!='resultsSHA256'}

if __name__=='__main__':main()

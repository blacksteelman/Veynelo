"""Extract only the exact public resources served by an approved joint release.
Run the regular browser suite against the resulting 17.0.41 + slot document.
Does not launch the installer and does not extract any native executables.
"""
import base64,hashlib,io,json,re,shutil,subprocess,sys,tarfile,tempfile
from pathlib import Path,PurePosixPath
from fixture import HERE
from check_suite import digest
import os

def expand(package,digest_expected,directory):
    if not __debug__ or not re.fullmatch('[a-f0-9]{64}',digest_expected):
        raise ValueError('Use an independently supplied digest')
    content=package.read_bytes()
    checksum=lambda b:hashlib.sha256(b).hexdigest()
    if checksum(content)!=digest_expected:raise ValueError('Unexpected joint package')
    start=int(re.search(rb"payload_first_line='([0-9]+)'",content[:640])[1])
    payload=base64.b64decode(content.split(b'\n',start-1)[-1].replace(b'\n',b''),validate=True)
    if checksum(payload).encode()!=re.search(rb"payload_hash='([a-f0-9]{64})'",content[:640])[1]:
        raise ValueError('Unexpected embedded digest')
    originals,overlay={},{}
    meta=None
    with tarfile.open(fileobj=io.BytesIO(payload),mode='r:gz') as f:
        for member in f:
            item=PurePosixPath(member.name)
            assert member.isfile() and item.as_posix()==member.name and not item.is_absolute()
            assert not any(p.startswith('.') for p in item.parts) and '\\' not in member.name
            if member.name=='Next/SLOT.json':
                assert not meta
                meta=json.loads(f.extractfile(member).read())
                continue
            for prefix,catalog in [('public/',originals),('Next/public/',overlay)]:
                if not member.name.startswith(prefix):continue
                name=member.name[len(prefix):]
                assert name not in catalog
                catalog[name]=f.extractfile(member).read()
    roots={'index.html','assets-v17.json','sw.js'}
    assert originals.keys()&overlay.keys()==roots
    assert checksum(originals['assets-v17.json'])=='c8e5fa5e6a37fe51cc3242dd826a5f31f5d242f563be9b627fe15f805ffa0417'
    assert meta['files']=={k:checksum(v) for k,v in overlay.items()}
    assert re.fullmatch('vnext-[a-f0-9]{20}',meta['slot'])
    assert all(x in roots or x.startswith(meta['slot']+'/') for x in overlay)
    base=directory/'public'
    base.mkdir()
    for name,body in (originals|overlay).items():
        path=base/name
        path.parent.mkdir(exist_ok=True,parents=True)
        with path.open('xb') as handle:handle.write(body)
    assert all(digest(base/name)==checksum(data) for name,data in (originals|overlay).items())
    return {k:v for k,v in meta.items() if k!='files'}|dict(jointSHA256=digest_expected,
        stockCount=len(originals),slotCount=len(overlay),servedWorker=digest(base/'sw.js'))

def main():
    if len(sys.argv)<4:raise SystemExit('against_joint.py joint.sh SHA256 results --baseline path --only ...')
    package=Path(sys.argv[1]).resolve(strict=True)
    out=Path(sys.argv[3]).resolve()
    if out.exists():raise ValueError('Use a new report directory')
    with tempfile.TemporaryDirectory(dir=HERE/'dist',prefix='.qa-joint-') as tmp:
        stage=Path(tmp)
        info=expand(package,sys.argv[2],stage)
        shutil.copytree(HERE/'qa',stage/'qa',ignore=shutil.ignore_patterns('__pycache__','evidence','*.pyc'))
        for name in ('qa/evidence/contracts.json','package.json','tools/worker.mjs','native/veynelo-lab/turn.sha256'):
            (stage/name).parent.mkdir(exist_ok=True,parents=True)
            shutil.copyfile(HERE/name,stage/name)
        process=subprocess.run([sys.executable,stage/'qa/check_suite.py',out,*sys.argv[4:]],
            env=dict(os.environ, VEYNELO_CAPTURE_FIXTURES=str(HERE)))
        results=out/'results.json'
        if results.is_file():
            data=json.loads(results.read_text())
            assert data['shellSHA256']==info['servedWorker']==digest(stage/'public/sw.js')
            info['resultsSHA256']=digest(results)
            (out/'joint.json').write_text(json.dumps(info,indent=2)+'\n')
        assert digest(package)==sys.argv[2]
        process.check_returncode()
if __name__=='__main__':main()

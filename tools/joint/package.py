#!/usr/bin/env python3
"""Reproducible single-file handoff. Inputs are the exact supplied native
17.0.41 launcher, verified UI build and reviewed, readable deployment code.
No signing key is required, opened or generated on the build machine.
"""
import argparse
import base64
import gzip
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
import re
import subprocess
import sys
import tarfile
import tempfile

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
sys.path.insert(0,str(ROOT/'qa'))
from against_build import validate

OFFICIAL='0cdf92da489f9a3fc828374fff0e59b760074b24eeec2df522fcd1fe44f83858'
BASE='17.0.41'
NATIVE={
    'Linux/veynelo-server':'7d11225107a8b74d47e85cdaea2a5482abd52b495b1857e9a352b5e3564e6f90',
    'Linux/publish_update_linux':'52667a5c63a4c2b040a7e8d48b6a4f3638dd14fe59f51352996773644aeb731d',
    'Windows/VEYNELO.exe':'49b1718ff66f5cc77aa465633135ff2ec82f34d4d7e09e9b5fa2d98c194681da',
    'NativeReview.json':'e89cb57b94c88eebfb7a717c033b81d88f92f5c42117710107ef9dadf93b7aaa',
    'update_release.py':'11fde9fdd4b2a5bfc3e78c2fdbdc376acb9b48436a4f059f7d92977fd7303ec6',
}

def checksum(data):
    return hashlib.sha256(data).hexdigest()

def native(source):
    body=source.read_bytes()
    if checksum(body)!=OFFICIAL:raise ValueError('Expected the supplied VEYNELO-17.0.41.sh')
    header=body.splitlines(keepends=True)
    count=int(re.search(rb"(?m)^payload_first_line='(\d+)'$",body[:1024])[1])
    binary=base64.b64decode(b''.join(header[count-1:]).replace(b'\n',b''),validate=True)
    if checksum(binary)!=re.search(rb"(?m)^payload_hash='([a-f0-9]+)'$",body[:1024])[1].decode():
        raise ValueError('Official payload hash mismatch')
    # Preserve the exact on-host approval, signature and channel verification
    # functions (including their original Linux Ed25519 domain and marker).
    code=b''.join(header[:count-1])
    crypto=code[code.index(b'"""Bootstrap for the signed'):code.index(b'def owner_launch(')]
    entries={}
    with tarfile.open(fileobj=io.BytesIO(binary),mode='r:gz') as archive:
        for item in archive:
            path=PurePosixPath(item.name)
            if not item.isfile() or item.name in entries or path.is_absolute() or '..' in path.parts:
                raise ValueError('Invalid original tree')
            entries[item.name]=archive.extractfile(item).read()
    for name,digest in NATIVE.items():
        if checksum(entries[name])!=digest:raise ValueError(name+' differs from 17.0.41')
    if entries['VERSION'].strip().decode()!=BASE:raise ValueError('Wrong native version')
    return entries,crypto

def archive_bytes(files):
    payload=io.BytesIO()
    with gzip.GzipFile(fileobj=payload,mode='wb',filename='',mtime=0,compresslevel=9) as stream:
        with tarfile.open(fileobj=stream,mode='w|',format=tarfile.USTAR_FORMAT) as archive:
            for name,data in sorted(files.items()):
                meta=tarfile.TarInfo(name)
                meta.size=len(data)
                meta.mode=0o700 if name.startswith('Linux/') else 0o600
                archive.addfile(meta,io.BytesIO(data))
    return payload.getvalue()

def compose(source,build,slot):
    proof=validate(build)
    ui=proof['build']['ui']
    if not re.fullmatch(r'17\.0\.41-next\.[1-9]\d{0,4}',ui):raise ValueError('Unsupported UI identity')
    records,crypto=native(source)
    manifest=(slot/'SLOT.json').read_bytes()
    doc=json.loads(manifest)
    if doc['source']!=proof['inventorySHA256'] or doc['version']!=ui:
        raise ValueError('Unexpected slot identity')
    records['Next/SLOT.json']=manifest
    for path,sha in doc['files'].items():
        item=slot/'public'/path
        if item.resolve()!=item or not item.is_relative_to(slot/'public') or not item.is_file():
            raise ValueError('Bad output path')
        data=item.read_bytes()
        if checksum(data)!=sha:raise ValueError('Invalid slot file '+path)
        records['Next/public/'+path]=data
    payload=archive_bytes(records)
    launcher=(HERE/'start.sh.in').read_bytes()
    parts=(crypto,(HERE/'release.py').read_bytes())
    header=(launcher.replace(b'@@OWNER@@',parts[0].rstrip())
        .replace(b'@@RELEASE@@',parts[1].rstrip())
        .replace(b'@@UI@@',ui.encode())
        .replace(b'@@NATIVE@@',repr(NATIVE).encode())
        .replace(b'@@LENGTH@@',str(len(payload)).encode())
        .replace(b'@@PAYLOAD@@',checksum(payload).encode())
        .replace(b'@@SLOT@@',checksum(manifest).encode()))
    count=header.count(b'\n')+1
    header=header.replace(b'@@FIRST_LINE@@',str(count).encode())
    if b'@@' in header or not header.endswith(b'\n'):raise RuntimeError('Incomplete header')
    # Catch a malformed shell or embedded Python before producing a file.
    compile(header.split(b"<<'VEYNELO_PYTHON'\n")[1].split(b'\nVEYNELO_PYTHON\n')[0],'<joint>','exec')
    subprocess.run(['bash','-n'],input=header,check=True)
    data=header+base64.encodebytes(payload)
    return data,{'sha256':checksum(data),'size':len(data),'ui':ui,'protocol':BASE,
        'slot':doc['slot'],'source':doc['source'],'cache':doc['cache'],'files':len(records),
        'upstream':OFFICIAL,'ownerFunctionsSHA256':checksum(crypto),'unchangedNative':NATIVE}

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('official',type=Path)
    parser.add_argument('build',type=Path)
    parser.add_argument('destination',type=Path)
    args=parser.parse_args()
    if not __debug__:parser.error('Run with assertions enabled')
    target=args.destination.resolve()
    if target.exists():parser.error('Use a new directory')
    target.parent.mkdir(parents=True,exist_ok=True)
    build=args.build.resolve(strict=True)
    validate(build)
    with tempfile.TemporaryDirectory(dir=target.parent) as temp:
        folder=Path(temp)/'stage'
        subprocess.run(['node',str(HERE/'slot.mjs'),str(build),str(folder)],cwd=ROOT,check=True,stdout=subprocess.PIPE)
        data,identity=compose(args.official,build,folder)
        target.mkdir(mode=0o700)
        name='VEYNELO-'+identity['ui'].replace('-next.','-NEXT.')+'.sh'
        identity['file']=name
        path=target/name
        with path.open('xb') as dest:dest.write(data)
        path.chmod(0o644)
        subprocess.run(['bash',path,identity['sha256'],'--verify'],check=True,stdout=sys.stderr)
        print(json.dumps(identity,indent=2))
if __name__=='__main__':main()

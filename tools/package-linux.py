#!/usr/bin/env python3
"""Assemble the user's local-only QA kit. No installer, signing or publishing."""
from argparse import ArgumentParser
from pathlib import Path,PurePosixPath
from hashlib import sha256
from io import BytesIO
from tempfile import TemporaryDirectory
from gzip import GzipFile
import json,tarfile,subprocess,os,re
ROOT=Path(__file__).resolve().parents[1]
ORIGINAL='7d11225107a8b74d47e85cdaea2a5482abd52b495b1857e9a352b5e3564e6f90'
LAB_BUNDLE='e242f505f3c7e9f496751cc67a011bea3d27d31da1e16266492bb6fa21e462c7'
LAB_EXE='e07e263e1d03dd87ea82252740ced8e3447a3f824705e54b085bdcd6f1dbaa05'
PROGRAMS={'start.sh','lab/veynelo-lab','lab/turnserver','Linux/veynelo-server'}
RELAY_FILES=('sources.json','notices/coturn-BSD-3-Clause.txt',
             'notices/Libevent.txt','notices/OpenSSL-Apache-2.0.txt',
             'notices/musl.txt','notices/musl-debian.txt','README_RU.md')

def digest(data):
    return sha256(data).hexdigest()

def path_ok(path):
    posix=PurePosixPath(path)
    return (path==posix.as_posix() and not posix.is_absolute() and posix.parts
            and not any(part.startswith('.') for part in posix.parts)
            and not re.search(r'[\x00-\x1f\x7f:\\]',path))

def validate(data,totals,skip):
    expected={}
    for line in totals.decode('utf-8').splitlines():
        checksum,sep,path=line.partition('  ')
        if not sep or not path_ok(path) or path in expected or not re.fullmatch(r'[a-f0-9]{64}',checksum):
            raise ValueError('Invalid inventory')
        expected[path]=checksum
    if set(data)-{skip}!=set(expected):raise ValueError('Incomplete package')
    for path,checksum in expected.items():
        if digest(data[path])!=checksum:raise ValueError('Incorrect checksum for '+path)

def lab_payload(archive,approved):
    if archive.is_symlink() or archive.stat().st_size>32*1024*1024:raise ValueError('Unsafe Rust bundle')
    raw=archive.read_bytes()
    if digest(raw)!=approved:raise ValueError('Unrecognized Rust package hash')
    inventory={}
    with tarfile.open(fileobj=BytesIO(raw),mode='r:gz') as src:
        size=0
        for file in src:
            size+=file.size
            base,_,name=file.name.partition('/')
            if not file.isfile() or not path_ok(name) or not base.startswith('veynelo-lab-') or name in inventory or size>48*1024*1024:
                raise ValueError('Unexpected Rust bundle layout')
            if name not in {'veynelo-lab','native/Cargo.lock','README_RU.md','SHA256SUMS'} and not name.startswith(('docs/','rust/')):
                raise ValueError('Unexpected Rust package file')
            inventory[name]=src.extractfile(file).read()
    validate(inventory,inventory['SHA256SUMS'],'SHA256SUMS')
    if approved==LAB_BUNDLE and digest(inventory['veynelo-lab'])!=LAB_EXE:raise ValueError('Mismatched lab build')
    return {'lab/'+name:content for name,content in inventory.items()}

def relay_payload(executable):
    if executable.is_symlink() or executable.stat().st_size > 24*1024*1024:
        raise ValueError('Unsafe relay file')
    data = executable.read_bytes()
    expected = (ROOT/'native/veynelo-lab/turn.sha256').read_text().strip()
    if digest(data) != expected:
        raise ValueError('The relay checksum does not match the supervisor')
    result = {'lab/turnserver': data}
    for name in RELAY_FILES:
        path = ROOT / 'tools/relay' / name
        if path.is_symlink() or not path.is_file() or path.stat().st_size == 0:
            raise ValueError('Missing relay notice')
        result['lab/relay/' + name] = path.read_bytes()
    return result

def assemble(server,supervisor,approved,relay):
    if server.is_symlink() or server.stat().st_size>32*1024*1024:raise ValueError('Unsafe server file')
    core=server.read_bytes()
    if digest(core)!=ORIGINAL:raise ValueError('Expected the original Linux 17.0.41 server')
    output=json.loads(subprocess.check_output(['node','tools/build.mjs'],cwd=ROOT))
    ui=ROOT/output['path']
    payload={p.relative_to(ui).as_posix():p.read_bytes() for p in ui.rglob('*') if p.is_file()}
    validate(payload,payload['SHA256SUMS'],'SHA256SUMS')
    del payload['SHA256SUMS']
    payload.update(lab_payload(supervisor,approved))
    payload.update(relay_payload(relay))
    for name in ['start.sh','README_RU.md']:
        payload[name]=(ROOT/'tools/local'/name).read_bytes()
    payload['Linux/veynelo-server']=core
    if not all(path_ok(p) for p in payload):raise ValueError('Unsafe filename')
    payload['SHA256SUMS']=''.join(digest(content)+'  '+name+'\n' for name,content in sorted(payload.items())).encode()
    validate(payload,payload['SHA256SUMS'],'SHA256SUMS')
    return payload,output

def publish_local(out,tag,payload):
    out.mkdir(parents=True,exist_ok=True)
    final=out/(tag+'.tar.gz')
    with TemporaryDirectory(dir=out) as tmp:
        stage=Path(tmp)/'local.tar.gz'
        with stage.open('xb') as raw,GzipFile(filename='',fileobj=raw,mode='wb',mtime=0,compresslevel=9) as z:
            with tarfile.open(fileobj=z,mode='w',format=tarfile.PAX_FORMAT) as dest:
                for name,content in sorted(payload.items()):
                    item=tarfile.TarInfo(tag+'/'+name)
                    item.size=len(content)
                    item.mode=0o755 if name in PROGRAMS else 0o644
                    item.mtime=0
                    dest.addfile(item,BytesIO(content))
        with tarfile.open(stage,mode='r:gz') as finished:
            files={x.name.partition('/')[2]:finished.extractfile(x).read() for x in finished}
            if files!=payload:raise ValueError('Wrong archive contents')
        # Never replace a different package.
        integrity=digest(stage.read_bytes())
        if final.exists():
            if final.is_symlink() or digest(final.read_bytes())!=integrity:raise FileExistsError(final)
        else:os.link(stage,final)
    return final,integrity

if __name__=='__main__':
    parser=ArgumentParser()
    parser.add_argument('--server',type=Path,required=True)
    parser.add_argument('--relay',type=Path,required=True)
    parser.add_argument('--lab',type=Path,required=True)
    parser.add_argument('--lab-sha256',default=LAB_BUNDLE,help='Only for an independently verified rebuild of the local helper')
    parser.add_argument('--out',type=Path,default=ROOT/'dist')
    args=parser.parse_args()
    payload,meta=assemble(args.server,args.lab,args.lab_sha256,args.relay)
    tag='VEYNELO-'+meta['ui']+'-linux-x86_64-local-'+digest(payload['SHA256SUMS'])[:10]
    filename,checksum=publish_local(args.out,tag,payload)
    print(json.dumps(dict(file=str(filename),sha256=checksum,size=filename.stat().st_size,
        files=len(payload),protocol=meta['protocol'],ui=meta['ui'],lab=digest(payload['lab/veynelo-lab']),relay=digest(payload['lab/turnserver']))))

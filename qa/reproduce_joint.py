"""Verify a clean source snapshot offline against the expected single-file release."""
from pathlib import Path
import argparse, hashlib, json, os, re, subprocess, tempfile

HERE=Path(__file__).resolve().parents[1]
def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def execute(*args,cwd=HERE):
    return subprocess.run(args,cwd=cwd,text=True,stdout=subprocess.PIPE,check=True).stdout

def show(command,name):
    result=execute(*command).strip()
    print(name,result,flush=True)
    return result

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('original',type=Path)
    ap.add_argument('release',type=Path)
    ap.add_argument('out',type=Path)
    ap.add_argument('--revision',default='HEAD')
    opt=ap.parse_args()
    meta=json.loads((HERE/'qa/evidence/joint-identity.json').read_text())
    if (not __debug__ or opt.out.exists() or digest(opt.original)!=meta['upstream']
        or digest(opt.release)!=meta['sha256']):
        raise ValueError('Expected verified original, release and an unused destination')
    rev=show(['git','rev-parse','--verify',opt.revision+'^{commit}'],'commit')
    proof=dict(commit=rev,node=show(['node','-v'],'node'),npm=show(['npm','-v'],'npm'),
               npmLock=digest(HERE/'package-lock.json'),official=meta['upstream'])
    with tempfile.TemporaryDirectory(prefix='veynelo-rebuild-') as tmp:
        base=Path(tmp)
        root=base/'tree'
        execute('git','clone','--quiet','--no-local','--no-checkout',HERE,root)
        execute('git','checkout','--quiet','--detach',rev,cwd=root)
        def run(*args):
            print('Running',args[0],args[1],flush=True)
            return execute(*args,cwd=root)
        assert digest(root/'package-lock.json')==proof['npmLock']
        run('npm','ci','--offline','--ignore-scripts','--include=optional','--no-audit','--no-fund')
        run('npm','run','assets')
        run('git','diff','--exit-code','HEAD','--','public')
        tests=run('npm','test')
        proof['nodeTests']={k:int(v) for k,v in re.findall(r'(?:# |ℹ )(tests|pass|fail|skipped|cancelled|todo) (\d+)',tests)}
        assert proof['nodeTests']['tests']==proof['nodeTests']['pass']>0,tests[-450:]
        build=json.loads(run('node','tools/build.mjs'))
        proof['inventory']=digest(root/build['path']/'SHA256SUMS')
        assert proof['inventory']==meta['source']
        got=json.loads(run('python3','tools/joint/package.py',opt.original.resolve(),build['path'],base/'joint'))
        assert got==meta
        proof['reproduced']=digest(base/'joint'/meta['file'])
        proof['byteIdentical']=(base/'joint'/meta['file']).read_bytes()==opt.release.read_bytes()
        assert proof['byteIdentical'] and proof['reproduced']==meta['sha256']
    print(proof)
    with opt.out.open('x') as f:json.dump(proof,f,indent=2)
if __name__=='__main__':main()

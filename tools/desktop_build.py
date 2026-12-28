#!/usr/bin/env python3
"""Build an isolated Windows test host pinned to the verified UI directory.
The native Windows installer, updater, server and production settings are
not inputs or outputs. --host-probe builds only the portable preflight.
"""
import argparse, json, os, shutil, subprocess, sys
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'qa'))
from against_build import validate
from check_suite import digest
from desktop_licenses import CRATE, TARGET, OUTPUT, graph, loader, render

def pins(root):
    identity=validate(root)
    return {'LAB_INDEX_SHA256':digest(root/'public/index.html'),
            'LAB_WORKER_SHA256':digest(root/'public/sw.js')},identity['inventorySHA256']

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('ui',type=Path)
    p.add_argument('output',type=Path)
    p.add_argument('--host-probe',action='store_true')
    p.add_argument('--jobs',type=int,choices=range(1,33),default=2)
    args=p.parse_args()
    if not __debug__:p.error('Run with assertions enabled')
    ui=args.ui.resolve(strict=True)
    dest=args.output.resolve()
    if dest.exists():p.error('Use a fresh output directory')
    hashes,inventory=pins(ui)
    env=dict(os.environ)
    env.update(hashes)
    target=Path(env.get('CARGO_TARGET_DIR',CRATE/'target')).resolve()
    env['CARGO_TARGET_DIR']=str(target)
    toolchain=subprocess.check_output(['rustc','--version'],text=True).strip()
    flags=['cargo','build','--offline','--locked','--jobs',str(args.jobs),'--bin','veynelo-desktop-lab']
    if args.host_probe:
        if os.name=='nt':p.error('--host-probe is the non-Windows CLI check only')
        exe=target/'debug/veynelo-desktop-lab'
        items=[exe]
    else:
        packages=graph()
        if OUTPUT.read_text(encoding='utf-8')!=render(packages):
            raise ValueError('Review the Cargo and WebView2 notices before packaging')
        flags+=['--release','--target',TARGET]
        cache=Path(env.get('CARGO_HOME',Path.home()/'.cargo')).resolve()
        remaps=[(ROOT,'/sources/veynelo'),(cache,'/sources/cargo'),(target,'/build')]
        options=[f'--remap-path-prefix={a}={b}' for a,b in remaps]
        options+=['-C','link-arg=-Wl,--no-insert-timestamp']
        env['CARGO_ENCODED_RUSTFLAGS']='\x1f'.join(options)
        exe=target/TARGET/'release/veynelo-desktop-lab.exe'
        items=[exe,loader(packages),OUTPUT]
    subprocess.run(flags,cwd=CRATE,env=env,check=True)
    if not args.host_probe:
        binary=exe.read_bytes()
        if any(os.fsencode(path) in binary for path,_ in remaps):
            raise ValueError('Unexpected absolute path in Windows binary')
        for value in hashes.values():
            if value.encode() not in binary:raise ValueError('Missing embedded UI hash')
        rust_root=Path(subprocess.check_output(['rustc','--print','sysroot'],text=True).strip())
        items.append(rust_root/'share/doc/rust/COPYRIGHT-library.html')
    if pins(ui)!=(hashes,inventory):raise ValueError('UI changed while building')
    identity={'kind':'local-preflight' if args.host_probe else 'local-webview2-lab',
              'protocol':'17.0.41','installer':False,'ota':False,'signedByPublisher':False,
              'rustc':toolchain,'pins':hashes,'uiInventorySHA256':inventory,
              'cargoLockSHA256':digest(CRATE/'Cargo.lock'),
              'artifacts':{f.name:digest(f) for f in items}}
    dest.mkdir(parents=True)
    for item in items:
        shutil.copyfile(item,dest/item.name)
        if item==exe:(dest/item.name).chmod(0o755)
    (dest/'DESKTOP.json').write_text(json.dumps(identity,indent=2)+'\n',encoding='utf-8',newline='\n')
    print(json.dumps(identity))
if __name__=='__main__':main()

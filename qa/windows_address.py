"""Run the Windows Rust unit suite and non-network CLI paths in an isolated area.

This does not open a WebView, register a protocol, write to a real profile,
contact any domain or install a Windows build. Use a private Wine prefix on Linux.
"""
from pathlib import Path
import argparse,json,os,re,subprocess,tempfile,hashlib

ROOT=Path(__file__).resolve().parents[1]
TARGET='x86_64-pc-windows-gnu'
def cmd(*parts):
    return subprocess.run(list(map(str,parts)),cwd=ROOT/'native',stdout=subprocess.PIPE,
                          stderr=subprocess.PIPE,timeout=360,check=True).stdout
def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def build(kind,exe):
    flags=['--no-run','--lib'] if kind=='test' else ['--bin','veynelo-address']
    output=cmd('cargo',kind,'--message-format=json','--locked','--release','--offline',
               '--target',TARGET,'-p','veynelo-address',*flags)
    choices=[Path(o['executable']) for o in map(json.loads,output.splitlines()) if o.get('executable') and exe in o['target']['kind']]
    assert len(choices)==1 and choices[0].suffix=='.exe'
    return choices[0].resolve(strict=True)

def run(runner,platform):
    report={'target':TARGET,'runtime':platform,'noNetworkCLIOnly':True,'installerExecuted':False}
    binary=build('build','bin')
    tests=build('test','lib')
    report.update(addressSHA256=digest(binary),testSHA256=digest(tests))
    with tempfile.TemporaryDirectory(prefix='veynelo-qa-') as folder:
        folder=Path(folder)
        def launch(exe,*args,ok=True):
            options=[runner] if runner else []
            p=subprocess.run([*options,str(exe),*args],cwd=folder,capture_output=True,timeout=70)
            if (p.returncode==0)!=ok:raise RuntimeError(f'Unexpected child exit {p.returncode}')
            return p.stdout.decode('utf8',errors='strict')
        log=launch(tests,'--test-threads=1')
        names=re.findall(r'^test tests::([a-z_0-9]+) \.\.\. ok',log,re.MULTILINE)
        assert len(names)>=12 and '0 failed' in log
        report['tests']=names
        data=folder/'Профиль А'
        data.mkdir()
        prefs=data/'desktop-preferences.json'
        old={'serverUrl':'https://5.16.20.122','serverFallbacks':['https://work.example.org'],
             'ptt':True,'profile':{'name':'Марк','theme':'olive'}}
        new={**old,'serverUrl':'https://veynelo.ru'}
        original=json.dumps(old,ensure_ascii=False).encode()
        after=(json.dumps(new,ensure_ascii=False,indent=2)+'\n').encode()
        prefs.write_bytes(original)
        root=data.name
        assert '1' in launch(binary,'--check',root) and prefs.read_bytes()==original
        report['readOnlyPlanUnicodePath']=True
        # Reproduce exactly the known preimage and its migrated contents to
        # exercise recovery without supplying a test TLS hook to the binary.
        saved=data/'.veynelo-address-v1'
        saved.mkdir()
        (saved/prefs.name).write_bytes(original)
        prefs.write_bytes(after+b'\n')
        launch(binary,'--restore',root,ok=False)
        assert prefs.read_bytes()==after+b'\n'
        report['subsequentEditsProtected']=True
        prefs.write_bytes(after)
        assert '1' in launch(binary,'--restore',root)
        assert prefs.read_bytes()==original
        assert '0' in launch(binary,'--restore',root)
        report['exactAndIdempotentRestore']=True
        prefs.write_bytes(b'{"serverUrl":"http://5.16.20.122"')
        launch(binary,'--check',root,ok=False)
        report['brokenFileDeclined']=True
    return report

if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('output',type=Path)
    cli.add_argument('--wine',type=Path)
    opt=cli.parse_args()
    if opt.wine:
        runner=opt.wine.resolve(strict=True)
        platform=cmd(runner,'--version').decode().strip()
        if not platform.startswith('wine-'):raise RuntimeError('Expected Wine 64-bit runner')
    elif os.name=='nt':
        runner=None;platform='Windows native'
    else:cli.error('A private Wine 64-bit runner is required on this platform')
    report=run(runner,platform)
    print(report,flush=True)
    opt.output.write_text(json.dumps(report,indent=2)+'\n')

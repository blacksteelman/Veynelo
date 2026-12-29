"""Build and inspect the Windows installer locally. Never deploy or publish.
Use --public-key only with the pre-existing trusted channel's PUBLIC key.
An ephemeral test key is permitted exclusively in a temporary scratch directory.
"""
from pathlib import Path
import hashlib, tempfile, subprocess as sp, json, os, sys, argparse, shutil, re

root = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'original'))
import update_release as old
release=(root/'VERSION').read_text().strip()

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def stage_previous(options, probe_dir, target):
    # Review and prior EXE are input fixtures for the file-operation probe
    # only. Neither is an NSIS input or an executable test command.
    review=options.native_review.read_bytes()
    if hashlib.sha256(review).hexdigest()!='e89cb57b94c88eebfb7a717c033b81d88f92f5c42117710107ef9dadf93b7aaa':
        raise ValueError('Expected NativeReview.json from the supplied single-file 17.0.41')
    review=json.loads(review,object_pairs_hook=old.unique_json_object)
    previous='17.0.39'
    client=probe_dir/'previous-verified.bin'
    shutil.copyfile(options.previous_client,client)
    if digest(client)!=review['previousClients'][previous]:
        raise ValueError('Expected reviewed 17.0.39 client')
    old.check_windows_binary_version(client,previous)
    old.require_pre_authenticode(client.read_bytes())
    current=old.verify_existing_channel_report(review,release,previous,target.read_bytes())
    return dict(version=previous,sha256=digest(client),bytes=client.stat().st_size,
                target=release,targetSha256=current,targetBytes=target.stat().st_size)

def run(options):
    hashes={p:h for h,p in (line.split() for line in (root/'original/binaries.sha256').read_text().splitlines())}
    src=options.bundle.resolve()
    for p,h in hashes.items():
        if p.startswith('Windows/') and digest(src/p)!=h:
            raise RuntimeError('Unrecognized native input '+p)
    old.check_windows_binary_version(src/'Windows/VEYNELO.exe', release)
    sp.run(['cargo','build','--locked','--release','--target','x86_64-pc-windows-gnu','-p','veynelo-address'],cwd=root/'native',check=True)
    target_dir=Path(os.environ.get('CARGO_TARGET_DIR','target'))
    binary=(root/'native'/target_dir/'x86_64-pc-windows-gnu/release/veynelo-address.exe').resolve(strict=True)
    probe_args=[]
    if options.check_bridge:
        if os.name=='nt':
            host_helper=binary
        else:
            sp.run(['cargo','build','--locked','--offline','-p','veynelo-address'],cwd=root/'native',check=True)
            host_helper=(root/'native'/target_dir/'debug/veynelo-address').resolve(strict=True)
        probe_args.append(str(host_helper))
        if options.verify_official:probe_args.append('--verify-official')
    with tempfile.TemporaryDirectory(prefix='veynelo-nsis-') as tmp:
        stage=Path(tmp).resolve()
        setup=stage/f'Voxora-Setup-{release}-x64.exe'
        key=stage/'update-public-key.txt'
        if options.public_key:
            public=options.public_key.read_text('ascii').strip()
            if not re.fullmatch('[0-9a-f]{64}',public):raise ValueError('Invalid Ed25519 public key')
        else:
            from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
            from cryptography.hazmat.primitives.serialization import Encoding,PublicFormat
            public=Ed25519PrivateKey.generate().public_key().public_bytes(Encoding.Raw,PublicFormat.Raw).hex()
        key.write_text(public+'\n',encoding='ascii')
        defs={
            'APP_ICON':root/'public/icon.ico', 'SETUP_FILE':setup, 'RELEASE_VERSION':release,
            'INSTALL_HELPER_FILE':stage/'InstallClient.exe', 'UPDATE_KEY_FILE':key,
            'ADDRESS_HELPER_FILE':binary, 'CLIENT_FILE':src/'Windows/VEYNELO.exe',
            'WEBVIEW_LOADER_FILE':src/'Windows/WebView2Loader.dll',
            'AUDIO_HELPER_FILE':src/'Windows/Voxora.ProcessAudio.exe',
        }
        source=(root/'Source/LegacySetup.cs').read_text(encoding='utf-8-sig')
        source=source.replace('__RELEASE_VERSION__',release)
        for name,flag in [('CLIENT','CLIENT_FILE'),('AUDIO','AUDIO_HELPER_FILE'),('LOADER','WEBVIEW_LOADER_FILE'),('ADDRESS','ADDRESS_HELPER_FILE'),('PUBLIC_KEY','UPDATE_KEY_FILE')]:
            source=source.replace('__'+name+'_SHA256__',digest(defs[flag]).upper())
        code=stage/'LegacySetup.cs'
        code.write_text(source,encoding='utf-8-sig')
        if os.name=='nt':
            compiler=[str(Path(os.environ['WINDIR'])/'Microsoft.NET/Framework64/v4.0.30319/csc.exe')]
        elif os.environ.get('MONO_PATH'):
            compiler=['mono',str(Path(os.environ['MONO_PATH'])/'mcs.exe')]
        else:
            compiler=['mcs']
        sp.run(compiler+['/nologo','/target:winexe','/platform:x64','/optimize+','/win32icon:'+str(defs['APP_ICON']),
            '/out:'+str(defs['INSTALL_HELPER_FILE']),'/reference:System.Windows.Forms.dll','/reference:Microsoft.CSharp.dll',str(code)],cwd=stage,check=True)
        # Exercise the very same C# preflight and rollback logic on private
        # copies only. The probe entry point is never present in the package.
        probe_dir=stage/'checks'
        probe_dir.mkdir()
        for raw in ('CLIENT_FILE','ADDRESS_HELPER_FILE','AUDIO_HELPER_FILE','WEBVIEW_LOADER_FILE','UPDATE_KEY_FILE'):
            shutil.copyfile(defs[raw],probe_dir/defs[raw].name)
        if options.previous_client:
            previous=stage_previous(options,probe_dir,probe_dir/'VEYNELO.exe')
            probe_args.insert(0,'--previous')
        probe=probe_dir/'InstallerProbe.exe'
        sp.run(compiler+['/nologo','/target:exe','/platform:x64','/main:InstallerProbe','/out:'+str(probe),
            '/reference:System.Windows.Forms.dll','/reference:Microsoft.CSharp.dll',str(code),str(root/'qa/InstallerProbe.cs')],
            cwd=probe_dir,check=True)
        sp.run(([str(probe)] if os.name=='nt' else ['mono',str(probe)])+probe_args,cwd=probe_dir,check=True,timeout=65)
        flag='/' if os.name=='nt' else '-'
        sp.run(['makensis',flag+'V2',*[flag+'D'+k+'='+str(v) for k,v in defs.items()],str(root/'Source/WindowsSetup.nsi')],cwd=stage,check=True)
        unpack=stage/'unpack'
        sp.run([os.environ.get('SEVENZIP','7z'),'x',str(setup),'-o'+str(unpack),'-y'],stdout=sp.DEVNULL,check=True)
        expected={v.name:digest(v) for k,v in defs.items() if k.endswith('_FILE') and k!='SETUP_FILE'}
        files=[p for p in unpack.rglob('*') if p.is_file() and p.name in expected]
        if len(files)!=len(expected) or any(digest(p)!=expected[p.name] for p in files):
            raise RuntimeError('NSIS extraction mismatch')
        if options.previous_client and any(digest(p)==previous['sha256'] for p in unpack.rglob('*') if p.is_file()):
            raise RuntimeError('Prior test client must not enter the NSIS payload')
        # NSIS and Rust encode a different VS_FIXEDFILEINFO structure
        # revision. Read the installer resource via the PE resource directory,
        # keeping the supplied Rust client verifier untouched.
        import pefile
        with pefile.PE(str(setup),fast_load=True) as pe:
            pe.parse_data_directories(directories=[pefile.DIRECTORY_ENTRY['IMAGE_DIRECTORY_ENTRY_RESOURCE']])
            info=pe.VS_FIXEDFILEINFO[0]
            expected_version=old.version(release)+(0,)
            for hi,lo in [(info.FileVersionMS,info.FileVersionLS),(info.ProductVersionMS,info.ProductVersionLS)]:
                if (hi>>16,hi&65535,lo>>16,lo&65535)!=expected_version:
                    raise RuntimeError('Invalid NSIS version resource')
        report={
            'host_version':release,'size':setup.stat().st_size,'installer_sha256':digest(setup),
            'entries_verified':sorted(expected),'rust_helper_sha256':digest(binary),
            'test_key':not bool(options.public_key),'authenticode':'NotSigned',
            'signed_release':False,'windows_executed':False,'installer_kept':bool(options.out),
            'preflight_test_runtime':'Windows .NET' if os.name=='nt' else 'Mono (Linux)',
            'checked_preflight':['valid new installation','same public key','other installed public key rejected',
                'different public key rejected before first installation','4 altered payloads rejected',
                'changed staged binary before commit rejected','changed key while waiting rejected'],
            'checked_file_recovery':['replace','remove new file','restore missing file','keep backup on incomplete recovery',
                'fresh install and update place all five files','address utility identical after install',
                'rollback restores all five previous files or removes them on a fresh install'],
        }
        if options.previous_client:
            report['previousClient']=dict(previous,
                fixture='Reviewed .39 EXE with .41 audio and WebView2 files, test key and synthetic local settings',
                upgradeRollbackReapply=True,profileSentinelsPreserved=True,
                previousInNSIS=False,clientProcessStarted=False)
        if options.check_bridge:
            report['install_handshake']={
                'runtime':report['preflight_test_runtime'],'rust_helper':digest(host_helper),
                'emptyProfile':True, 'malformedDeferred':True, 'launchErrorReported':True,
                'priorStateIntact':True, 'readOnlyOfficialReady':options.verify_official,
                'rollbackAfterVerifiedSwitch':options.verify_official,
                'commitAfterVerifiedSwitch':options.verify_official,
                'clientProcessStarted':False,
            }
        text=json.dumps(report,indent=2)
        print(text)
        if options.out:
            options.out.mkdir(parents=True,exist_ok=True)
            target=options.out/setup.name
            with target.open('xb') as output,setup.open('rb') as source_file:
                shutil.copyfileobj(source_file,output)
        if options.log:options.log.write_text(text+'\n')

if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('bundle',type=Path)
    cli.add_argument('--log',type=Path)
    cli.add_argument('--public-key',type=Path)
    cli.add_argument('--previous-client',type=Path,help='Exercise file replacement and rollback with the reviewed 17.0.39 EXE')
    cli.add_argument('--native-review',type=Path,help='NativeReview.json from the original 17.0.41 single-file release')
    cli.add_argument('--out',type=Path)
    cli.add_argument('--check-bridge',action='store_true',
                     help='Exercise the installer acknowledgement with a native helper on a temporary profile')
    cli.add_argument('--verify-official',action='store_true',
                     help='Also use credential-free TLS GET /api/ready before switching the temporary profile')
    opts=cli.parse_args()
    if bool(opts.previous_client)!=bool(opts.native_review):
        cli.error('--previous-client and --native-review must be supplied together')
    if opts.verify_official and not opts.check_bridge:
        cli.error('--verify-official requires --check-bridge')
    if opts.out and not opts.public_key:
        cli.error('--out requires the original trusted channel public key')
    run(opts)

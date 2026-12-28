"""Pin and ABI checks for the Windows lab EXE or the portable verifier.

Use --wine with a local, isolated Wine wrapper for the EXE when on Linux.
Only --verify is used. No assumption that WebView2 runs in Wine.
"""
from pathlib import Path
import argparse, json, shutil, subprocess, tempfile, os, time
from fixture import Fixture
from check_suite import digest
from against_build import validate
from desktop_licenses import LOADER

def pecheck(binary):
    import pefile
    import xml.etree.ElementTree as xml
    with pefile.PE(str(binary)) as pe:
        assert pe.FILE_HEADER.Machine==0x8664 and pe.OPTIONAL_HEADER.Subsystem==2
        flags=pe.OPTIONAL_HEADER.DllCharacteristics
        assert flags&0x40 and flags&0x100, 'ASLR and DEP expected'
        libraries=sorted(dep.dll.decode('ascii').lower() for dep in pe.DIRECTORY_ENTRY_IMPORT)
        assert 'webview2loader.dll' in libraries
        assert not any(x.startswith(('libgcc','libwinpthread','libstdc')) for x in libraries)
        assets={e.id:e for e in pe.DIRECTORY_ENTRY_RESOURCE.entries}
        assert {3,14,16,24}<=assets.keys()
        value=assets[24].directory.entries[0].directory.entries[0].data.struct
        manifest=xml.fromstring(pe.get_data(value.OffsetToData,value.Size))
        privileges=manifest.find('.//{*}requestedExecutionLevel')
        assert privileges.attrib==dict(level='asInvoker',uiAccess='false')
        assert 'PerMonitorV2' in manifest.find('.//{*}dpiAwareness').text
        data=binary.read_bytes()
        assert b'--disable-web-security' not in data
        # The upstream Wry fallback string may be present in the compiled
        # library. Test the actual builder configuration in source separately.
        loader=pefile.PE(str(binary.with_name('WebView2Loader.dll')))
        try:
            cert=loader.OPTIONAL_HEADER.DATA_DIRECTORY[pefile.DIRECTORY_ENTRY['IMAGE_DIRECTORY_ENTRY_SECURITY']]
            assert cert.Size>0 and digest(binary.with_name('WebView2Loader.dll'))==LOADER
        finally:loader.close()
        return dict(architecture='x64',asInvoker=True,aslr=True,dep=True,
            dpi='PerMonitorV2',resources=sorted(assets),imports=libraries,loader=LOADER)

def run(root,package,wine):
    ui=validate(root)
    info=json.loads((package/'DESKTOP.json').read_bytes())
    assert ui['inventorySHA256']==info['uiInventorySHA256']
    win=info['kind']=='local-webview2-lab'
    exe=package/('veynelo-desktop-lab.exe' if win else 'veynelo-desktop-lab')
    assert exe.name in info['artifacts']
    for file,checksum in info['artifacts'].items():
        assert Path(file).name==file and digest(package/file)==checksum
    assert not info['installer'] and not info['ota']
    command=[str(exe)]
    result=dict(type=info['kind'],inventory=info['uiInventorySHA256'],exe=digest(exe),
        checks=[],webview=False,environment='Wine' if wine else os.name)
    if win:
        result['pe']=pecheck(exe)
        if wine:command.insert(0,str(wine))
        elif os.name!='nt':raise ValueError('Use a separate Wine test profile on Linux')
    def probe(label,extra,good=False):
        then=time.monotonic()
        run=subprocess.run(command+['--verify',*extra],timeout=90,cwd=package,capture_output=True)
        elapsed=round((time.monotonic()-then)*1000)
        print(label,run.returncode,elapsed,flush=True)
        if run.returncode!=(0 if good else 1):
            raise AssertionError((label,run.returncode,run.stderr.decode('utf-8',errors='replace')[-300:]))
        result['checks'].append(dict(case=label,expected='accept' if good else 'refuse',rc=run.returncode,ms=elapsed))
    with tempfile.TemporaryDirectory() as home:
        public=Path(home)/'public'
        shutil.copytree(root/'public',public)
        with Fixture(public,turn=False) as f:
            result['server']=digest(f.server)
            port=['--port',str(f.port)]
            probe('same protocol, index and worker',port,True)
            probe('outbound address parameter',port+['--url','https://example.invalid'],False)
            probe('reserved port',['--port','0'],False)
            probe('duplicate option',port+port,False)
            for name in ('index.html','sw.js'):
                path=public/name
                original=path.read_bytes()
                path.write_bytes(original+b'\n')
                # A new host avoids a stale compressed asset cache.
                f.stop_host()
                f.start_host()
                probe('changed '+name,port,False)
                path.write_bytes(original)
            f.stop_host()
            f.start_host()
            probe('restored pair',port,True)
            f.stop_host()
            probe('unavailable',port,False)
    return result

def main():
    p=argparse.ArgumentParser(description=__doc__)
    for field in ('build','package','out'):p.add_argument(field,type=Path)
    p.add_argument('--wine',type=Path)
    options=p.parse_args()
    if not __debug__ or options.out.exists():p.error('Choose fresh output and enable checks')
    report=run(options.build.resolve(),options.package.resolve(),options.wine.resolve() if options.wine else None)
    options.out.write_text(json.dumps(report,indent=2)+'\n')
if __name__=='__main__':main()
